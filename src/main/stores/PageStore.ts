import { Document, parse } from 'yaml';
import { isNotFound, joinPath, type VaultFs } from '../../shared/fs/VaultFs';
import { cleanFolder } from '../../shared/noteBlocks';
import { err, ok, type Result } from '../../shared/types/Result';
import { PAGE_TINTS, PROPERTY_TYPES, type Page, type PageInput, type PageProperty, type PageSummary, type PageTint, type PageVersion } from '../../shared/types/Page';
import { extractWikilinkTargets } from '../../shared/wikilinks';
import { readJsonFile, writeJsonFile } from '../vault/jsonFile';
import { FolderCache } from './FolderCache';
import { removeOwnedMedia } from './ownedMedia';

const DIR = 'pages';
const SIDE_DIR = '.paroh/pages';
const ID_RE = /^[a-z0-9-]{1,80}$/;
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const DATABASE_RE = /data-database="([a-z0-9-]{1,80})"/g;

export const PAGE_LIMITS = { title: 200, body: 2_000_000, properties: 40, history: 40 } as const;
/** A new version is kept when the last one is older than this, so history holds moments, not keystrokes. */
export const HISTORY_GAP_MS = 10 * 60 * 1000;

interface Sidecar {
  schema_version: 1;
  history: PageVersion[];
}

/**
 * Pages as Markdown in `pages/`, with their tree position, cover, properties and trash state in the
 * frontmatter, and earlier versions in `.paroh/pages/`. The store keeps history itself: a save never
 * has to send it, and a restore always keeps the version it replaces.
 */
export class PageStore {
  /** Pages as last read, so opening Pages (and each page's backlinks) only reads pages that changed. */
  private cache: FolderCache<Page>;

  constructor(
    private fs: VaultFs,
    private now: () => Date = () => new Date(),
  ) {
    this.cache = new FolderCache(fs, DIR);
  }

