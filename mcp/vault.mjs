import { mkdir, open, readdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { splitFrontmatter } from './frontmatter.mjs';

/*
 * Everything the connector knows about a Paroh vault: where it is, which files hold what, how to search
 * them and the few careful ways it may write. The MCP part (paroh-mcp.mjs) only turns tool calls into
 * calls to these functions, so they can be tested on a folder without any Claude app.
 *
 * What Claude can see: journal entries, notes, pages, Tasks.md and Habits.md.
 * What it never sees: money files (Money.md, Spending.md, Loans.md), audio, photos and videos, boards and
 * databases, and Paroh's own `.paroh/` folder (history, trash, index).
 */

export const VERSION = '0.1.0';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9-]{1,80}$/;
/** Files Claude may never read, even by path. */
const PRIVATE_FILES = new Set(['money.md', 'spending.md', 'loans.md']);
/** One read returns at most this much text; longer files come in parts. */
export const READ_LIMIT = 12_000;

// ---------------- where the vault is ----------------

/**
 * The vault folder, in this order: `--vault <folder>`, the PAROH_VAULT variable, the folder chosen in
 * Paroh's settings (snap or regular install), then ~/Paroh.
 */
export async function findVault({ argv = process.argv.slice(2), env = process.env, home = homedir() } = {}) {
  const i = argv.indexOf('--vault');
  if (i >= 0 && argv[i + 1]) return resolve(expandHome(argv[i + 1], home));
  if (env.PAROH_VAULT) return resolve(expandHome(env.PAROH_VAULT, home));
  const settingsFiles = [
    join(home, 'snap', 'paroh', 'current', '.config', 'Paroh', 'settings.json'),
    join(home, '.config', 'Paroh', 'settings.json'),
    join(home, '.config', 'paroh', 'settings.json'),
  ];
  for (const file of settingsFiles) {
    try {
      const settings = JSON.parse(await readFile(file, 'utf8'));
      if (typeof settings.vaultPath === 'string' && settings.vaultPath) return resolve(settings.vaultPath);
    } catch {
      // No settings there; try the next place.
    }
  }
  return join(home, 'Paroh');
}

/** Writing is off unless `--allow-write` is passed or PAROH_MCP_WRITE is 1 or true. */
export function writeAllowed({ argv = process.argv.slice(2), env = process.env } = {}) {
  return argv.includes('--allow-write') || /^(1|true|yes)$/i.test(env.PAROH_MCP_WRITE ?? '');
}

function expandHome(p, home) {
  return p === '~' ? home : p.startsWith('~/') ? join(home, p.slice(2)) : p;
}

// ---------------- reading the vault ----------------

/**
 * Every document Claude may see, as { kind, path, title, date, folder, tags, mood, archived, body }.
 * `path` is relative to the vault with `/`, and is what `readDoc` takes.
 */
export async function loadDocs(root) {
  const docs = [];
  for (const name of await safeReaddir(root)) {
    // Journal entries live in month folders: 2026-12/2026-12-20.md
    if (/^\d{4}-\d{2}$/.test(name)) {
      for (const file of await safeReaddir(join(root, name))) {
        const date = file.replace(/\.md$/, '');
        if (!file.endsWith('.md') || !DATE_RE.test(date) || date.slice(0, 7) !== name) continue;
        const doc = await readMarkdown(root, `${name}/${file}`);
        if (!doc) continue;
        const d = doc.data;
        docs.push({ kind: 'journal', path: doc.path, title: str(d.title), date, tags: list(d.tags), mood: str(d.mood), body: doc.body });
      }
    }
  }
  for (const file of await safeReaddir(join(root, 'notes'))) {
    if (!file.endsWith('.md') || !ID_RE.test(file.slice(0, -3))) continue;
    const doc = await readMarkdown(root, `notes/${file}`);
    if (!doc) continue;
    const d = doc.data;
    if (d.trashed) continue;
    docs.push({ kind: 'note', path: doc.path, title: str(d.title), date: day(d.updated) || day(d.created) || doc.mdate, folder: str(d.folder), tags: list(d.tags), archived: d.archived === true, body: doc.body });
  }
  for (const file of await safeReaddir(join(root, 'pages'))) {
    if (!file.endsWith('.md') || !ID_RE.test(file.slice(0, -3))) continue;
    const doc = await readMarkdown(root, `pages/${file}`);
    if (!doc) continue;
    const d = doc.data;
    if (d.trashed || d.template === true) continue; // trashed pages and page templates stay out
    docs.push({ kind: 'page', path: doc.path, title: str(d.title), date: day(d.updated) || day(d.created) || doc.mdate, folder: str(d.folder), tags: [], body: doc.body });
  }
  for (const [file, kind, title] of [['Tasks.md', 'tasks', 'Tasks'], ['Habits.md', 'habits', 'Habits']]) {
    const doc = await readMarkdown(root, file);
    if (doc) docs.push({ kind, path: file, title, date: doc.mdate, tags: [], body: doc.body });
  }
  return docs;
}

