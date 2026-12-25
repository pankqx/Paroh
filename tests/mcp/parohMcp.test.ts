import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serializeEntry, parseEntry } from '../../src/main/vault/frontmatter';
import { parseNote, serializeNote } from '../../src/main/stores/NoteStore';
import { serializePage } from '../../src/main/stores/PageStore';
import { parseTasks as parohParseTasks, serializeTasks } from '../../src/shared/listMarkdown';
import { newBlock } from '../../src/shared/noteBlocks';
import type { Note } from '../../src/shared/types/Note';
import type { Page } from '../../src/shared/types/Page';
// The connector is plain JavaScript (no build step), so it is imported as is.
import { createServer } from '../../mcp/paroh-mcp.mjs';
import { scalar, splitFrontmatter } from '../../mcp/frontmatter.mjs';
import { findVault, loadDocs, markAi, queryTerms, readDoc, search, unreadable } from '../../mcp/vault.mjs';

let vault: string;

const note = (over: Partial<Note>): Note => ({
  schema_version: 1,
  id: '2026-12-20-093000-k3fz',
  title: 'Class notes, the Paroh way',
  blocks: [newBlock('h', 'Photosynthesis'), newBlock('p', 'Plants turn light, water and carbon dioxide into sugar and oxygen.')],
  tags: ['demo', 'biology'],
  folder: 'Uni/Semester 3',
  pinned: false,
  archived: false,
  createdAt: '2026-12-20T09:30:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  spokenSeconds: 0,
  original: [],
  history: [],
  ...over,
});

const page = (over: Partial<Page>): Page => ({
  schema_version: 1,
  id: 'about-me',
  title: 'About me',
  parent: null,
  order: 0,
  favourite: false,
  tint: 'pages',
  cover: null,
  coverLabel: '',
  properties: [{ name: 'Status', type: 'select', value: 'Done', options: ['Todo', 'Done'] }],
  template: false,
  trashedAt: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-02T08:00:00.000Z',
  body: 'I study MCA in Mangaluru and I love quiet Sunday mornings.',
  history: [],
  ...over,
});

beforeEach(async () => {
  vault = await mkdtemp(join(tmpdir(), 'paroh-mcp-'));
  await mkdir(join(vault, '2026-12'), { recursive: true });
  await mkdir(join(vault, 'notes'));
  await mkdir(join(vault, 'pages'));
  await mkdir(join(vault, '.paroh'));
  await writeFile(
    join(vault, '2026-12', '2026-12-19.md'),
    serializeEntry({ schema_version: 1, date: '2026-12-19', title: 'Slow sundays', mood: 'good', tags: ['coffee'], visibility: 'private', body: 'Coffee on the balcony, then two hours on the app before anyone else woke up.\n' } as never),
  );
  await writeFile(join(vault, '2026-12', '2026-12-21.md'), serializeEntry({ schema_version: 1, date: '2026-12-21', title: '', tags: [], visibility: 'private', body: 'Exam prep all day.\n' } as never));
  await writeFile(join(vault, 'notes', '2026-12-20-093000-k3fz.md'), serializeNote(note({})));
  // A long title that yaml wraps onto a second line.
  const longTitle = 'A very long note title that goes on and on so that the yaml library has to wrap it onto two lines';
  await writeFile(join(vault, 'notes', '2026-12-20-100000-long.md'), serializeNote(note({ id: '2026-12-20-100000-long', title: longTitle, folder: undefined, tags: [] })));
  await writeFile(join(vault, 'pages', 'about-me.md'), serializePage(page({})));
  await writeFile(join(vault, 'pages', 'old-page.md'), serializePage(page({ id: 'old-page', title: 'Old exam plan', trashedAt: '2026-12-10T00:00:00.000Z', body: 'exam secrets' })));
  await writeFile(join(vault, 'Tasks.md'), serializeTasks([
    { id: 't1', text: 'Call the bank', createdDate: '2026-12-17', dueDate: '2026-12-26', done: false, priority: 'high', subtasks: [{ id: 's1', text: 'Find the account number', done: true }] },
    { id: 't2', text: 'Buy milk', createdDate: '2026-12-17', done: true, doneDate: '2026-12-18' },
  ] as never));
  await writeFile(join(vault, 'Money.md'), '# Money\n\n- Ravi owes 500 exam fee\n');
  await writeFile(join(vault, '.paroh', 'secret.md'), 'exam history');
});

