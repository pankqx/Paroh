import { cloneBlocks, isListType, isObjectType, newBlock } from '../../shared/noteBlocks';
import { markdownToBlocks } from '../../shared/noteMarkdown';
import type { Block, BlockType } from '../../shared/types/Note';

/**
 * The editing rules of the Notepad's typewriter editor, kept free of the DOM so they can be tested.
 * Every function returns new blocks and where the caret should go next.
 */
export interface Caret {
  id: string;
  offset: number;
}

export interface Edit {
  blocks: Block[];
  caret: Caret;
}

/** Typing `1. `, `- `, `[] `, `# ` or `> ` at the start of a plain line turns it into that kind of line. */
export function detectShortcut(text: string): { type: BlockType; rest: string } | null {
  const m = /^(1[.)]|[-*]|\[\s?\]|#{1,3}|>)\s/.exec(text);
  if (!m) return null;
  const k = m[1];
  const type: BlockType = k.startsWith('1') ? 'ol' : k === '-' || k === '*' ? 'ul' : k.startsWith('[') ? 'todo' : k.startsWith('#') ? 'h' : 'quote';
  return { type, rest: text.slice(m[0].length) };
}

function at(blocks: Block[], id: string): number {
  const i = blocks.findIndex((b) => b.id === id);
  if (i === -1) throw new Error('That line is gone');
  return i;
}

/** Enter: splits the line at the caret; lists continue, and Enter on an empty list item ends the list. */
export function splitBlock(blocks: readonly Block[], caret: Caret): Edit {
  const next = cloneBlocks(blocks);
  const i = at(next, caret.id);
  const b = next[i];
  if (isListType(b.type) && !b.text.trim()) {
    next[i] = { id: b.id, type: 'p', text: '' };
    return { blocks: next, caret: { id: b.id, offset: 0 } };
  }
  const before = b.text.slice(0, caret.offset);
  const after = b.text.slice(caret.offset);
  // A heading is one line: what follows it is ordinary text again.
  const type: BlockType = isListType(b.type) ? b.type : b.type === 'quote' && after ? 'quote' : 'p';
  next[i] = { ...b, text: before };
  const nb = newBlock(type, after);
  next.splice(i + 1, 0, nb);
  return { blocks: next, caret: { id: nb.id, offset: 0 } };
}

/**
 * Backspace at the start of a line: first it loses its list or heading style, then it joins the line above.
 * A photo is never merged into text: Backspace in an empty caption removes the photo (Ctrl+Z brings it
 * back), and Backspace on the line after a photo moves the caret into the caption.
 */
export function backspaceAtStart(blocks: readonly Block[], id: string): Edit | null {
  const next = cloneBlocks(blocks);
  const i = at(next, id);
  const b = next[i];
  if (isObjectType(b.type)) {
    if (b.text) return null;
    return removeBlock(next, i);
  }
  if (i > 0 && isObjectType(next[i - 1].type)) {
    const prev = next[i - 1];
    if (b.type === 'p' && !b.text) next.splice(i, 1);
    return { blocks: next, caret: { id: prev.id, offset: prev.text.length } };
  }
  if (b.type !== 'p') {
    next[i] = { id: b.id, type: 'p', text: b.text };
    return { blocks: next, caret: { id: b.id, offset: 0 } };
  }
  if (i === 0) return null;
  const prev = next[i - 1];
  const offset = prev.text.length;
  next[i - 1] = { ...prev, text: prev.text + b.text };
  if (b.text) delete next[i - 1].ai;
  next.splice(i, 1);
  return { blocks: next, caret: { id: prev.id, offset } };
}

/** Delete at the end of a line pulls the next line up into it (never a photo, or into one). */
export function deleteAtEnd(blocks: readonly Block[], id: string): Edit | null {
  const next = cloneBlocks(blocks);
  const i = at(next, id);
  if (i >= next.length - 1) return null;
  const b = next[i];
  if (isObjectType(b.type) || isObjectType(next[i + 1].type)) return null;
  const offset = b.text.length;
  next[i] = { ...b, text: b.text + next[i + 1].text };
  next.splice(i + 1, 1);
  return { blocks: next, caret: { id: b.id, offset } };
}

/** The format buttons: pressing the current style again turns the line back into plain text. */
export function setBlockType(blocks: readonly Block[], id: string, type: BlockType): Block[] {
  const next = cloneBlocks(blocks);
  const i = at(next, id);
  const b = next[i];
  // A photo stays a photo; the format buttons only style text.
  if (isObjectType(b.type) || isObjectType(type)) return next;
  const to: BlockType = b.type === type && type !== 'p' ? 'p' : type;
  const changed: Block = { id: b.id, type: to, text: to === 'h' ? b.text.replace(/\s*\n\s*/g, ' ') : b.text };
  if (to === 'todo') changed.checked = b.checked ?? false;
  if (b.ai) changed.ai = true;
  next[i] = changed;
  return next;
}