async function readMarkdown(root, path) {
  const full = join(root, path);
  try {
    const [text, info] = await Promise.all([readFile(full, 'utf8'), stat(full)]);
    const { data, body } = splitFrontmatter(text);
    return { path, data, body: cleanBody(body), mdate: info.mtime.toISOString().slice(0, 10) };
  } catch {
    return null; // unreadable or removed while we were reading: leave it out
  }
}

/**
 * Paroh's own comments (like the one at the top of Tasks.md) are noise to Claude, so they are left out.
 * Removing one can join the pieces of another (`<!<!-- x -->-- y -->`), so this repeats until none is left.
 * The text only ever goes to Claude as plain text, never into a web page.
 */
function cleanBody(body) {
  let text = body;
  for (let before = ''; before !== text; ) {
    before = text;
    text = text.replace(/<!--[\s\S]*?-->/g, '');
  }
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * One document's text by its path, or a journal day by its date (YYYY-MM-DD). Long files come in parts:
 * pass the `offset` the previous part gave.
 */
export async function readDoc(root, { path, date, offset = 0 }) {
  let rel = path;
  if (!rel && date) {
    if (!DATE_RE.test(date)) return { error: 'A date looks like 2026-12-20.' };
    rel = `${date.slice(0, 7)}/${date}.md`;
  }
  if (!rel) return { error: 'Give a path from the search results, or a date.' };
  const why = unreadable(rel);
  if (why) return { error: why };
  const doc = (await loadDocs(root)).find((d) => d.path === rel);
  if (!doc) return { error: date ? `There is no journal entry for ${date}.` : `Nothing readable at ${rel}.` };
  const start = Math.max(0, Math.floor(offset));
  const part = doc.body.slice(start, start + READ_LIMIT);
  const next = start + part.length < doc.body.length ? start + part.length : null;
  return { doc, text: part, next, total: doc.body.length };
}

/** Why a path may not be read, or null when it may. Keeps Claude inside the vault and out of private files. */
export function unreadable(rel) {
  if (typeof rel !== 'string' || !rel.endsWith('.md')) return 'Only Markdown files from the search results can be read.';
  const parts = rel.split('/');
  if (rel.startsWith('/') || parts.some((p) => p === '..' || p === '' || p.startsWith('.'))) return 'That path is outside the readable part of the vault.';
  if (PRIVATE_FILES.has(rel.toLowerCase())) return 'Money files stay private: the connector never reads them.';
  return null;
}

// ---------------- searching ----------------

/** Lowercase words of two letters or more; quoted phrases stay together. */
export function queryTerms(query) {
  const terms = [];
  for (const m of String(query ?? '').toLowerCase().matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = (m[1] ?? m[2]).trim();
    if (t.length >= 2 && !terms.includes(t)) terms.push(t);
  }
  return terms.slice(0, 12);
}

/**
 * Ranks documents by how many of the words they contain (all words first), then how often, with a hit in
 * the title worth more. Returns the best `limit` with a short snippet around the first hit.
 */
export function search(docs, { query, kind, folder, tag, from, to, limit = 8 }) {
  const terms = queryTerms(query);
  if (!terms.length) return { terms, total: 0, hits: [] };
  const scored = [];
  for (const d of filterDocs(docs, { kind, folder, tag, from, to })) {
    const title = d.title.toLowerCase();
    const body = d.body.toLowerCase();
    const tags = (d.tags ?? []).join(' ');
    let matched = 0;
    let score = 0;
    for (const t of terms) {
      const inTitle = title.includes(t) || tags.includes(t);
      const count = countOf(body, t);
      if (inTitle || count) matched++;
      score += (inTitle ? 6 : 0) + Math.min(count, 8);
    }
    if (matched) scored.push({ d, matched, score });
  }
  scored.sort((a, b) => b.matched - a.matched || b.score - a.score || (b.d.date ?? '').localeCompare(a.d.date ?? ''));
  const max = clamp(limit, 1, 25);
  return { terms, total: scored.length, hits: scored.slice(0, max).map(({ d }) => ({ ...summary(d), snippet: snippet(d.body, terms) })) };
}

/** Narrows documents by kind, Notes folder (and what is inside it), tag and date range. */
export function filterDocs(docs, { kind, folder, tag, from, to } = {}) {
  const f = folder ? String(folder).replace(/^\/+|\/+$/g, '').toLowerCase() : '';
  const t = tag ? String(tag).replace(/^#/, '').toLowerCase() : '';
  return docs.filter(
    (d) =>
      (!kind || d.kind === kind) &&
      (!f || (d.folder ?? '').toLowerCase() === f || (d.folder ?? '').toLowerCase().startsWith(`${f}/`)) &&
      (!t || (d.tags ?? []).includes(t)) &&
      (!from || (d.date ?? '') >= from) &&
      (!to || (d.date ?? '') <= to),
  );
}

function countOf(haystack, needle) {
  let n = 0;
  for (let i = haystack.indexOf(needle); i >= 0 && n < 50; i = haystack.indexOf(needle, i + needle.length)) n++;
  return n;
}

/** About 200 characters around the first word found, on one line. */
export function snippet(body, terms, size = 200) {
  const flat = body.replace(/\s+/g, ' ').trim();
  const lower = flat.toLowerCase();
  const at = Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0), Infinity);
  if (!Number.isFinite(at)) return flat.slice(0, size) + (flat.length > size ? '…' : '');
  const start = Math.max(0, at - Math.floor(size / 3));
  return (start > 0 ? '…' : '') + flat.slice(start, start + size) + (start + size < flat.length ? '…' : '');
}

