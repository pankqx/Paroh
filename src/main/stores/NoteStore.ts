import { Document, parse } from 'yaml';
import { isNotFound, joinPath, type VaultFs } from '../../shared/fs/VaultFs';
import { BLOCK_TYPES, cleanFolder, cleanTags, inFolder, newBlock, parentFolder, plainText, wordCount } from '../../shared/noteBlocks';
import { blocksToMarkdown, markdownToBlocks } from '../../shared/noteMarkdown';
import { err, ok, type Result } from '../../shared/types/Result';
import type { Block, Note, NoteAiSummary, NoteInput, NoteListItem, NoteVersion } from '../../shared/types/Note';
import { readJsonFile, writeJsonFile } from '../vault/jsonFile';
import { FolderCache } from './FolderCache';
import { removeOwnedMedia } from './ownedMedia';

const DIR = 'notes';
const SIDE_DIR = '.paroh/notes';
/** Folders that hold no note yet; folders with notes come from the notes themselves. */
const FOLDERS_PATH = '.paroh/note-folders.json';
const ID_RE = /^[a-z0-9-]{1,80}$/;
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Limits that keep one runaway paste or a confused model from writing a giant file. */
export const NOTE_LIMITS = { blocks: 5000, blockText: 20_000, title: 200, history: 20 } as const;

interface Sidecar {
  schema_version: 1;
  original: Block[];
  history: NoteVersion[];
  summary?: NoteAiSummary;
}

/** Something else filed in the same folders as notes (pages), so folder actions carry it along. */
export interface FolderLink {
  folders(): Promise<string[]>;
  refileFolders(change: (folder: string) => string): Promise<Result<void>>;
}

/**
 * Notepad notes: Markdown in `notes/`, so they sync and export with the rest of the vault and open in
 * any editor; the original dictation and earlier versions in `.paroh/notes/`.
 */
export class NoteStore {
  /** The list as last read, so opening the Notepad or Pages only reads notes that changed. */
  private cache: FolderCache<NoteListItem>;
  private linked: FolderLink | null = null;

  constructor(
    private fs: VaultFs,
    private now: () => Date = () => new Date(),
  ) {
    this.cache = new FolderCache(fs, DIR);
  }

  /** Pages share the notes' folders: renaming or removing a folder refiles them too. */
  linkFolders(link: FolderLink): void {
    this.linked = link;
  }

  async list(): Promise<Result<NoteListItem[]>> {
    return attempt(async () => {
      // One unreadable note is left out rather than hiding the others; opening it reports the problem.
      const items = await this.cache.all(isNoteFile, async (name) => listItem(await this.readNote(name.slice(0, -3), false)));
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }

  load(id: string): Promise<Result<Note>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That note does not exist'));
    return attempt(() => this.readNote(id, true));
  }

  create(input: NoteInput = {}): Promise<Result<Note>> {
    return this.queued(async () => {
      const at = this.now().toISOString();
      const blocks = input.blocks?.length ? input.blocks : [newBlock('p')];
      const note: Note = {
        schema_version: 1,
        id: await this.uniqueId(),
        title: (input.title ?? '').trim(),
        blocks,
        tags: cleanTags(input.tags ?? []),
        ...(cleanFolder(input.folder) ? { folder: cleanFolder(input.folder) } : {}),
        pinned: false,
        archived: false,
        createdAt: at,
        updatedAt: at,
        spokenSeconds: Math.max(0, Math.round(input.spokenSeconds ?? 0)),
        original: input.original ?? [],
        history: [],
      };
      const problem = validate(note);
      if (problem) throw new Error(problem);
      await this.write(note);
      return note;
    });
  }

  /** Replaces the whole note; returns it with the new `updatedAt`. */
  save(note: Note): Promise<Result<Note>> {
    const problem = validate(note);
    if (problem) return Promise.resolve(err(problem));
    return this.queued(async () => {
      // Saving a note that was deleted elsewhere would bring it back without anyone asking.
      let onDisk: Note;
      try {
        onDisk = await this.readNote(note.id, false);
      } catch (e) {
        if (e instanceof Error && e.message === 'That note does not exist') throw new Error('That note was deleted');
        throw e;
      }
      const next: Note = {
        ...note,
        schema_version: 1,
        title: note.title.trim(),
        tags: cleanTags(note.tags),
        // The folder changes only through move and the folder actions, so an editor holding an older copy can't undo a move.
        folder: onDisk.folder,
        history: note.history.slice(0, NOTE_LIMITS.history),
        updatedAt: this.now().toISOString(),
      };
      await this.write(next);
      return next;
    });
  }

  remove(id: string): Promise<Result<void>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That note does not exist'));
    return this.queued(async () => {
      this.cache.forget(`${id}.md`);
      await this.fs.remove(this.path(id));
      await this.fs.remove(this.sidePath(id));
      await removeOwnedMedia(this.fs, { kind: 'note', id }, DIR, '.md');
    });
  }

  // ----- Folders -----