  async list(): Promise<Result<PageSummary[]>> {
    return attempt(async () => (await this.readAll()).map(summaryOf).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)));
  }

  load(id: string): Promise<Result<Page>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That page does not exist'));
    return attempt(() => this.read(id, true));
  }

  create(input: PageInput = {}): Promise<Result<Page>> {
    return this.queued(async () => {
      const all = await this.readAll();
      const parent = input.parent && all.some((p) => p.id === input.parent && !p.trashedAt) ? input.parent : null;
      const siblings = all.filter((p) => p.parent === parent);
      const at = this.now().toISOString();
      const page: Page = {
        schema_version: 1,
        id: await this.uniqueId(),
        title: (input.title ?? '').trim().slice(0, PAGE_LIMITS.title),
        parent,
        order: siblings.reduce((m, p) => Math.max(m, p.order), -1) + 1,
        favourite: false,
        tint: isTint(input.tint) ? input.tint : PAGE_TINTS[all.length % PAGE_TINTS.length],
        ...(cleanFolder(input.folder) ? { folder: cleanFolder(input.folder) } : {}),
        cover: null,
        coverLabel: (input.coverLabel ?? '').slice(0, 60),
        properties: cleanProperties(input.properties ?? []),
        template: input.template === true,
        trashedAt: null,
        createdAt: at,
        updatedAt: at,
        body: input.body ?? '',
        history: [],
      };
      await this.write(page, []);
      return page;
    });
  }

  /** Writes the page; keeps the previous text as a version when it changed and the last version is old enough. */
  save(page: Page): Promise<Result<Page>> {
    const problem = validate(page);
    if (problem) return Promise.resolve(err(problem));
    return this.queued(async () => {
      const old = await this.read(page.id, true).catch((e: Error) => {
        throw /does not exist/.test(e.message) ? new Error('That page was deleted') : e;
      });
      let history = old.history;
      const changed = old.body !== page.body || old.title !== page.title;
      // A blank page has nothing worth getting back, so its first save keeps no version.
      const blank = !old.body.trim();
      if (changed && !blank && (!history.length || this.now().getTime() - Date.parse(history[0].at) >= HISTORY_GAP_MS)) {
        history = [{ at: old.updatedAt, title: old.title, body: old.body }, ...history].slice(0, PAGE_LIMITS.history);
      }
      const next: Page = {
        ...page,
        schema_version: 1,
        title: page.title.trim(),
        properties: cleanProperties(page.properties),
        // Tree position and trash are changed through move, trash and restore, never by an autosave.
        parent: old.parent,
        order: old.order,
        trashedAt: old.trashedAt,
        // Like a note's, the folder changes only through setFolder and the folder actions.
        folder: old.folder,
        updatedAt: this.now().toISOString(),
        history,
      };
      await this.write(next, history);
      return next;
    });
  }

  /** Puts a page under another (or at the top) at a position among its new siblings. */
  move(id: string, parent: string | null, index: number): Promise<Result<void>> {
    return this.queued(async () => {
      const all = await this.readAll();
      const page = all.find((p) => p.id === id);
      if (!page) throw new Error('That page does not exist');
      if (parent) {
        // A page can't go inside itself or one of its own children.
        for (let at: string | null = parent; at; at = all.find((p) => p.id === at)?.parent ?? null) {
          if (at === id) throw new Error('A page can’t go inside one of its own pages');
        }
        if (!all.some((p) => p.id === parent)) throw new Error('That page does not exist');
      }
      const siblings = all.filter((p) => p.parent === parent && p.id !== id && !p.trashedAt).sort((a, b) => a.order - b.order);
      siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, page);
      for (const [order, p] of siblings.entries()) {
        if (p.id === id || p.order !== order || p.parent !== parent) await this.writeMeta(p, { parent, order });
      }
    });
  }

  setFavourite(id: string, favourite: boolean): Promise<Result<void>> {
    return this.queued(async () => {
      const page = await this.read(id, false);
      await this.writeMeta(page, { favourite });
    });
  }

  /** Files a page in a Notes folder; empty for the top level. Only this page moves, not the pages under it. */
  setFolder(id: string, folder: string): Promise<Result<PageSummary>> {
    const clean = cleanFolder(folder);
    return this.queued(async () => {
      const page = await this.read(id, false);
      const next = { ...page, folder: clean || undefined };
      await this.writeMeta(page, { folder: next.folder });
      return summary(next);
    });
  }

  /** Every Notes folder a page is filed in, so a folder holding only pages still shows. */
  async folders(): Promise<string[]> {
    const all = await this.list();
    if (!all.ok) return [];
    return [...new Set(all.value.filter((p) => p.folder && !p.trashedAt).map((p) => p.folder!))];
  }

  /** Changes the folder of every page by `change`, after a Notes folder was renamed or removed. */
  refileFolders(change: (folder: string) => string): Promise<Result<void>> {
    return this.queued(async () => {
      for (const p of await this.readAll()) {
        const before = p.folder ?? '';
        const after = change(before);
        if (after !== before) await this.writeMeta(p, { folder: after || undefined });
      }
    });
  }

  /** Moves a page and everything under it to the trash. */
  trash(id: string): Promise<Result<void>> {
    return this.queued(async () => {
      const all = await this.readAll();
      const at = this.now().toISOString();
      for (const p of withDescendants(all, id)) if (!p.trashedAt) await this.writeMeta(p, { trashedAt: at });
    });
  }

  /** Brings a page (and what was trashed with it) back; under its old parent if that is still there. */
  restore(id: string): Promise<Result<void>> {
    return this.queued(async () => {
      const all = await this.readAll();
      const page = all.find((p) => p.id === id);
      if (!page) throw new Error('That page does not exist');
      const parentGone = page.parent !== null && !all.some((p) => p.id === page.parent && !p.trashedAt);
      for (const p of withDescendants(all, id)) {
        if (p.trashedAt === page.trashedAt || p.id === id) await this.writeMeta(p, { trashedAt: null, ...(p.id === id && parentGone ? { parent: null } : {}) });
      }
    });
  }

  /** Deletes a trashed page and everything under it for good. */
  remove(id: string): Promise<Result<void>> {
    return this.queued(async () => {
      const all = await this.readAll();
      const page = all.find((p) => p.id === id);
      if (!page) return;
      if (!page.trashedAt) throw new Error('Move the page to the trash first');
      const gone = withDescendants(all, id);
      for (const p of gone) {
        this.cache.forget(`${p.id}.md`);
        await this.fs.remove(this.path(p.id));
        await this.fs.remove(this.sidePath(p.id));
      }
      // Their photos and videos go too, once nothing left links to them.
      for (const p of gone) await removeOwnedMedia(this.fs, { kind: 'page', id: p.id }, DIR, '.md');
    });
  }

  /** A copy of a page (or a new template made from it), placed right after it. */
  duplicate(id: string, asTemplate = false): Promise<Result<Page>> {
    return this.queued(async () => {
      const source = await this.read(id, false);
      const at = this.now().toISOString();
      const copy: Page = {
        ...source,
        id: await this.uniqueId(),
        title: asTemplate ? source.title || 'Untitled template' : `${source.title || 'Untitled'} (copy)`,
        parent: asTemplate ? null : source.parent,
        order: source.order + 0.5,
        favourite: false,
        template: asTemplate,
        trashedAt: null,
        createdAt: at,
        updatedAt: at,
        history: [],
      };
      await this.write(copy, []);
      return copy;
    });
  }

  /** Puts an earlier version back, keeping the current text as a version first. */
  restoreVersion(id: string, at: string): Promise<Result<Page>> {
    return this.queued(async () => {
      const page = await this.read(id, true);
      const version = page.history.find((v) => v.at === at);
      if (!version) throw new Error('That version is no longer kept');
      const history = [{ at: page.updatedAt, title: page.title, body: page.body }, ...page.history].slice(0, PAGE_LIMITS.history);
      const next: Page = { ...page, title: version.title, body: version.body, updatedAt: this.now().toISOString(), history };
      await this.write(next, history);
      return next;
    });
  }

  // ---------- files ----------

  private queue: Promise<unknown> = Promise.resolve();

  private queued<T>(fn: () => Promise<T>): Promise<Result<T>> {
    const run = this.queue.then(() => attempt(fn));
    this.queue = run;
    return run;
  }

  private path(id: string): string {
    return joinPath(DIR, `${id}.md`);
  }

  private sidePath(id: string): string {
    return joinPath(SIDE_DIR, `${id}.json`);
  }

  /** Every page without its history. An unreadable page is left out rather than hiding the rest; opening it explains what is wrong. */
  private readAll(): Promise<Page[]> {
    return this.cache.all(
      (name) => name.endsWith('.md') && ID_RE.test(name.slice(0, -3)),
      (name) => this.read(name.slice(0, -3), false),
    );
  }

  private async read(id: string, withHistory: boolean): Promise<Page> {
    let text: string;
    try {
      text = await this.fs.readText(this.path(id));
    } catch (e) {
      if (isNotFound(e)) throw new Error('That page does not exist');
      throw e;
    }
    const page = parsePage(id, text);
    if (!withHistory) return page;
    const side = await readJsonFile<Partial<Sidecar>>(this.fs, this.sidePath(id), {});
    const history = Array.isArray(side.history) ? side.history.filter(isVersion).slice(0, PAGE_LIMITS.history) : [];
    return { ...page, history };
  }

  private async write(page: Page, history: PageVersion[]): Promise<void> {
    this.cache.forget(`${page.id}.md`);
    await this.fs.mkdir(DIR);
    await writeJsonFile(this.fs, this.sidePath(page.id), { schema_version: 1, history } satisfies Sidecar);
    const text = serializePage(page);
    await this.fs.writeTextAtomic(this.path(page.id), text, (written) => (written === text ? null : 'The page did not read back the same'));
  }

  /** Changes frontmatter only (tree, favourite, trash); the body and `updated` stay as they were. */
  private async writeMeta(page: Page, patch: Partial<Pick<Page, 'parent' | 'order' | 'favourite' | 'trashedAt' | 'folder'>>): Promise<void> {
    const text = serializePage({ ...page, ...patch });
    this.cache.forget(`${page.id}.md`);
    await this.fs.writeTextAtomic(this.path(page.id), text, (written) => (written === text ? null : 'The page did not read back the same'));
  }

  private async uniqueId(): Promise<string> {
    const d = this.now();
    const two = (n: number) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
    for (;;) {
      const id = `${stamp}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
      try {
        await this.fs.stat(this.path(id));
      } catch (e) {
        if (isNotFound(e)) return id;
        throw e;
      }
    }
  }
}

export function serializePage(page: Page): string {
  const meta = new Document({
    schema_version: 1,
    kind: 'page',
    title: page.title,
    parent: page.parent,
    order: page.order,
    favourite: page.favourite,
    tint: page.tint,
    ...(page.folder ? { folder: page.folder } : {}),
    cover: page.cover,
    cover_label: page.coverLabel,
    template: page.template,
    trashed: page.trashedAt,
    created: page.createdAt,
    updated: page.updatedAt,
    properties: page.properties.map((p) => ({ name: p.name, type: p.type, value: p.value, ...(p.options?.length ? { options: p.options } : {}) })),
  });
  const body = page.body.replace(/\s+$/, '');
  return `---\n${meta.toString().trimEnd()}\n---\n\n${body}${body ? '\n' : ''}`;
}

export function parsePage(id: string, text: string): Page {
  const m = FRONTMATTER_RE.exec(text);
  let data: Record<string, unknown> = {};
  let body = text;
  if (m) {
    try {
      data = (parse(m[1]) ?? {}) as Record<string, unknown>;
    } catch (e) {
      throw new Error(`That page's frontmatter is not valid YAML: ${(e as Error).message}`);
    }
    body = m[2].replace(/^\n/, '');
  }
  const str = (v: unknown) => (typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : '');
  return {
    schema_version: 1,
    id,
    title: str(data.title),
    parent: typeof data.parent === 'string' && ID_RE.test(data.parent) && data.parent !== id ? data.parent : null,
    order: typeof data.order === 'number' && Number.isFinite(data.order) ? data.order : 0,
    favourite: data.favourite === true,
    tint: isTint(data.tint) ? data.tint : 'pages',
    ...(cleanFolder(data.folder) ? { folder: cleanFolder(data.folder) } : {}),
    cover: typeof data.cover === 'string' && data.cover ? data.cover : null,
    coverLabel: str(data.cover_label),
    properties: cleanProperties(Array.isArray(data.properties) ? (data.properties as PageProperty[]) : []),
    template: data.template === true,
    trashedAt: str(data.trashed) || null,
    createdAt: str(data.created),
    updatedAt: str(data.updated) || str(data.created),
    body: body.replace(/\s+$/, ''),
    history: [],
  };
}