/** The short facts about a document that lists and search results show. */
export function summary(d) {
  return {
    kind: d.kind,
    path: d.path,
    title: d.title || (d.kind === 'journal' ? 'Untitled entry' : 'Untitled'),
    date: d.date,
    ...(d.folder ? { folder: d.folder } : {}),
    ...(d.tags?.length ? { tags: d.tags } : {}),
    ...(d.mood ? { mood: d.mood } : {}),
    ...(d.archived ? { archived: true } : {}),
    words: words(d.body),
  };
}

// ---------------- overview, lists, tasks ----------------

/** A cheap first look: what is in the vault, the latest entries, folders, tags, open tasks and an About me page. */
export function overview(docs) {
  const count = (k) => docs.filter((d) => d.kind === k).length;
  const journal = docs.filter((d) => d.kind === 'journal').sort((a, b) => b.date.localeCompare(a.date));
  const folders = new Map();
  const tags = new Map();
  for (const d of docs) {
    if (d.folder) folders.set(d.folder, (folders.get(d.folder) ?? 0) + 1);
    for (const t of d.tags ?? []) tags.set(t, (tags.get(t) ?? 0) + 1);
  }
  const tasks = docs.find((d) => d.kind === 'tasks');
  const about = docs.find((d) => (d.kind === 'note' || d.kind === 'page') && /^about me\b/i.test(d.title.trim()));
  return {
    counts: { journal: journal.length, notes: count('note'), pages: count('page') },
    journalRange: journal.length ? { first: journal[journal.length - 1].date, last: journal[0].date } : null,
    latest: journal.slice(0, 7).map(summary),
    folders: [...folders].sort((a, b) => b[1] - a[1]).slice(0, 30),
    tags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 30),
    openTasks: tasks ? parseTasks(tasks.body).filter((t) => !t.done).length : 0,
    about: about ? { path: about.path, title: about.title, text: about.body.slice(0, 3000) } : null,
  };
}

