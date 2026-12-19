import { isMediaPath } from './media';
import type { Block, BlockType } from './types/Note';

/** The block model shared by the Notepad editor, dictation, the AI tools and the notes store. */
export const TEXT_BLOCK_TYPES: readonly BlockType[] = ['p', 'h', 'ol', 'ul', 'todo', 'quote'];
/** Text lines, plus `media`: a photo or video on a line of its own, with a caption. */
export const BLOCK_TYPES: readonly BlockType[] = [...TEXT_BLOCK_TYPES, 'media', 'flow', 'board'];
/** Lines that hold a thing rather than words (a photo, a flow diagram, a board card), with a caption. */
export const OBJECT_TYPES: readonly BlockType[] = ['media', 'flow', 'board'];
export const isObjectType = (type: BlockType): boolean => OBJECT_TYPES.includes(type);
export const LIST_TYPES: readonly BlockType[] = ['ol', 'ul', 'todo'];

let counter = 0;
/** Block ids only need to be unique while a note is open; they are not stored in the Markdown. */
export function blockId(): string {
  counter = (counter + 1) % 1_000_000;
  return `b${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newBlock(type: BlockType = 'p', text = '', extra: Partial<Pick<Block, 'checked' | 'ai' | 'src'>> = {}): Block {
  const block: Block = { id: blockId(), type, text };
  if (type === 'todo') block.checked = extra.checked ?? false;
  if (extra.ai) block.ai = true;
  if (isObjectType(type) && extra.src !== undefined) block.src = extra.src;
  return block;
}

/** A photo or video line, with the file it shows. */
export function isMediaBlock(b: Block): b is Block & { type: 'media'; src: string } {
  return b.type === 'media' && typeof b.src === 'string' && isMediaPath(b.src);
}

/**
 * A whole-note change from the AI works on the words only, so the note's photos and videos are kept:
 * any that the new blocks no longer hold go back at the end.
 */
export function keepMedia(before: readonly Block[], after: readonly Block[]): Block[] {
  // Flow diagrams and board cards are kept the same way: the model only rewrites words.
  const key = (b: Block) => `${b.type}\u0000${b.src ?? ''}`;
  const have = new Set(after.filter((b) => isObjectType(b.type)).map(key));
  return [...after, ...before.filter((b) => isObjectType(b.type) && (b.type !== 'media' || isMediaBlock(b)) && !have.has(key(b))).map((b) => ({ ...b }))];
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
      if (b.type === 'board') return `Board: ${b.text}`;
      // A photo or video counts for its caption only.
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
    // The model writes words: it can never make a photo line.
    const type = TEXT_BLOCK_TYPES.includes(raw.type as BlockType) ? (raw.type as BlockType) : 'p';
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) continue;
    out.push(newBlock(type, text, { ai, checked: raw.checked === true }));
  }
  return out;
}

/** True when two block lists say the same thing (ids aside). */
export function sameBlocks(a: readonly Block[], b: readonly Block[]): boolean {
  return a.length === b.length && a.every((x, i) => x.type === b[i].type && x.text === b[i].text && !!x.checked === !!b[i].checked && !!x.ai === !!b[i].ai && x.src === b[i].src);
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

/**
 * A folder path as Paroh keeps it: segments joined by `/`, each trimmed, without characters a file
 * system would refuse, at most five deep. Empty means the top level.
 */
export function cleanFolder(path: unknown): string {
  if (typeof path !== 'string') return '';
  return path
    .split(/[/\\]/)
    // eslint-disable-next-line no-control-regex -- control characters are exactly what has to go
    .map((seg) => seg.replace(/[<>:"|?*\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim())
    .filter(Boolean)
    .slice(0, 5)
    .join('/');
}

/** The folder a folder sits in: `Uni` for `Uni/Semester 3`, empty for a top-level one. */
export function parentFolder(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

/** True when `path` is `folder` itself or somewhere inside it. */
export function inFolder(path: string | undefined, folder: string): boolean {
  const p = path ?? '';
  return p === folder || p.startsWith(`${folder}/`);
}
