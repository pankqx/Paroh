#!/usr/bin/env node
/**
 * Paroh's connector for Claude: a small MCP server (Model Context Protocol) that lets Claude Desktop or
 * Claude Code search and read the pages in a Paroh vault, so Claude reads only what a question needs.
 *
 *   node mcp/paroh-mcp.mjs                     read only, vault found automatically (~/Paroh)
 *   node mcp/paroh-mcp.mjs --vault ~/Paroh     a vault somewhere else (or set PAROH_VAULT)
 *   node mcp/paroh-mcp.mjs --allow-write       also lets Claude add notes, journal text and tasks
 *   node mcp/paroh-mcp.mjs --check             prints what Claude would see first, then stops
 *
 * It speaks MCP over stdin and stdout: one JSON-RPC message per line. It has no dependencies, never
 * uses the network and never deletes or rewrites anything you wrote. Setup steps: mcp/README.md.
 */
import { createInterface } from 'node:readline';
import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { VERSION, addTask, appendJournal, createNote, findVault, listDocs, loadDocs, overview, parseTasks, readDoc, search, summary, writeAllowed } from './vault.mjs';

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const KINDS = ['journal', 'note', 'page', 'tasks', 'habits'];
const DATE = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };

const readTools = [
  {
    name: 'paroh_overview',
    title: 'Paroh overview',
    description:
      "Start here. A short summary of the person's Paroh vault (their journal and second brain): how many journal entries, notes and pages, the latest entries, folders, tags, open tasks, and their 'About me' page if they wrote one. Cheap: use it before searching.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'paroh_search',
    title: 'Search Paroh',
    description:
      'Search journal entries, notes, pages, tasks and habits by words (put a phrase in double quotes). Returns the best matches with a short snippet and a path; read a match in full with paroh_read only when the snippet is not enough.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for.' },
        kind: { type: 'string', enum: KINDS, description: 'Only this kind of document.' },
        folder: { type: 'string', description: 'Only this Notes folder and the folders inside it.' },
        tag: { type: 'string', description: 'Only documents with this tag.' },
        from: { ...DATE, description: 'Only documents dated on or after this day.' },
        to: { ...DATE, description: 'Only documents dated on or before this day.' },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'How many matches (default 8).' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'paroh_read',
    title: 'Read a Paroh page',
    description:
      'Read one document in full: a path from paroh_search or paroh_list, or a journal day by date. Long documents come in parts; pass the offset the previous part gave to read on.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'A path from the search or list results, like notes/2026-12-20-093000-k3fz.md.' },
        date: { ...DATE, description: 'A journal day instead of a path.' },
        offset: { type: 'integer', minimum: 0, description: 'Where to start, for the next part of a long document.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'paroh_list',
    title: 'List Paroh pages',
    description: 'List journal entries, notes or pages, newest first, with titles, dates, folders and a one-line preview (no full text). Good for "what did I write last week" or "what is in my Uni folder".',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['journal', 'note', 'page'], description: 'Which kind to list (default: all three).' },
        folder: { type: 'string', description: 'Only this Notes folder and the folders inside it.' },
        tag: { type: 'string' },
        from: DATE,
        to: DATE,
        limit: { type: 'integer', minimum: 1, maximum: 100, description: 'How many (default 30).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'paroh_tasks',
    title: 'Paroh tasks',
    description: "The person's tasks from Tasks.md, with due dates and priority. Open tasks by default.",
    inputSchema: {
      type: 'object',
      properties: { status: { type: 'string', enum: ['open', 'done', 'all'], description: 'Which tasks (default open).' } },
      additionalProperties: false,
    },
  },
];

const writeTools = [
  {
    name: 'paroh_create_note',
    title: 'Add a note to Paroh',
    description:
      'Create a new note in Paroh. Only when the person asks for it. The note is tagged from-claude and every line is marked as AI-written, so the person can see what Claude wrote. It never changes existing notes.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        text: { type: 'string', description: 'The note in Markdown: paragraphs, ## headings, - lists, - [ ] checkboxes, > quotes.' },
        folder: { type: 'string', description: 'A Notes folder, like Uni/Semester 3. Empty for the top level.' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'paroh_append_journal',
    title: 'Add to a Paroh journal entry',
    description:
      "Add text at the end of a day's journal entry under a '✦ From Claude' heading (today if no date). Only when the person asks for it. What they already wrote is kept as it is.",
    inputSchema: {
      type: 'object',
      properties: { date: DATE, text: { type: 'string' } },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'paroh_add_task',
    title: 'Add a Paroh task',
    description: 'Add one open task to Tasks.md, marked ✦ so the person sees Claude added it. Only when the person asks for it.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string' }, due: DATE },
      required: ['text'],
      additionalProperties: false,
    },
  },
];