afterEach(async () => {
  await rm(vault, { recursive: true, force: true });
});

describe('frontmatter reader', () => {
  it('reads the keys Paroh writes, including a wrapped title, and skips nested properties', async () => {
    const docs = await loadDocs(vault);
    const long = docs.find((d: { path: string }) => d.path.endsWith('long.md'));
    expect(long.title).toBe('A very long note title that goes on and on so that the yaml library has to wrap it onto two lines');
    const cls = docs.find((d: { path: string }) => d.path === 'notes/2026-12-20-093000-k3fz.md');
    expect(cls).toMatchObject({ kind: 'note', title: 'Class notes, the Paroh way', folder: 'Uni/Semester 3', tags: ['demo', 'biology'], date: '2026-12-20' });
    const entry = docs.find((d: { path: string }) => d.path === '2026-12/2026-12-19.md');
    expect(entry).toMatchObject({ kind: 'journal', title: 'Slow sundays', mood: 'good', tags: ['coffee'], date: '2026-12-19' });
  });

  it('reads quoted values, flow lists and block lists', () => {
    expect(scalar(`'it''s'`)).toBe("it's");
    expect(scalar('"a \\"b\\""')).toBe('a "b"');
    expect(scalar('[a, "b, c"]')).toEqual(['a', 'b, c']);
    expect(splitFrontmatter('---\ntags:\n  - one\n  - two\nn: 3\n---\nbody').data).toEqual({ tags: ['one', 'two'], n: 3 });
    expect(splitFrontmatter('no frontmatter').body).toBe('no frontmatter');
  });
});

describe('what Claude may see', () => {
  it('leaves out trashed pages, money files and the .paroh folder', async () => {
    const docs = await loadDocs(vault);
    const paths = docs.map((d: { path: string }) => d.path);
    expect(paths).not.toContain('pages/old-page.md');
    expect(paths.some((p: string) => /money|\.paroh/i.test(p))).toBe(false);
    const hits = search(docs, { query: 'exam' }).hits.map((h: { path: string }) => h.path);
    expect(hits).toEqual(['2026-12/2026-12-21.md']);
  });

  it('leaves out HTML comments, even ones nested to survive one pass', async () => {
    await writeFile(join(vault, 'pages', 'c.md'), serializePage(page({ id: 'c', title: 'C', body: 'a <!<!-- x -->-- hidden --> b <!-- note -->c' })));
    const doc = (await loadDocs(vault)).find((d: { path: string }) => d.path === 'pages/c.md');
    expect(doc.body).toBe('a  b c');
  });

  it('refuses paths outside the vault or into private files', async () => {
    expect(unreadable('../etc/passwd.md')).toBeTruthy();
    expect(unreadable('/home/x.md')).toBeTruthy();
    expect(unreadable('.paroh/secret.md')).toBeTruthy();
    expect(unreadable('Money.md')).toBeTruthy();
    expect(unreadable('notes/a.md')).toBeNull();
    expect((await readDoc(vault, { path: 'Money.md' })).error).toMatch(/private/);
    expect((await readDoc(vault, { path: 'pages/old-page.md' })).error).toBeTruthy();
  });
});

