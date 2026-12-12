import { plainText, sanitizeBlocks } from '../../shared/noteBlocks';
import type { NoteTone, NoteToolId, NoteToolInput, NoteToolResult } from '../../shared/noteTools';
import { err, ok, type Result } from '../../shared/types/Result';
import type { OllamaClient } from './OllamaClient';

/** Prompts and reply shapes for the Notepad's AI tools (feature-specifications.md, Notepad). */
const SYSTEM = `You are the quiet editor inside Paroh, a private notebook. Notes are often dictated speech, so expect missing punctuation and filler words. Never invent facts, names, dates or numbers. Keep the writer's own words and voice. Reply with JSON only, in the shape asked for.`;

const BLOCK_SPEC = `Blocks are objects {"type": "p" (paragraph) | "h" (heading) | "ol" (numbered item) | "ul" (bullet) | "todo" (checkbox item, with "checked": boolean) | "quote", "text": string}.`;

const TONES: Record<NoteTone, string> = {
  calm: 'calm, gentle and unhurried, the way you would write to yourself on a good day',
  professional: 'clear, polished and professional, ready to share at work',
  casual: 'relaxed, friendly and conversational',
  concise: 'as short as possible while keeping every important point',
  detailed: 'fuller and more explanatory, expanding only on points that are already there, with no new facts',
};

const blocksSchema = {
  type: 'object',
  properties: {
    blocks: {
      type: 'array',
      items: { type: 'object', properties: { type: { type: 'string', enum: ['p', 'h', 'ol', 'ul', 'todo', 'quote'] }, text: { type: 'string' }, checked: { type: 'boolean' } }, required: ['type', 'text'] },
    },
  },
  required: ['blocks'],
};
const summarySchema = { type: 'object', properties: { summary: { type: 'string' }, points: { type: 'array', items: { type: 'string' } } }, required: ['summary', 'points'] };
const itemsSchema = { type: 'object', properties: { items: { type: 'array', items: { type: 'string' } } }, required: ['items'] };
const titleSchema = { type: 'object', properties: { titles: { type: 'array', items: { type: 'string' } }, tags: { type: 'array', items: { type: 'string' } } }, required: ['titles', 'tags'] };

/** A long note is cut for the small local model; the tools say so rather than silently reading half. */
export const MAX_NOTE_CHARS = 12_000;

function asJsonBlocks(input: NoteToolInput): string {
  return JSON.stringify(input.blocks.map((b) => ({ type: b.type, text: b.text, ...(b.type === 'todo' ? { checked: !!b.checked } : {}) })));
}

function asText(input: NoteToolInput): string {
  const blocks = input.blocks.map((b, i) => ({ id: String(i), ...b }));
  return plainText(blocks).slice(0, MAX_NOTE_CHARS);
}

export interface ToolPrompt {
  prompt: string;
  schema: object;
  temperature: number;
}

export function buildPrompt(tool: NoteToolId, input: NoteToolInput, tone: NoteTone = 'calm'): ToolPrompt {
  const title = input.title.trim() || '(no title)';
  switch (tool) {
    case 'cleanup':
      return {
        temperature: 0.2,
        schema: blocksSchema,
        prompt: `Clean up this dictated note. Fix grammar, punctuation, capital letters and sentence breaks. Remove filler words (um, uh, like, you know, so yeah) and accidental repeats. Keep the meaning, the vocabulary, the tone and the block structure: lists stay lists, headings stay headings. Do not summarise and do not add anything.\n${BLOCK_SPEC}\nReturn {"blocks": [...]}.\nNote blocks: ${asJsonBlocks(input)}`,
      };
    case 'tone':
      return {
        temperature: 0.6,
        schema: blocksSchema,
        prompt: `Rewrite this note so it reads ${TONES[tone]}. Keep every fact. You may change the structure if it helps.\n${BLOCK_SPEC}\nReturn {"blocks": [...]}.\nNote blocks: ${asJsonBlocks(input)}`,
      };
    case 'summary':
      return {
        temperature: 0.3,
        schema: summarySchema,
        prompt: `Summarise this note. Return {"summary": "two or three plain sentences", "points": ["three to six short key points"]}.\nTitle: ${title}\nNote:\n${asText(input)}`,
      };
    case 'checklist':
      return {
        temperature: 0.3,
        schema: itemsSchema,
        prompt: `Turn this note into a clear checklist. One item per thing to do, short, starting with a verb where it fits, no duplicates, nothing that is not in the note. Return {"items": ["..."]}.\nNote:\n${asText(input)}`,
      };
    case 'actions':
      return {
        temperature: 0.2,
        schema: itemsSchema,
        prompt: `List only the concrete action items in this note: tasks, promises, things someone has to do. Add when, in a few words, only if the note says it (for example "Book the lab, Friday"). If there are none, return an empty list. Return {"items": ["..."]}.\nNote:\n${asText(input)}`,
      };
    case 'title':
      return {
        temperature: 0.7,
        schema: titleSchema,
        prompt: `Suggest three specific titles for this note (at most seven words each, no quotes, no emoji) and up to four short topic tags (lowercase, one or two words, no #). Return {"titles": ["..", "..", ".."], "tags": ["..."]}.\nNote:\n${asText(input).slice(0, 6000)}`,
      };
  }
}

const strings = (v: unknown, max: number): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => (typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as { text?: unknown }).text === 'string' ? (x as { text: string }).text : ''))
        .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim())
        .filter(Boolean)
        .slice(0, max)
    : [];

/** Turns a model reply into a result, or a plain explanation of what was wrong with it. */
export function readReply(tool: NoteToolId, reply: unknown, model: string): Result<NoteToolResult> {
  const r = (reply ?? {}) as Record<string, unknown>;
  switch (tool) {
    case 'cleanup':
    case 'tone': {
      const blocks = sanitizeBlocks(r.blocks);
      return blocks.length ? ok({ kind: 'blocks', blocks, model }) : err('The model sent back an empty note. Try again.');
    }
    case 'summary': {
      const text = typeof r.summary === 'string' ? r.summary.trim() : '';
      return text ? ok({ kind: 'summary', text, points: strings(r.points, 8), model }) : err('The model did not write a summary. Try again.');
    }
    case 'checklist':
    case 'actions':
      return ok({ kind: 'items', items: [...new Set(strings(r.items, 40))], model });
    case 'title': {
      const titles = strings(r.titles, 4).map((t) => t.replace(/^["“']|["”']$/g, '').slice(0, 120));
      const tags = [...new Set(strings(r.tags, 6).map((t) => t.toLowerCase().replace(/^#+/, '').slice(0, 40)))];
      return titles.length || tags.length ? ok({ kind: 'title', titles, tags, model }) : err('The model had no ideas this time. Try again.');
    }
  }
}

export interface RunToolOptions {
  client: OllamaClient;
  model: string;
  tool: NoteToolId;
  input: NoteToolInput;
  tone?: NoteTone;
  signal?: AbortSignal;
}

export async function runNoteTool(o: RunToolOptions): Promise<Result<NoteToolResult>> {
  if (!o.input.blocks.some((b) => b.text.trim())) return err('Write or dictate something first.');
  const p = buildPrompt(o.tool, o.input, o.tone);
  const reply = await o.client.chatJson<unknown>({ model: o.model, system: SYSTEM, prompt: p.prompt, schema: p.schema, temperature: p.temperature, signal: o.signal });
  if (!reply.ok) return reply;
  return readReply(o.tool, reply.value, o.model);
}