export function toggleChecked(blocks: readonly Block[], id: string): Block[] {
  return blocks.map((b) => (b.id === id && b.type === 'todo' ? { ...b, checked: !b.checked } : { ...b }));
}

/** New text typed into a line. AI text you edit becomes your own, so it loses its ✦. */
export function typeInto(blocks: readonly Block[], id: string, text: string): { blocks: Block[]; shortcut: boolean } {
  const next = cloneBlocks(blocks);
  const i = at(next, id);
  const b = next[i];
  const typed: Block = { ...b, text };
  delete typed.ai;
  if (b.type === 'p') {
    const s = detectShortcut(text);
    if (s) {
      const changed: Block = { id: b.id, type: s.type, text: s.rest };
      if (s.type === 'todo') changed.checked = false;
      next[i] = changed;
      return { blocks: next, shortcut: true };
    }
  }
  next[i] = typed;
  return { blocks: next, shortcut: false };
}

/**
 * Pasting several lines: they become proper lines (Markdown lists stay lists), placed at the caret.
 * One line of plain text is left to the browser.
 */
export function pasteLines(blocks: readonly Block[], caret: Caret, pasted: string): Edit | null {
  if (!pasted.includes('\n')) return null;
  const incoming = markdownToBlocks(pasted);
  if (!incoming.length) return null;
  const next = cloneBlocks(blocks);
  const i = at(next, caret.id);
  const b = next[i];
  // Lines pasted into a caption go below the photo; the caption is left as it is.
  if (isObjectType(b.type)) {
    next.splice(i + 1, 0, ...incoming);
    const last = incoming[incoming.length - 1];
    return { blocks: next, caret: { id: last.id, offset: last.text.length } };
  }
  const before = b.text.slice(0, caret.offset);
  const after = b.text.slice(caret.offset);
  const pieces: Block[] = [];
  if (before) pieces.push({ ...b, text: before });
  pieces.push(...incoming);
  const tail = after ? newBlock(b.type === 'h' ? 'p' : b.type, after) : null;
  if (tail) pieces.push(tail);
  next.splice(i, 1, ...pieces);
  const last = tail ?? incoming[incoming.length - 1];
  return { blocks: next, caret: { id: last.id, offset: tail ? 0 : last.text.length } };
}

/** Takes out one line; the caret goes to the end of the line before it, or the start of the one after. */
function removeBlock(next: Block[], i: number): Edit {
  next.splice(i, 1);
  if (!next.length) next.push(newBlock('p'));
  const to = next[Math.max(0, i - 1)];
  return { blocks: next, caret: { id: to.id, offset: i > 0 ? to.text.length : 0 } };
}

/** Removes a photo or video line (its file stays in the vault until the note is deleted). */
export function removeMedia(blocks: readonly Block[], id: string): Edit | null {
  const next = cloneBlocks(blocks);
  const i = next.findIndex((b) => b.id === id && isObjectType(b.type));
  return i === -1 ? null : removeBlock(next, i);
}

/**
 * Puts photos or videos after the line with the caret (replacing it if it is an empty plain line), with a
 * plain line after them to keep writing on.
 */
export function insertMediaBlocks(blocks: readonly Block[], caret: Caret | null, srcs: readonly string[]): Edit | null {
  return insertObjectBlocks(blocks, caret, srcs.map((src) => newBlock('media', '', { src })));
}

/** Puts things (photos, a flow diagram, a board card) after the line with the caret, the same way. */
export function insertObjectBlocks(blocks: readonly Block[], caret: Caret | null, objects: readonly Block[]): Edit | null {
  if (!objects.length) return null;
  const next = cloneBlocks(blocks);
  let i = caret ? next.findIndex((b) => b.id === caret.id) : -1;
  if (i === -1) i = next.length - 1;
  const media = [...objects];
  const here = next[i];
  const replaceEmpty = here && here.type === 'p' && !here.text.trim();
  const after = next[i + 1];
  const line = after && after.type === 'p' && !after.text.trim() ? null : newBlock('p');
  next.splice(replaceEmpty ? i : i + 1, replaceEmpty ? 1 : 0, ...media, ...(line ? [line] : []));
  const to = line ?? after!;
  return { blocks: next, caret: { id: to.id, offset: 0 } };
}

/** Puts blocks at the end of a note, replacing a trailing empty line. */
export function appendBlocks(blocks: readonly Block[], extra: readonly Block[]): Block[] {
  const next = cloneBlocks(blocks);
  if (next.length && !next[next.length - 1].text.trim() && next[next.length - 1].type === 'p') next.pop();
  return [...next, ...cloneBlocks(extra)];
}

/** Puts blocks at the top, under nothing. */
export function prependBlocks(blocks: readonly Block[], extra: readonly Block[]): Block[] {
  const rest = blocks.length === 1 && !blocks[0].text.trim() ? [] : cloneBlocks(blocks);
  return [...cloneBlocks(extra), ...rest];
}