describe('search and read', () => {
  it('ranks documents with every word first, title hits higher, with a snippet', async () => {
    const docs = await loadDocs(vault);
    const r = search(docs, { query: 'coffee balcony' });
    expect(r.hits[0]).toMatchObject({ path: '2026-12/2026-12-19.md', title: 'Slow sundays' });
    expect(r.hits[0].snippet).toContain('balcony');
    expect(queryTerms('"slow sunday" coffee a')).toEqual(['slow sunday', 'coffee']);
    expect(search(docs, { query: 'sugar', kind: 'page' }).hits).toEqual([]);
    expect(search(docs, { query: 'sugar', folder: 'uni' }).hits).toHaveLength(1);
  });

  it('reads a journal day by date and long documents in parts', async () => {
    expect((await readDoc(vault, { date: '2026-12-19' })).text).toContain('Coffee on the balcony');
    const big = 'word '.repeat(5000);
    await writeFile(join(vault, 'pages', 'big.md'), serializePage(page({ id: 'big', title: 'Big', body: big })));
    const first = await readDoc(vault, { path: 'pages/big.md' });
    expect(first.next).toBe(12_000);
    let text = first.text;
    for (let at = first.next; at !== null; ) {
      const part = await readDoc(vault, { path: 'pages/big.md', offset: at });
      text += part.text;
      at = part.next;
    }
    expect(text.length).toBe(first.total);
  });
});