for (const t of readTools) t.annotations = { readOnlyHint: true, openWorldHint: false };
for (const t of writeTools) t.annotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

/** The server itself, kept apart from stdin and stdout so tests can call `handle` directly. */
export function createServer({ vault, allowWrite }) {
  const tools = allowWrite ? [...readTools, ...writeTools] : readTools;
  const instructions = [
    `This connector reads the person's Paroh vault at ${vault}: their daily journal, notes, pages, tasks and habits.`,
    'Call paroh_overview first, then paroh_search, and paroh_read only the documents you need, to keep answers short and cheap.',
    'Money files, audio, photos and Paroh\'s own .paroh folder are never shared.',
    allowWrite ? 'Writing is on: add notes, journal text or tasks only when the person asks.' : 'The connector is read-only.',
  ].join(' ');

  async function call(name, args = {}) {
    if (!tools.some((t) => t.name === name)) return fail(`Unknown tool ${name}.`);
    const docs = readTools.some((t) => t.name === name) ? await loadDocs(vault) : null;
    switch (name) {
      case 'paroh_overview':
        return ok(formatOverview(vault, overview(docs), allowWrite));
      case 'paroh_search': {
        const r = search(docs, args);
        if (!r.terms.length) return fail('Give some words to search for.');
        if (!r.hits.length) return ok(`Nothing in the vault matches ${JSON.stringify(args.query)}.`);
        const lines = r.hits.map((h, i) => `${i + 1}. ${line(h)}\n   ${h.snippet}`);
        return ok(`${r.total} match${r.total === 1 ? '' : 'es'} for ${JSON.stringify(args.query)}${r.total > r.hits.length ? ` (best ${r.hits.length})` : ''}:\n${lines.join('\n')}`);
      }
      case 'paroh_read': {
        const r = await readDoc(vault, args);
        if (r.error) return fail(r.error);
        const head = line(summary(r.doc));
        const more = r.next === null ? '' : `\n\n[Part ${args.offset ?? 0}–${r.next} of ${r.total} characters. Read on with offset ${r.next}.]`;
        return ok(`${head}\n\n${r.text}${more}`);
      }
      case 'paroh_list': {
        const kinds = args.kind ? [args.kind] : ['journal', 'note', 'page'];
        const r = listDocs(docs.filter((d) => kinds.includes(d.kind)), args);
        if (!r.total) return ok('Nothing to list.');
        return ok(`${r.total} found${r.total > r.items.length ? `, newest ${r.items.length}` : ''}:\n${r.items.map((d) => `- ${line(d)}${d.preview ? `\n  ${d.preview}` : ''}`).join('\n')}`);
      }
      case 'paroh_tasks': {
        const file = docs.find((d) => d.kind === 'tasks');
        const status = args.status ?? 'open';
        // A subtask shows under its task whenever the task itself is shown.
        let parentShown = false;
        const tasks = (file ? parseTasks(file.body) : []).filter((t) => {
          if (t.sub) return parentShown;
          parentShown = status === 'all' || (status === 'done' ? t.done : !t.done);
          return parentShown;
        });
        if (!tasks.length) return ok(status === 'open' ? 'No open tasks.' : 'No tasks.');
        return ok(tasks.map((t) => `${t.sub ? '    ' : ''}- [${t.done ? 'x' : ' '}] ${t.text}${t.due ? ` (due ${t.due})` : ''}${t.priority ? ` [${t.priority}]` : ''}`).join('\n'));
      }
      case 'paroh_create_note': {
        const r = await createNote(vault, args);
        return r.error ? fail(r.error) : ok(`Created the note "${r.title}" at ${r.path}${r.folder ? ` in ${r.folder}` : ''}, tagged ${r.tags.join(', ')}. Paroh shows it in Notes.`);
      }
      case 'paroh_append_journal': {
        const r = await appendJournal(vault, args);
        return r.error ? fail(r.error) : ok(`${r.created ? 'Started' : 'Added to'} the journal entry ${r.path} under "✦ From Claude".`);
      }
      case 'paroh_add_task': {
        const r = await addTask(vault, args);
        return r.error ? fail(r.error) : ok(`Added to Tasks.md: ${r.line}`);
      }
    }
    return fail(`Unknown tool ${name}.`);
  }

  /** Answers one JSON-RPC message; returns the reply, or null for a notification. */
  async function handle(msg) {
    const { id, method, params } = msg ?? {};
    const isRequest = id !== undefined && id !== null;
    const reply = (result) => ({ jsonrpc: '2.0', id, result });
    const error = (code, message) => ({ jsonrpc: '2.0', id: isRequest ? id : null, error: { code, message } });
    if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return isRequest ? error(-32600, 'Invalid request') : null;
    try {
      switch (method) {
        case 'initialize': {
          const asked = params?.protocolVersion;
          return reply({
            protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'paroh', title: 'Paroh', version: VERSION },
            instructions,
          });
        }
        case 'ping':
          return reply({});
        case 'tools/list':
          return reply({ tools });
        case 'tools/call':
          return reply(await call(params?.name, params?.arguments ?? {}));
        default:
          // Notifications (like notifications/initialized) need no answer.
          return isRequest ? error(-32601, `Method not found: ${method}`) : null;
      }
    } catch (e) {
      // A tool that throws reports it as a tool error, so Claude can tell the person.
      if (method === 'tools/call') return reply(fail(`Paroh could not do that: ${e.message}`));
      return error(-32603, e.message);
    }
  }

  return { handle, tools };
}

