import { cloneBlocks, newBlock, isListType, isObjectType } from '../../shared/noteBlocks';
import type { Block, BlockType } from '../../shared/types/Note';

/**
 * Structured dictation: speech goes into the note's last line, and the symbol dock (or a spoken
 * command) decides where the next words go. Speech arrives in finished phrases from the on-device
 * Whisper model, which adds its own punctuation; a symbol you tap replaces the model's guess.
 */
export type DockAction = { kind: 'punct'; value: '.' | ',' | '?' | '!' | ';' | ':' } | { kind: 'act'; value: 'line' | 'para' | 'next' | 'ol' | 'ul' | 'todo' | 'h' | 'quote' } | { kind: 'undo' };

const COMMANDS: [string, DockAction][] = [
  ['question mark', { kind: 'punct', value: '?' }],
  ['exclamation mark', { kind: 'punct', value: '!' }],
  ['exclamation point', { kind: 'punct', value: '!' }],
  ['full stop', { kind: 'punct', value: '.' }],
  ['comma', { kind: 'punct', value: ',' }],
  ['semicolon', { kind: 'punct', value: ';' }],
  ['colon', { kind: 'punct', value: ':' }],
  ['new paragraph', { kind: 'act', value: 'para' }],
  ['new line', { kind: 'act', value: 'line' }],
  ['next line', { kind: 'act', value: 'line' }],
  ['numbered list', { kind: 'act', value: 'ol' }],
  ['number list', { kind: 'act', value: 'ol' }],
  ['bullet point', { kind: 'act', value: 'ul' }],
  ['bullet list', { kind: 'act', value: 'ul' }],
  ['new bullet', { kind: 'act', value: 'ul' }],
  ['check box', { kind: 'act', value: 'todo' }],
  ['checkbox', { kind: 'act', value: 'todo' }],
  ['to do item', { kind: 'act', value: 'todo' }],
  ['new task', { kind: 'act', value: 'todo' }],
  ['next point', { kind: 'act', value: 'next' }],
  ['next item', { kind: 'act', value: 'next' }],
  ['new heading', { kind: 'act', value: 'h' }],
  ['end list', { kind: 'act', value: 'para' }],
  ['new quote', { kind: 'act', value: 'quote' }],
];
const COMMAND_RE = new RegExp(`\\b(${COMMANDS.map(([c]) => c.replace(/ /g, '[\\s-]+')).join('|')})\\b`, 'gi');
const COMMAND_MAP = new Map(COMMANDS.map(([c, a]) => [c, a]));
const NUMWORD = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
/** "Next", "number two" or "point three" at the start of a phrase moves to the next list item. */
const LEAD_NEXT = new RegExp(`^\\s*(?:next|number\\s+${NUMWORD}|point\\s+${NUMWORD})\\b[\\s,.:-]*`, 'i');
/** Little words Whisper capitalises at the start of every phrase, even mid-sentence. */
const SOFT_START = /^(And|But|Or|So|Then|The|A|An|To|Of|In|On|For|With|Because|Which|That|It|We|You|He|She|They|My|Our|Also|Is|Are|Was|Were)\b/;
const MAX_UNDO = 120;

export const COMMAND_HELP: [string, string][] = [
  ['“comma” · “full stop” · “question mark”', 'punctuation'],
  ['“new line” · “new paragraph”', 'breaks'],
  ['“numbered list” · “bullet point” · “checkbox”', 'start a list'],
  ['“next” · “next point” · “number two”', 'next list item'],
  ['“new heading” · “end list”', 'structure'],
];