  /** Every folder, sorted: the ones notes are filed in, their parents, and empty ones made in the app. */
  async folders(): Promise<Result<string[]>> {
    return attempt(async () => this.allFolders());
  }

  addFolder(path: string): Promise<Result<string[]>> {
    const clean = cleanFolder(path);
    if (!clean) return Promise.resolve(err('Give the folder a name'));
    return this.queued(async () => {
      const kept = await this.keptFolders();
      if (!kept.includes(clean)) await this.writeFolders([...kept, clean]);
      return this.allFolders();
    });
  }

  /** Files a note in a folder (empty for the top level) without touching anything else in it. */
  move(id: string, folder: string): Promise<Result<NoteListItem>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That note does not exist'));
    const clean = cleanFolder(folder);
    return this.queued(async () => {
      const note = await this.readNote(id, true);
      const next: Note = { ...note, folder: clean || undefined };
      await this.write(next);
      return listItem(next);
    });
  }

  /** Renames or moves a folder, and everything inside it, notes and folders alike. */
  renameFolder(from: string, to: string): Promise<Result<string[]>> {
    const a = cleanFolder(from);
    const b = cleanFolder(to);
    if (!a || !b) return Promise.resolve(err('Give the folder a name'));
    if (inFolder(b, a) && a !== b) return Promise.resolve(err('A folder can’t go inside itself'));
    return this.queued(async () => {
      await this.refile((f) => (inFolder(f, a) ? b + f.slice(a.length) : f));
      return this.allFolders();
    });
  }

  /** Removes a folder. Nothing is deleted: its notes and folders move up into the folder it was in. */
  removeFolder(path: string): Promise<Result<string[]>> {
    const a = cleanFolder(path);
    if (!a) return Promise.resolve(err('That folder does not exist'));
    const up = parentFolder(a);
    return this.queued(async () => {
      await this.refile((f) => (inFolder(f, a) ? cleanFolder(`${up}/${f.slice(a.length + 1)}`) : f));
      return this.allFolders();
    });
  }

  /** Changes the folder of every note and kept folder by `change`. */
  private async refile(change: (folder: string) => string): Promise<void> {
    const names = (await this.fs.list(DIR).catch(() => [] as string[])).filter(isNoteFile);
    for (const name of names) {
      const id = name.slice(0, -3);
      const note = await this.readNote(id, true).catch(() => null);
      if (!note) continue;
      const before = note.folder ?? '';
      const after = change(before);
      if (after !== before) await this.write({ ...note, folder: after || undefined });
    }
    const kept = await this.keptFolders();
    await this.writeFolders(kept.map(change).filter(Boolean));
    if (this.linked) {
      const r = await this.linked.refileFolders(change);
      if (!r.ok) throw new Error(r.error);
    }
  }

  private async keptFolders(): Promise<string[]> {
    const data = await readJsonFile<{ folders?: unknown }>(this.fs, FOLDERS_PATH, {});
    return Array.isArray(data.folders) ? [...new Set(data.folders.map(cleanFolder).filter(Boolean))] : [];
  }

  private async writeFolders(folders: string[]): Promise<void> {
    await writeJsonFile(this.fs, FOLDERS_PATH, { schema_version: 1, folders: [...new Set(folders)].sort() });
  }

  private async allFolders(): Promise<string[]> {
    const all = new Set<string>();
    const add = (f: string) => {
      for (let p = f; p; p = parentFolder(p)) all.add(p);
    };
    (await this.keptFolders()).forEach(add);
    (this.linked ? await this.linked.folders() : []).forEach(add);
    const items = await this.cache.all(isNoteFile, async (name) => listItem(await this.readNote(name.slice(0, -3), false)));
    items.forEach((n) => n.folder && add(n.folder));
    return [...all].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: 'base', numeric: true }));
  }

  private queue: Promise<unknown> = Promise.resolve();

  /** One write at a time, so a fast autosave and a pin click can't interleave their files. */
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

  private async write(note: Note): Promise<void> {
    this.cache.forget(`${note.id}.md`);
    await this.fs.mkdir(DIR);
    const side: Sidecar = { schema_version: 1, original: note.original, history: note.history, ...(note.summary ? { summary: note.summary } : {}) };
    // The sidecar first: if Paroh stops between the two writes, the Markdown still holds the older text, never newer text without its history.
    await writeJsonFile(this.fs, this.sidePath(note.id), side);
    const text = serializeNote(note);
    await this.fs.writeTextAtomic(this.path(note.id), text, (written) => (written === text ? null : 'The note did not read back the same'));
  }

  private async readNote(id: string, withSidecar: boolean): Promise<Note> {
    let text: string;
    try {
      text = await this.fs.readText(this.path(id));
    } catch (e) {
      if (isNotFound(e)) throw new Error('That note does not exist');
      throw e;
    }
    const note = parseNote(id, text);
    if (!withSidecar) return note;
    const side = await readJsonFile<Partial<Sidecar>>(this.fs, this.sidePath(id), {});
    return {
      ...note,
      original: Array.isArray(side.original) ? side.original.filter(isBlock) : [],
      history: Array.isArray(side.history) ? side.history.filter(isVersion).slice(0, NOTE_LIMITS.history) : [],
      ...(isSummary(side.summary) ? { summary: side.summary } : {}),
    };
  }

  /** Sortable and readable: `2026-12-12-164105-k3fz`. */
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