/** Cached pages are shared, never changed in place, so each one's summary is worked out once. */
const summaries = new WeakMap<Page, PageSummary>();
function summaryOf(p: Page): PageSummary {
  let s = summaries.get(p);
  if (!s) summaries.set(p, (s = summary(p)));
  return s;
}

function summary(p: Page): PageSummary {
  return {
    id: p.id,
    title: p.title,
    parent: p.parent,
    order: p.order,
    favourite: p.favourite,
    tint: p.tint,
    ...(p.folder ? { folder: p.folder } : {}),
    template: p.template,
    trashedAt: p.trashedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    links: extractWikilinkTargets(p.body),
    databases: [...new Set([...p.body.matchAll(DATABASE_RE)].map((x) => x[1]))],
    text: plainBody(p.body).slice(0, 4000),
  };
}

/** The body without Markdown marks and tags, good enough for word search and a preview line. */
export function plainBody(body: string): string {
  return body
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/^\s{0,3}([-*+] \[[ x]\]|#{1,6}|>|[-*+]|\d+[.)])\s+/gim, '')
    .replace(/\[!\w+\]/g, '')
    .replace(/[*_~`$|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function withDescendants(all: Page[], id: string): Page[] {
  const out: Page[] = [];
  const visit = (pid: string) => {
    const p = all.find((x) => x.id === pid);
    if (!p || out.includes(p)) return;
    out.push(p);
    for (const child of all.filter((x) => x.parent === pid)) visit(child.id);
  };
  visit(id);
  return out;
}

function isTint(v: unknown): v is PageTint {
  return typeof v === 'string' && (PAGE_TINTS as readonly string[]).includes(v);
}

function isVersion(v: unknown): v is PageVersion {
  const x = v as PageVersion | null;
  return !!x && typeof x.at === 'string' && typeof x.title === 'string' && typeof x.body === 'string';
}

/** Keeps only well-formed properties, with names once each. */
export function cleanProperties(list: readonly PageProperty[]): PageProperty[] {
  const out: PageProperty[] = [];
  for (const p of list) {
    if (!p || typeof p.name !== 'string' || !p.name.trim() || !PROPERTY_TYPES.includes(p.type)) continue;
    const name = p.name.trim().slice(0, 40);
    if (out.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
    const value = p.type === 'tags' ? (Array.isArray(p.value) ? p.value : String(p.value ?? '').split(',')).map((t) => String(t).trim()).filter(Boolean).slice(0, 30) : String(Array.isArray(p.value) ? p.value.join(', ') : (p.value ?? '')).slice(0, 2000);
    const options = p.type === 'select' && Array.isArray(p.options) ? [...new Set(p.options.map((o) => String(o).trim()).filter(Boolean))].slice(0, 30) : undefined;
    out.push({ name, type: p.type, value, ...(options ? { options } : {}) });
  }
  return out.slice(0, PAGE_LIMITS.properties);
}

function validate(page: Page): string | null {
  if (!page || typeof page !== 'object') return 'That is not a page';
  if (!ID_RE.test(page.id)) return 'That page does not exist';
  if (typeof page.title !== 'string' || page.title.length > PAGE_LIMITS.title) return `Keep the title under ${PAGE_LIMITS.title} characters`;
  if (typeof page.body !== 'string' || page.body.length > PAGE_LIMITS.body) return 'That page is too long; split it into two';
  if (!isTint(page.tint)) return 'That colour is not one Paroh knows';
  if (page.cover !== null && (typeof page.cover !== 'string' || !/^media\/[\w./-]+$/.test(page.cover) || page.cover.includes('..'))) return 'A cover picture has to come from your media folder';
  if (typeof page.coverLabel !== 'string' || page.coverLabel.length > 60) return 'Keep the cover words short';
  if (!Array.isArray(page.properties)) return 'The page properties could not be read';
  if (typeof page.favourite !== 'boolean' || typeof page.template !== 'boolean') return 'That page is not in a shape Paroh knows';
  return null;
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}