/**
 * Whisper sometimes "hears" captions in silence or noise. Those are dropped; everything else is kept
 * as said.
 */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪+/g, ' ')
    .replace(/^\s*(thanks? (you )?(so much )?for watching[.!]*|thank you[.!]*|you|\.+)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export class DictationDoc {
  blocks: Block[];
  /** True while the line ends in punctuation the speech model added, which a tapped symbol replaces. */
  private autoEnd = false;
  private undoStack: { blocks: Block[]; autoEnd: boolean }[] = [];

  constructor(
    initial: readonly Block[] = [],
    private commands = true,
  ) {
    this.blocks = initial.length ? cloneBlocks(initial) : [newBlock('p')];
    if (this.cur.text.trim() || this.cur.type !== 'p') this.blocks.push(newBlock('p'));
  }

  get cur(): Block {
    return this.blocks[this.blocks.length - 1];
  }

  /** The number the next numbered item would get, shown on the `1.` key. */
  nextNumber(): number {
    let n = 0;
    for (let j = this.blocks.length - 1; j >= 0 && this.blocks[j].type === 'ol'; j--) n++;
    return this.cur.type === 'ol' && !this.cur.text.trim() ? n : n + 1;
  }

  /** The style the next words will land in, for lighting up the dock. */
  currentType(): BlockType {
    return this.cur.type;
  }

  /** A tap on the dock or a key while recording. */
  action(a: DockAction): void {
    if (a.kind === 'undo') {
      const prev = this.undoStack.pop();
      if (prev) {
        this.blocks = prev.blocks;
        this.autoEnd = prev.autoEnd;
      }
      if (!this.blocks.length) this.blocks = [newBlock('p')];
      return;
    }
    this.snapshot();
    if (a.kind === 'punct') this.punct(a.value);
    else this.act(a.value);
  }

  /** One finished phrase from the speech model, which may include spoken commands. */
  commit(raw: string): void {
    const text = cleanTranscript(raw);
    if (!text) return;
    this.snapshot();
    let rest = text;
    if (this.commands) {
      if (isListType(this.cur.type) && this.cur.text.trim() && LEAD_NEXT.test(rest)) {
        rest = rest.replace(LEAD_NEXT, '');
        this.act('next');
      }
      if (/^\s*heading\b/i.test(rest)) {
        rest = rest.replace(/^\s*heading\b[\s,:.-]*/i, '');
        this.act('h');
      }
      let last = 0;
      COMMAND_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = COMMAND_RE.exec(rest))) {
        const a = COMMAND_MAP.get(m[1].toLowerCase().replace(/[\s-]+/g, ' '));
        this.appendText(rest.slice(last, m.index), a?.kind === 'act');
        if (a?.kind === 'punct') this.punct(a.value);
        else if (a?.kind === 'act') this.act(a.value);
        last = m.index + m[0].length;
        // Whisper often punctuates the command itself ("New line."); that punctuation is not text.
        last += /^[\s.,!?;:]*/.exec(rest.slice(last))![0].length;
      }
      this.appendText(rest.slice(last), false);
    } else this.appendText(rest, false);
    // A heading is one line: speech after it flows into a new paragraph.
    if (this.cur.type === 'h' && this.cur.text.trim()) this.blocks.push(newBlock('p'));
  }

  /** The finished note: empty lines dropped. */
  result(): Block[] {
    return this.blocks.filter((b) => b.text.trim()).map((b) => ({ ...b, text: b.text.trim() }));
  }

  private snapshot(): void {
    this.undoStack.push({ blocks: cloneBlocks(this.blocks), autoEnd: this.autoEnd });
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
  }

  private appendText(raw: string, beforeBreak: boolean): void {
    let s = raw.replace(/\s+/g, ' ').trim();
    // "Buy milk, new line": a comma right before a line break is never wanted.
    if (beforeBreak) s = s.replace(/[,;:]+$/, '').trim();
    if (!s) return;
    s = s.replace(/\bi\b/g, 'I').replace(/\bi'(m|ve|ll|d)\b/gi, "I'$1");
    const cur = this.cur;
    const t = cur.text;
    const sentenceStart = !t.trim() || /[.?!]\s*$/.test(t) || /\n$/.test(t);
    if (sentenceStart) s = s[0].toUpperCase() + s.slice(1);
    else if (SOFT_START.test(s) && !/^I\b/.test(s)) s = s[0].toLowerCase() + s.slice(1);
    const sep = !t || /\s$/.test(t) || /^[,.?!:;]/.test(s) ? '' : ' ';
    cur.text = t + sep + s;
    this.autoEnd = /[.?!,;:]$/.test(s);
  }

  private punct(p: string): void {
    let target = this.cur;
    if (!target.text.trim() && this.blocks.length > 1) target = this.blocks[this.blocks.length - 2];
    let text = target.text.replace(/\s+$/, '');
    // Replace the model's guess (or a doubled tap) rather than stacking "demo.," — the newest choice wins.
    if (this.autoEnd || /[.?!,;:]$/.test(text)) text = text.replace(/[.?!,;:]+$/, '');
    target.text = text + p;
    this.autoEnd = false;
  }

  private act(name: 'line' | 'para' | 'next' | 'ol' | 'ul' | 'todo' | 'h' | 'quote'): void {
    const cur = this.cur;
    const empty = !cur.text.trim();
    this.autoEnd = false;
    switch (name) {
      case 'line':
        if (isListType(cur.type)) {
          if (!empty) this.blocks.push(newBlock(cur.type));
        } else if (!empty) cur.text = `${cur.text.replace(/\s+$/, '')}\n`;
        break;
      case 'para':
        if (empty) {
          cur.type = 'p';
          delete cur.checked;
        } else this.blocks.push(newBlock('p'));
        break;
      case 'next':
        if (!empty) this.blocks.push(newBlock(isListType(cur.type) ? cur.type : 'p'));
        break;
      default:
        if (empty) {
          cur.type = name;
          if (name === 'todo') cur.checked = false;
          else delete cur.checked;
        } else this.blocks.push(newBlock(name));
    }
  }
}