/** Notes, pages or journal entries, newest first, with their facts but not their text. */
export function listDocs(docs, { kind, folder, tag, from, to, limit = 30 }) {
  const list = filterDocs(docs, { kind, folder, tag, from, to }).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return { total: list.length, items: list.slice(0, clamp(limit, 1, 100)).map((d) => ({ ...summary(d), preview: snippet(d.body, [], 120) })) };
}

/**
 * Tasks.md lines as { text, done, due, priority }. The line format is Paroh's (Obsidian Tasks style):
 * `- [ ] Call the bank ⏫ 🔁 every week ➕ 2026-12-17 📅 2026-12-18 🆔 3f2a…`; subtasks are indented.
 */
export function parseTasks(body) {
  const tasks = [];
  for (const line of body.split('\n')) {
    const m = /^(\s*)[-*+]\s+\[( |x|X)\]\s+(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[3];
    const due = /📅\s*(\d{4}-\d{2}-\d{2})/.exec(rest)?.[1];
    const priority = /⏫|🔺/.test(rest) ? 'high' : /🔼/.test(rest) ? 'medium' : /🔽/.test(rest) ? 'low' : undefined;
    const text = rest.split(/\s(?:⏫|🔺|🔼|🔽|🔁|➕|📅|✅|🆔)/u)[0].trim();
    tasks.push({ text, done: m[2] !== ' ', sub: m[1].length >= 2, ...(due ? { due } : {}), ...(priority ? { priority } : {}) });
  }
  return tasks;
}

// ---------------- writing (only when switched on) ----------------

const AI_MARK = '✦ ';

/**
 * Marks each paragraph, heading, list item and quote as written by AI, the way Paroh's Notes mark text
 * from a model (`✦ ` after the list marker). Paroh then shows those lines as AI-written.
 */
export function markAi(markdown) {
  const out = [];
  let inParagraph = false;
  let inFence = false;
  for (const line of String(markdown).replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(line)) inFence = !inFence;
    if (inFence || /^```/.test(line) || !line.trim()) {
      out.push(line);
      inParagraph = false;
      continue;
    }
    let m;
    if ((m = /^(#{1,6}\s+)(.*)$/.exec(line))) {
      out.push(`${m[1]}${AI_MARK}${m[2]}`);
      inParagraph = false;
    } else if ((m = /^(\s{0,3}[-*+]\s+\[[ xX]\]\s?|\s{0,3}[-*+]\s+|\s{0,3}\d+[.)]\s+)(.*)$/.exec(line))) {
      out.push(`${m[1]}${AI_MARK}${m[2]}`);
      inParagraph = false;
    } else if ((m = /^(\s{0,3}>\s?)(.*)$/.exec(line))) {
      out.push(inParagraph ? line : `${m[1]}${AI_MARK}${m[2]}`);
      inParagraph = true;
    } else if (/^\s{2,}/.test(line) || inParagraph) {
      out.push(line); // a continuation line: the block is already marked
    } else {
      out.push(`${AI_MARK}${line}`);
      inParagraph = true;
    }
  }
  return out.join('\n');
}

/** A new note in notes/, tagged `from-claude`, with every line marked as AI-written. */
export async function createNote(root, { title, text, folder, tags = [] }, now = new Date()) {
  const cleanTitle = oneLine(title).slice(0, 200);
  if (!cleanTitle) return { error: 'A note needs a title.' };
  if (!String(text ?? '').trim()) return { error: 'A note needs some text.' };
  const cleanTags = [...new Set([...(Array.isArray(tags) ? tags : []), 'from-claude'].map((t) => oneLine(t).toLowerCase().replace(/^#+/, '').slice(0, 40)).filter(Boolean))].slice(0, 20);
  const cleanFolder = String(folder ?? '')
    .split(/[/\\]/)
    .map((s) => s.replace(/[<>:"|?*]/g, '').trim().replace(/^\.+/, '').slice(0, 60))
    .filter(Boolean)
    .slice(0, 5)
    .join('/');
  const id = await uniqueNoteId(root, now);
  const iso = now.toISOString();
  const lines = ['---', 'schema_version: 1', 'kind: note', `title: ${JSON.stringify(cleanTitle)}`, `tags: [${cleanTags.map((t) => JSON.stringify(t)).join(', ')}]`];
  if (cleanFolder) lines.push(`folder: ${JSON.stringify(cleanFolder)}`);
  lines.push('pinned: false', 'archived: false', `created: ${iso}`, `updated: ${iso}`, 'spoken_seconds: 0', 'source: claude', '---', '', markAi(String(text).trim()), '');
  const path = `notes/${id}.md`;
  await writeAtomic(join(root, path), lines.join('\n'));
  return { path, title: cleanTitle, folder: cleanFolder, tags: cleanTags };
}

async function uniqueNoteId(root, d) {
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  for (;;) {
    const id = `${stamp}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
    if (!(await exists(join(root, 'notes', `${id}.md`)))) return id;
  }
}

/**
 * Adds text at the end of a day's journal entry under a "✦ From Claude" heading, keeping everything
 * already there. A day with no entry yet gets a new one.
 */
export async function appendJournal(root, { date, text }, now = new Date()) {
  const when = date || localDate(now);
  if (!DATE_RE.test(when)) return { error: 'A date looks like 2026-12-20.' };
  if (!String(text ?? '').trim()) return { error: 'There is no text to add.' };
  const path = `${when.slice(0, 7)}/${when}.md`;
  const full = join(root, path);
  const addition = `### ${AI_MARK}From Claude\n\n${String(text).trim()}\n`;
  const created = await updateFile(full, (old) => {
    if (old === null) return `---\nschema_version: 1\ndate: ${JSON.stringify(when)}\ntitle: ""\ntags: []\nvisibility: private\n---\n\n${addition}`;
    return `${old.replace(/\s+$/, '')}\n\n${addition}`;
  });
  return { path, created };
}

/** Adds one open task at the end of Tasks.md, marked `✦` so it shows that Claude added it. */
export async function addTask(root, { text, due }, now = new Date()) {
  const clean = oneLine(text).slice(0, 500);
  if (!clean) return { error: 'A task needs some text.' };
  if (due && !DATE_RE.test(due)) return { error: 'A due date looks like 2026-12-20.' };
  const line = `- [ ] ${AI_MARK}${clean} ➕ ${localDate(now)}${due ? ` 📅 ${due}` : ''}`;
  await updateFile(join(root, 'Tasks.md'), (old) => {
    if (old === null) return `---\nschema_version: 1\nkind: tasks\n---\n# Tasks\n\n${line}\n`;
    return `${old.replace(/\s+$/, '')}\n${line}\n`;
  });
  return { path: 'Tasks.md', line };
}

/**
 * Reads a file, changes it and writes it back atomically. If the file changed while we worked (Paroh saved
 * it), the change is made again on the new text, so nothing Paroh wrote is lost. Returns true for a new file.
 */
async function updateFile(full, change) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = await readOrNull(full);
    const next = change(before?.text ?? null);
    const now = await readOrNull(full);
    if ((now?.text ?? null) !== (before?.text ?? null)) continue;
    await writeAtomic(full, next);
    return before === null;
  }
  throw new Error('The file kept changing while Claude tried to write to it. Try again in a moment.');
}

async function readOrNull(full) {
  try {
    return { text: await readFile(full, 'utf8') };
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

/** Writes `file.tmp`, flushes it to disk, then renames it over the real file, like Paroh's own writes. */
export async function writeAtomic(full, text) {
  await mkdir(dirname(full), { recursive: true });
  const tmp = `${full}.${process.pid}.tmp`;
  const handle = await open(tmp, 'w');
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(tmp, full);
  } catch (e) {
    await unlink(tmp).catch(() => {});
    throw e;
  }
}

// ---------------- small helpers ----------------

async function safeReaddir(dir) {
  try {
    return (await readdir(dir)).sort();
  } catch {
    return [];
  }
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => x.toLowerCase()) : []);
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
const words = (s) => (s.match(/\S+/g) ?? []).length;
const oneLine = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(n) || lo)));
function localDate(d) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
