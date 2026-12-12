import type { Block, BlockType } from './types/Note';

/** The block model shared by the Notepad editor, dictation, the AI tools and the notes store. */
export const BLOCK_TYPES: readonly BlockType[] = ['p', 'h', 'ol', 'ul', 'todo', 'quote'];
export const LIST_TYPES: readonly BlockType[] = ['ol', 'ul', 'todo'];

let counter = 0;
/** Block ids only need to be unique while a note is open; they are not stored in the Markdown. */
export function blockId(): string {
  counter = (counter + 1) % 1_000_000;
  return `b${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newBlock(type: BlockType = 'p', text = '', extra: Partial<Pick<Block, 'checked' | 'ai'>> = {}): Block {
  const block: Block = { id: blockId(), type, text };
  if (type === 'todo') block.checked = extra.checked ?? false;
  if (extra.ai) block.ai = true;
  return block;
}

export function cloneBlocks(blocks: readonly Block[]): Block[] {
  return blocks.map((b) => ({ ...b }));
}

export function isListType(type: BlockType): boolean {
  return LIST_TYPES.includes(type);
}

/** An ordered item's number is its place in the run of `ol` blocks it belongs to. */
export function olNumber(blocks: readonly Block[], index: number): number {
  let n = 0;
  for (let j = index; j >= 0 && blocks[j]?.type === 'ol'; j--) n++;
  return n;
}

/** What sits in the margin before a block: `01.` for numbers, `—` for bullets, `“` for quotes. */
export function marker(blocks: readonly Block[], index: number): string {
  const b = blocks[index];
  if (b.type === 'ol') return `${String(olNumber(blocks, index)).padStart(2, '0')}.`;
  if (b.type === 'ul') return '—';
  if (b.type === 'quote') return '“';
  return '';
}

/** The note as plain lines, the way you'd paste it into a message. */
export function plainText(blocks: readonly Block[]): string {
  return blocks
    .map((b, i) => {
      if (b.type === 'ol') return `${olNumber(blocks, i)}. ${b.text}`;
      if (b.type === 'ul') return `• ${b.text}`;
      if (b.type === 'todo') return `${b.checked ? '[x]' : '[ ]'} ${b.text}`;
      if (b.type === 'quote') return `“${b.text}”`;
      return b.text;
    })
    .filter((line) => line.trim())
    .join('\n');
}

export function wordCount(blocks: readonly Block[]): number {
  return blocks.reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0);
}

/** The first words of a note, for its list entry when it has no title yet. */
export function firstWords(blocks: readonly Block[], max = 7): string {
  const text = blocks.find((b) => b.text.trim())?.text.trim() ?? '';
  const words = text.split(/\s+/);
  return words.length > max ? `${words.slice(0, max).join(' ')}…` : text;
}

export function titleOf(title: string, blocks: readonly Block[]): string {
  return title.trim() || firstWords(blocks) || 'Untitled note';
}

/**
 * Coerces whatever came back from the model into valid blocks, so a sloppy reply can never put a
 * broken block into a note. Strings become paragraphs; unknown types become paragraphs.
 */
export function sanitizeBlocks(list: unknown, ai = true): Block[] {
  if (!Array.isArray(list)) return [];
  const out: Block[] = [];
  for (const x of list) {
    if (typeof x === 'string') {
      if (x.trim()) out.push(newBlock('p', x.trim(), { ai }));
      continue;
    }
    if (!x || typeof x !== 'object') continue;
    const raw = x as { type?: unknown; text?: unknown; checked?: unknown };
    const type = BLOCK_TYPES.includes(raw.type as BlockType) ? (raw.type as BlockType) : 'p';
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) continue;
    out.push(newBlock(type, text, { ai, checked: raw.checked === true }));
  }
  return out;
}

/** True when two block lists say the same thing (ids aside). */
export function sameBlocks(a: readonly Block[], b: readonly Block[]): boolean {
  return a.length === b.length && a.every((x, i) => x.type === b[i].type && x.text === b[i].text && !!x.checked === !!b[i].checked && !!x.ai === !!b[i].ai);
}

/** Tags are lowercase words without `#`, each once, at most twenty. */
export function cleanTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const clean = t.toLowerCase().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out.slice(0, 20);
}