// ---------- dictating into an editable note, at the cursor ----------

/** Where the next words go: a line and a position in it. */
export interface Spot {
  id: string;
  offset: number;
}

export interface DictationEdit {
  blocks: Block[];
  caret: Spot;
}

/**
 * Dictation that writes at the cursor of a note you can keep editing. The editor owns the text; each
 * finished phrase (and each dock tap) becomes one edit at the cursor, with the same rules as above:
 * spoken commands, sentence capitals, and a tapped symbol replacing the punctuation the model guessed.
 */
export class CaretDictation {
  /** Where the speech model's own punctuation ended, so a tapped symbol right there replaces it. */
  private auto: Spot | null = null;

  constructor(private commands = true) {}

  /** One finished phrase. Null when nothing was said. */
  phrase(blocks: readonly Block[], at: Spot, raw: string): DictationEdit | null {
    const text = cleanTranscript(raw);
    if (!text) return null;
    const w = new Writer(blocks, at, this.auto);
    let rest = text;
    if (this.commands) {
      if (isListType(w.cur.type) && w.cur.text.trim() && w.atEnd() && LEAD_NEXT.test(rest)) {
        rest = rest.replace(LEAD_NEXT, '');
        w.act('next');
      }
      if (/^\s*heading\b/i.test(rest)) {
        rest = rest.replace(/^\s*heading\b[\s,:.-]*/i, '');
        w.act('h');
      }
      let last = 0;
      COMMAND_RE.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = COMMAND_RE.exec(rest))) {
        const a = COMMAND_MAP.get(m[1].toLowerCase().replace(/[\s-]+/g, ' '));
        w.insert(rest.slice(last, m.index), a?.kind === 'act');
        if (a?.kind === 'punct') w.punct(a.value);
        else if (a?.kind === 'act') w.act(a.value);
        last = m.index + m[0].length;
        last += /^[\s.,!?;:]*/.exec(rest.slice(last))![0].length;
      }
      w.insert(rest.slice(last), false);
    } else w.insert(rest, false);
    // A heading is one line: speech after it flows into a new paragraph.
    if (w.cur.type === 'h' && w.cur.text.trim() && w.atEnd()) w.newLine('p');
    this.auto = w.auto;
    return w.done();
  }

  /** A tap on the dock. Undo is the editor's own, so it isn't handled here. */
  action(blocks: readonly Block[], at: Spot, a: DockAction): DictationEdit | null {
    if (a.kind === 'undo') return null;
    const w = new Writer(blocks, at, this.auto);
    if (a.kind === 'punct') w.punct(a.value);
    else w.act(a.value);
    this.auto = w.auto;
    return w.done();
  }
}