describe('the MCP server', () => {
  const rpc = async (server: { handle: (m: unknown) => Promise<unknown> }, method: string, params?: unknown) =>
    (await server.handle({ jsonrpc: '2.0', id: 1, method, params })) as { result: { content: { text: string }[]; isError?: boolean; tools: { name: string }[]; protocolVersion: string } };

  it('starts, lists only reading tools by default and answers the overview', async () => {
    const server = createServer({ vault, allowWrite: false });
    const init = await rpc(server, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    expect(init.result.protocolVersion).toBe('2025-06-18');
    expect(await server.handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    const names = (await rpc(server, 'tools/list')).result.tools.map((t) => t.name);
    expect(names).toEqual(['paroh_overview', 'paroh_search', 'paroh_read', 'paroh_list', 'paroh_tasks']);
    const o = (await rpc(server, 'tools/call', { name: 'paroh_overview', arguments: {} })).result.content[0].text;
    expect(o).toContain('2 journal entries (2026-12-19 to 2026-12-21), 2 notes, 1 pages, 1 open tasks');
    expect(o).toContain('I study MCA in Mangaluru');
    const write = await rpc(server, 'tools/call', { name: 'paroh_create_note', arguments: { title: 'x', text: 'y' } });
    expect(write.result.isError).toBe(true);
  });

  it('lists tasks without Paroh ids and emoji fields', async () => {
    const server = createServer({ vault, allowWrite: false });
    const t = (await rpc(server, 'tools/call', { name: 'paroh_tasks', arguments: {} })).result.content[0].text;
    expect(t).toBe('- [ ] Call the bank (due 2026-12-26) [high]\n    - [x] Find the account number');
  });

  it('writes only when switched on, in files Paroh itself reads back', async () => {
    const server = createServer({ vault, allowWrite: true });
    expect((await rpc(server, 'tools/list')).result.tools).toHaveLength(8);

    const made = (await rpc(server, 'tools/call', { name: 'paroh_create_note', arguments: { title: 'Exam plan', text: '## Week 1\n\nRead chapter one\nand two.\n\n- [ ] Revise maths\n- Sleep early', folder: 'Uni', tags: ['exam'] } })).result.content[0].text;
    const path = /at (notes\/\S+\.md)/.exec(made)![1];
    const id = path.slice(6, -3);
    const parsed = parseNote(id, await readFile(join(vault, path), 'utf8'));
    expect(parsed).toMatchObject({ title: 'Exam plan', folder: 'Uni', tags: ['exam', 'from-claude'] });
    expect(parsed.blocks.map((b) => [b.type, b.text, !!b.ai])).toEqual([
      ['h', 'Week 1', true],
      ['p', 'Read chapter one\nand two.', true],
      ['todo', 'Revise maths', true],
      ['ul', 'Sleep early', true],
    ]);

    const before = await readFile(join(vault, '2026-12', '2026-12-19.md'), 'utf8');
    await rpc(server, 'tools/call', { name: 'paroh_append_journal', arguments: { date: '2026-12-19', text: 'A summary of the week.' } });
    const after = await readFile(join(vault, '2026-12', '2026-12-19.md'), 'utf8');
    expect(after.startsWith(before.trimEnd())).toBe(true);
    const entry = parseEntry(after, '2026-12-19');
    expect(entry.ok && entry.value.title).toBe('Slow sundays');
    expect(entry.ok && entry.value.body).toContain('### ✦ From Claude\n\nA summary of the week.');

    await rpc(server, 'tools/call', { name: 'paroh_append_journal', arguments: { date: '2026-12-25', text: 'Merry Christmas.' } });
    const fresh = parseEntry(await readFile(join(vault, '2026-12', '2026-12-25.md'), 'utf8'), '2026-12-25');
    expect(fresh.ok && fresh.value.date).toBe('2026-12-25');

    await rpc(server, 'tools/call', { name: 'paroh_add_task', arguments: { text: 'Pay the hostel fee', due: '2026-12-30' } });
    const tasks = parohParseTasks(await readFile(join(vault, 'Tasks.md'), 'utf8'), '2026-12-25');
    expect(tasks.map((t) => t.text)).toEqual(['Call the bank', 'Buy milk', '✦ Pay the hostel fee']);
    expect(tasks[2]).toMatchObject({ done: false, dueDate: '2026-12-30' });
  });

  it('marks AI lines the way Paroh Notes do', () => {
    expect(markAi('# Hi\n\npara\nmore\n\n> q\n> r\n\n1. one\n```\ncode\n```')).toBe('# ✦ Hi\n\n✦ para\nmore\n\n> ✦ q\n> r\n\n1. ✦ one\n```\ncode\n```');
  });

  it('finds the vault from the flag, the variable, Paroh settings, then ~/Paroh', async () => {
    const home = await mkdtemp(join(tmpdir(), 'paroh-home-'));
    expect(await findVault({ argv: ['--vault', '~/v'], env: {}, home })).toBe(join(home, 'v'));
    expect(await findVault({ argv: [], env: { PAROH_VAULT: '/x/y' }, home })).toBe(resolve('/x/y'));
    expect(await findVault({ argv: [], env: {}, home })).toBe(join(home, 'Paroh'));
    await mkdir(join(home, 'snap', 'paroh', 'current', '.config', 'Paroh'), { recursive: true });
    await writeFile(join(home, 'snap', 'paroh', 'current', '.config', 'Paroh', 'settings.json'), JSON.stringify({ vaultPath: '/data/journal' }));
    expect(await findVault({ argv: [], env: {}, home })).toBe(resolve('/data/journal'));
    await rm(home, { recursive: true, force: true });
  });

  it('runs as a program over stdin and stdout', async () => {
    const child = spawn(process.execPath, [join(__dirname, '../../mcp/paroh-mcp.mjs'), '--vault', vault], { stdio: ['pipe', 'pipe', 'pipe'] });
    const lines: string[] = [];
    child.stdout.setEncoding('utf8').on('data', (c: string) => lines.push(...c.split('\n').filter(Boolean)));
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '1' } } })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'paroh_search', arguments: { query: 'balcony' } } })}\n`);
    child.stdin.end();
    await new Promise((done) => child.on('exit', done));
    const answers = lines.map((l) => JSON.parse(l));
    expect(answers.map((a) => a.id)).toEqual([1, 2]);
    expect(answers[0].result.serverInfo.name).toBe('paroh');
    expect(answers[1].result.content[0].text).toContain('Slow sundays');
  });
});