export function serializeNote(note: Note): string {
  const meta = new Document({
    schema_version: 1,
    kind: 'note',
    title: note.title,
    tags: note.tags,
    ...(note.folder ? { folder: note.folder } : {}),
    pinned: note.pinned,
    archived: note.archived,
    created: note.createdAt,
    updated: note.updatedAt,
    spoken_seconds: note.spokenSeconds,
  });
  return `---\n${meta.toString().trimEnd()}\n---\n\n${blocksToMarkdown(note.blocks)}\n`;
}

export function parseNote(id: string, text: string): Note {
  const m = FRONTMATTER_RE.exec(text);
  let data: Record<string, unknown> = {};
  let body = text;
  if (m) {
    try {
      data = (parse(m[1]) ?? {}) as Record<string, unknown>;
    } catch (e) {
      throw new Error(`That note's frontmatter is not valid YAML: ${(e as Error).message}`);
    }
    body = m[2];
  }
  const blocks = markdownToBlocks(body);
  return {
    schema_version: 1,
    id,
    title: typeof data.title === 'string' ? data.title : '',
    blocks: blocks.length ? blocks : [newBlock('p')],
    tags: Array.isArray(data.tags) ? cleanTags(data.tags.filter((t): t is string => typeof t === 'string')) : [],
    ...(cleanFolder(data.folder) ? { folder: cleanFolder(data.folder) } : {}),
    pinned: data.pinned === true,
    archived: data.archived === true,
    createdAt: when(data.created),
    updatedAt: when(data.updated) || when(data.created),
    spokenSeconds: typeof data.spoken_seconds === 'number' && data.spoken_seconds > 0 ? Math.round(data.spoken_seconds) : 0,
    original: [],
    history: [],
  };
}

function isNoteFile(name: string): boolean {
  return name.endsWith('.md') && ID_RE.test(name.slice(0, -3));
}

function listItem(note: Note): NoteListItem {
  return {
    id: note.id,
    title: note.title,
    text: plainText(note.blocks),
    tags: note.tags,
    ...(note.folder ? { folder: note.folder } : {}),
    pinned: note.pinned,
    archived: note.archived,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    spokenSeconds: note.spokenSeconds,
    words: wordCount(note.blocks),
  };
}

function when(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' ? value : '';
}

function isBlock(b: unknown): b is Block {
  const x = b as Block | null;
  return !!x && typeof x.id === 'string' && typeof x.text === 'string' && BLOCK_TYPES.includes(x.type);
}

function isVersion(v: unknown): v is NoteVersion {
  const x = v as NoteVersion | null;
  return !!x && typeof x.at === 'string' && typeof x.label === 'string' && typeof x.title === 'string' && Array.isArray(x.blocks) && x.blocks.every(isBlock);
}

function isSummary(s: unknown): s is NoteAiSummary {
  const x = s as NoteAiSummary | null;
  return !!x && typeof x.text === 'string' && Array.isArray(x.points) && x.points.every((p) => typeof p === 'string');
}

function validate(note: Note): string | null {
  if (!note || typeof note !== 'object') return 'That is not a note';
  if (!ID_RE.test(note.id)) return 'That note does not exist';
  if (typeof note.title !== 'string' || note.title.length > NOTE_LIMITS.title) return `Keep the title under ${NOTE_LIMITS.title} characters`;
  if (!Array.isArray(note.tags) || note.tags.some((t) => typeof t !== 'string')) return 'Tags must be words';
  if (note.folder !== undefined && (typeof note.folder !== 'string' || note.folder.length > 400)) return 'That folder name is too long';
  if (!Array.isArray(note.blocks) || !note.blocks.every(isBlock)) return 'The note has a line Paroh cannot read';
  if (note.blocks.length > NOTE_LIMITS.blocks) return 'That note is too long; split it into two';
  if (note.blocks.some((b) => b.text.length > NOTE_LIMITS.blockText)) return 'One line of that note is too long';
  if (!Array.isArray(note.original) || !note.original.every(isBlock) || note.original.length > NOTE_LIMITS.blocks) return 'The original dictation could not be kept';
  if (!Array.isArray(note.history) || !note.history.every(isVersion)) return 'The note history could not be kept';
  if (note.summary !== undefined && !isSummary(note.summary)) return 'The summary could not be kept';
  if (typeof note.pinned !== 'boolean' || typeof note.archived !== 'boolean') return 'That note is not in a shape Paroh knows';
  if (typeof note.spokenSeconds !== 'number' || !Number.isFinite(note.spokenSeconds) || note.spokenSeconds < 0) return 'That note is not in a shape Paroh knows';
  return null;
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}