const ok = (text) => ({ content: [{ type: 'text', text }] });
const fail = (text) => ({ content: [{ type: 'text', text }], isError: true });

/** One compact line per document: kind · date · title · folder · tags · path. */
function line(d) {
  const bits = [d.kind, d.date, JSON.stringify(d.title)];
  if (d.folder) bits.push(`folder ${d.folder}`);
  if (d.tags?.length) bits.push(d.tags.map((t) => `#${t}`).join(' '));
  if (d.mood) bits.push(`mood ${d.mood}`);
  if (d.archived) bits.push('archived');
  bits.push(`${d.words} words`, d.path);
  return bits.join(' · ');
}

function formatOverview(vault, o, allowWrite) {
  const out = [`Paroh vault: ${vault} (${allowWrite ? 'Claude may add notes, journal text and tasks' : 'read-only'})`];
  out.push(`${o.counts.journal} journal entries${o.journalRange ? ` (${o.journalRange.first} to ${o.journalRange.last})` : ''}, ${o.counts.notes} notes, ${o.counts.pages} pages, ${o.openTasks} open tasks.`);
  if (o.latest.length) out.push(`Latest journal entries:\n${o.latest.map((d) => `- ${line(d)}`).join('\n')}`);
  if (o.folders.length) out.push(`Folders: ${o.folders.map(([f, n]) => `${f} (${n})`).join(', ')}`);
  if (o.tags.length) out.push(`Tags: ${o.tags.map(([t, n]) => `#${t} (${n})`).join(', ')}`);
  out.push(o.about ? `About me (${o.about.path}):\n${o.about.text}` : 'No "About me" note or page yet. If the person writes one, Claude reads it here first.');
  return out.join('\n\n');
}

/** Reads one JSON message per line from stdin and writes each answer as one line on stdout. */
async function main() {
  const vault = await findVault();
  const allowWrite = writeAllowed();
  try {
    if (!(await stat(vault)).isDirectory()) throw new Error('not a folder');
  } catch {
    process.stderr.write(`Paroh connector: no vault folder at ${vault}. Open Paroh once, or pass --vault <folder>.\n`);
  }
  if (process.argv.includes('--check')) {
    // A quick test from the terminal: the same overview Claude gets first.
    process.stdout.write(`${formatOverview(vault, overview(await loadDocs(vault)), allowWrite)}\n`);
    return;
  }
  process.stderr.write(`Paroh connector ${VERSION}: vault ${vault}, ${allowWrite ? 'writing ON' : 'read-only'}\n`);
  const server = createServer({ vault, allowWrite });
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  // Answers go out in the order the questions came in.
  let queue = Promise.resolve();
  rl.on('line', (text) => {
    if (!text.trim()) return;
    queue = queue.then(async () => {
      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
        return;
      }
      const answer = await server.handle(msg);
      if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
    });
  });
  rl.on('close', () => void queue.then(() => process.exit(0)));
}

// Run only when started as a program, not when a test imports this file.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main();