/** One edit at the cursor. Works on a copy; `done()` hands back the new blocks and where the cursor ends up. */
class Writer {
  private blocks: Block[];
  private i: number;
  private offset: number;

  constructor(
    blocks: readonly Block[],
    at: Spot,
    public auto: Spot | null,
  ) {
    this.blocks = blocks.length ? cloneBlocks(blocks) : [newBlock('p')];
    const i = this.blocks.findIndex((b) => b.id === at.id);
    this.i = i >= 0 ? i : this.blocks.length - 1;
    this.offset = i >= 0 ? Math.max(0, Math.min(at.offset, this.blocks[this.i].text.length)) : this.blocks[this.i].text.length;
  }

  get cur(): Block {
    return this.blocks[this.i];
  }

  atEnd(): boolean {
    return this.offset >= this.cur.text.length;
  }

  done(): DictationEdit {
    return { blocks: this.blocks, caret: { id: this.cur.id, offset: this.offset } };
  }

  insert(raw: string, beforeBreak: boolean): void {
    let s = raw.replace(/\s+/g, ' ').trim();
    if (beforeBreak) s = s.replace(/[,;:]+$/, '').trim();
    if (!s) return;
    s = s.replace(/\bi\b/g, 'I').replace(/\bi'(m|ve|ll|d)\b/gi, "I'$1");
    const t = this.cur.text;
    const before = t.slice(0, this.offset);
    const after = t.slice(this.offset);
    const sentenceStart = !before.trim() || /[.?!]\s*$/.test(before) || /\n$/.test(before);
    if (sentenceStart) s = s[0].toUpperCase() + s.slice(1);
    else if (SOFT_START.test(s) && !/^I\b/.test(s)) s = s[0].toLowerCase() + s.slice(1);
    const sep = !before || /\s$/.test(before) || /^[,.?!:;]/.test(s) ? '' : ' ';
    // Words dropped into the middle of a line keep a space before the text that follows.
    const tail = after && /^[^\s.,?!:;)\]]/.test(after) ? ' ' : '';
    this.cur.text = before + sep + s + tail + after;
    this.offset = (before + sep + s).length;
    this.auto = /[.?!,;:]$/.test(s) ? { id: this.cur.id, offset: this.offset } : null;
  }

  punct(p: string): void {
    // At the start of an empty line, the symbol belongs to the end of the line before.
    if (!this.cur.text.slice(0, this.offset).trim() && this.i > 0) {
      const prev = this.blocks[this.i - 1];
      prev.text = withPunct(prev.text.replace(/\s+$/, ''), p, this.auto?.id === prev.id);
      this.auto = null;
      return;
    }
    const t = this.cur.text;
    const before = t.slice(0, this.offset).replace(/\s+$/, '');
    const after = t.slice(this.offset).replace(/^\s+/, '');
    const replaced = withPunct(before, p, this.auto?.id === this.cur.id && this.auto.offset === this.offset);
    const tail = after && /^[^.,?!:;)\]]/.test(after) ? ' ' : '';
    this.cur.text = replaced + tail + after;
    this.offset = replaced.length;
    this.auto = null;
  }

  act(name: 'line' | 'para' | 'next' | 'ol' | 'ul' | 'todo' | 'h' | 'quote'): void {
    const cur = this.cur;
    this.auto = null;
    // In a photo's caption, any break starts a new line after the photo.
    if (isObjectType(cur.type)) {
      this.offset = cur.text.length;
      this.split(name === 'line' || name === 'para' || name === 'next' ? 'p' : name);
      return;
    }
    const empty = !cur.text.trim();
    switch (name) {
      case 'line':
        if (isListType(cur.type)) {
          if (!empty) this.split(cur.type);
        } else if (!empty) {
          const before = cur.text.slice(0, this.offset).replace(/\s+$/, '');
          cur.text = `${before}\n${cur.text.slice(this.offset).replace(/^\s+/, '')}`;
          this.offset = before.length + 1;
        }
        break;
      case 'para':
        if (empty) {
          cur.type = 'p';
          delete cur.checked;
        } else this.split('p');
        break;
      case 'next':
        if (!empty) this.split(isListType(cur.type) ? cur.type : 'p');
        break;
      default:
        if (empty) {
          cur.type = name;
          if (name === 'todo') cur.checked = false;
          else delete cur.checked;
        } else this.split(name);
    }
  }

  /** A new line of `type` after this one, at the end of the note's current line. */
  newLine(type: BlockType): void {
    this.offset = this.cur.text.length;
    this.split(type);
  }

  /** Cuts the line at the cursor: the text after it moves to a new line of `type`, and the cursor with it. */
  private split(type: BlockType): void {
    const cur = this.cur;
    const before = cur.text.slice(0, this.offset).replace(/\s+$/, '');
    const after = cur.text.slice(this.offset).replace(/^\s+/, '');
    cur.text = before;
    const next = newBlock(type, after);
    this.blocks.splice(this.i + 1, 0, next);
    this.i += 1;
    this.offset = 0;
  }
}

function withPunct(text: string, p: string, replaceGuess: boolean): string {
  // The newest choice wins over the model's guess or a doubled tap, rather than stacking "demo.,".
  if (replaceGuess || /[.?!,;:]$/.test(text)) return text.replace(/[.?!,;:]+$/, '') + p;
  return text + p;
}

/** The number a numbered item at `id` would get, for the dock's `1.` key. */
export function nextListNumber(blocks: readonly Block[], id: string | null): number {
  const i = id ? blocks.findIndex((b) => b.id === id) : blocks.length - 1;
  if (i < 0) return 1;
  let n = 0;
  for (let j = i; j >= 0 && blocks[j].type === 'ol'; j--) n++;
  return blocks[i].type === 'ol' && !blocks[i].text.trim() ? n : n + 1;
}

/**
 * A phrase said while the cursor is in the title. Words and punctuation go into the title; a spoken
 * break ("new line", "bullet point"…) ends the title, and whatever was said after it belongs to the note.
 */
export function phraseIntoTitle(title: string, at: number, raw: string, commands = true): { title: string; caret: number; rest: string | null } {
  const text = cleanTranscript(raw);
  if (!text) return { title, caret: at, rest: null };
  let before = title.slice(0, at);
  const after = title.slice(at);
  const add = (words: string) => {
    let s = words.replace(/\s+/g, ' ').trim();
    if (!s) return;
    if (!before.trim()) s = s[0].toUpperCase() + s.slice(1);
    else if (SOFT_START.test(s) && !/^I\b/.test(s)) s = s[0].toLowerCase() + s.slice(1);
    before += (!before || /\s$/.test(before) || /^[,.?!:;]/.test(s) ? '' : ' ') + s;
  };
  let rest: string | null = null;
  if (commands) {
    let last = 0;
    COMMAND_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = COMMAND_RE.exec(text))) {
      const a = COMMAND_MAP.get(m[1].toLowerCase().replace(/[\s-]+/g, ' '));
      add(text.slice(last, m.index));
      if (a?.kind === 'act') {
        rest = text.slice(m.index);
        break;
      }
      if (a?.kind === 'punct') before = withPunct(before.replace(/\s+$/, ''), a.value, false);
      last = m.index + m[0].length;
      last += /^[\s.,!?;:]*/.exec(text.slice(last))![0].length;
    }
    if (rest === null) add(text.slice(last));
  } else add(text);
  // A title is one line; trailing full stops read oddly there, so the model's guess at the end is dropped.
  if (!after) before = before.replace(/(?<![.?!])\.$/, '');
  const tail = after && /^[^\s.,?!:;]/.test(after) ? ' ' : '';
  return { title: (before + tail + after).slice(0, 200), caret: Math.min(200, before.length), rest };
}
