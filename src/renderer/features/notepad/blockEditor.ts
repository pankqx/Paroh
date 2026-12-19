import { mediaType } from '../../../shared/media';
import { cloneBlocks, marker, newBlock } from '../../../shared/noteBlocks';
import type { Block, BlockType } from '../../../shared/types/Note';
import { flowSvg, FLOW_EXAMPLE } from '../../../shared/flowDiagram';
import { backspaceAtStart, deleteAtEnd, insertMediaBlocks, insertObjectBlocks, pasteLines, removeMedia, setBlockType, splitBlock, toggleChecked, typeInto, type Caret, type Edit } from '../../domain/noteEditing';
import { mediaUrl } from '../../hooks/useMediaUrl';
export type { Caret, Edit };

/**
 * The Notepad's typewriter editor: each line is its own small plain-text field, so a list item, a
 * checkbox or a heading is always exactly one line. The rules live in `domain/noteEditing.ts`; this
 * class only wires them to the page. It keeps its own undo history because rebuilding a line (when a
 * list continues, say) would wipe the browser's.
 */
export interface BlockEditorOptions {
  onChange: (blocks: Block[]) => void;
  /** The style of the line the caret is in (and that line), for the format buttons and the dock. */
  onFocusType?: (type: BlockType | null, id: string | null) => void;
  placeholder?: string;
  /** Photos or videos pasted or dropped into the note; the page saves them and calls `insertMedia`. */
  onFiles?: (files: File[]) => void;
  /** A board card in the note was opened. */
  onOpenBoard?: (id: string) => void;
}

/** Inside a flow diagram's own text box the browser handles the keys, not the note's rules. */
const inObjectInput = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('.np-obj-input');

interface Snapshot {
  blocks: Block[];
  caret: Caret | null;
}

const PLAIN = (() => {
  if (typeof document === 'undefined') return false;
  const d = document.createElement('div');
  d.contentEditable = 'plaintext-only';
  return d.contentEditable === 'plaintext-only';
})();
/** Keystrokes closer together than this undo as one step. */
const TYPING_BURST_MS = 900;
const MAX_UNDO = 200;

export class BlockEditor {
  private blocks: Block[];
  private focusId: string | null = null;
  private readOnly = false;
  private speaking: string | null = null;
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private lastTypeAt = 0;
  private lastTypeId: string | null = null;
  /** Where the cursor last was in this note, kept while focus is elsewhere (the title, the dock). */
  private lastCaret: Caret | null = null;
  private liveState: 'hearing' | 'writing' | null = null;
  /** The flow diagram whose text box is open. */
  private editingFlow: string | null = null;
  private readonly listeners: [string, EventListener][] = [];
  private readonly onSelection = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !this.root.contains(sel.getRangeAt(0).startContainer)) return;
    const node = sel.getRangeAt(0).startContainer;
    const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
    const id = el?.closest<HTMLElement>('.np-blk')?.dataset.id ?? this.focusId;
    if (id) this.lastCaret = { id, offset: this.caretOffset(id) };
  };

  constructor(
    private root: HTMLElement,
    blocks: Block[],
    private opts: BlockEditorOptions,
  ) {
    this.blocks = blocks.length ? cloneBlocks(blocks) : [{ id: 'empty', type: 'p', text: '' }];
    root.classList.add('np-editor');
    this.on('keydown', (e) => this.keydown(e as KeyboardEvent));
    this.on('beforeinput', (e) => this.beforeInput(e as InputEvent));
    this.on('input', (e) => this.input(e));
    this.on('focusin', (e) => this.focusIn(e));
    this.on('click', (e) => this.click(e as MouseEvent));
    this.on('paste', (e) => this.paste(e as ClipboardEvent));
    this.on('dragover', (e) => this.dragOver(e as DragEvent));
    this.on('drop', (e) => this.drop(e as DragEvent));
    document.addEventListener('selectionchange', this.onSelection);
    this.render();
  }

  destroy(): void {
    for (const [type, fn] of this.listeners) this.root.removeEventListener(type, fn);
    document.removeEventListener('selectionchange', this.onSelection);
    this.root.replaceChildren();
  }

  getBlocks(): Block[] {
    return cloneBlocks(this.blocks);
  }

  /** Replaces everything (an AI change, a restore, dictation). With `record`, Ctrl+Z brings the old text back. */
  setBlocks(blocks: Block[], record = false): void {
    if (record) this.remember();
    this.blocks = blocks.length ? cloneBlocks(blocks) : [{ id: 'empty', type: 'p', text: '' }];
    if (this.focusId && !this.blocks.some((b) => b.id === this.focusId)) this.focusId = null;
    this.render();
  }

  setReadOnly(readOnly: boolean): void {
    if (this.readOnly === readOnly) return;
    this.readOnly = readOnly;
    this.render();
  }

  /** The line being spoken by Read aloud. */
  highlight(id: string | null): void {
    this.speaking = id;
    for (const el of this.root.querySelectorAll('.np-blk.speaking')) el.classList.remove('speaking');
    if (!id) return;
    const el = this.root.querySelector<HTMLElement>(`.np-blk[data-id="${CSS.escape(id)}"]`);
    el?.classList.add('speaking');
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }

  /**
   * While dictating: a dot in the margin of the line the next words will land on, pulsing while you
   * speak and while the words are being written. `null` removes it. It sits outside the text, so the
   * line stays editable.
   */
  setLive(state: 'hearing' | 'writing' | null): void {
    this.liveState = state;
    this.markLive();
  }

  /** Where dictated words go next: the cursor, or where it last was in this note, or the end. */
  insertionPoint(): Caret {
    if (this.hasFocus()) {
      const c = this.caret();
      if (c) return c;
    }
    if (this.lastCaret && this.blocks.some((b) => b.id === this.lastCaret!.id)) return this.lastCaret;
    const last = this.blocks[this.blocks.length - 1];
    return { id: last.id, offset: last.text.length };
  }

  hasFocus(): boolean {
    return this.root.contains(document.activeElement);
  }

  /**
   * An edit from outside the keyboard (a dictated phrase, a dock tap). One undo step. The cursor follows
   * it when the note has focus; otherwise focus stays where it is (the title, say) and the next words
   * still land after these.
   */
  applyEdit(edit: Edit): void {
    const focused = this.hasFocus();
    this.remember(this.insertionPoint());
    this.blocks = edit.blocks.length ? cloneBlocks(edit.blocks) : [{ id: 'empty', type: 'p', text: '' }];
    this.render();
    if (focused) this.placeCaret(edit.caret);
    this.lastCaret = edit.caret;
    this.markLive();
    this.changed();
  }

  /** Photos or videos (vault paths) after the line with the cursor, as one undo step. */
  insertMedia(srcs: string[]): void {
    const edit = insertMediaBlocks(this.blocks, this.insertionPoint(), srcs);
    if (!edit) return;
    this.remember(this.insertionPoint());
    this.blocks = edit.blocks;
    this.render();
    this.placeCaret(edit.caret);
    this.changed();
  }

  /** A flow diagram or a board card after the line with the cursor, as one undo step. */
  insertObject(block: Block): void {
    const edit = insertObjectBlocks(this.blocks, this.insertionPoint(), [block]);
    if (!edit) return;
    this.remember(this.insertionPoint());
    this.blocks = edit.blocks;
    // A new diagram opens with its text box ready to type in.
    if (block.type === 'flow') this.editingFlow = block.id;
    this.render();
    if (block.type === 'flow') this.root.querySelector<HTMLTextAreaElement>(`.np-blk[data-id="${block.id}"] .np-obj-input`)?.focus();
    else this.placeCaret(edit.caret);
    this.changed();
  }

  /** Enter in the title: a fresh first line to write on, or the empty one already there. */
  openFirstLine(): void {
    const first = this.blocks[0];
    if (first.type === 'p' && !first.text) {
      this.placeCaret({ id: first.id, offset: 0 });
      return;
    }
    this.remember({ id: first.id, offset: 0 });
    const line = newBlock('p');
    this.blocks = [line, ...this.blocks];
    this.render();
    this.placeCaret({ id: line.id, offset: 0 });
    this.changed();
  }

  focusAt(caret: Caret): void {
    this.placeCaret(caret);
  }

  currentType(): BlockType | null {
    return this.blocks.find((b) => b.id === this.focusId)?.type ?? null;
  }

  /** The format buttons. Keeps the caret where it was. */
  setType(type: BlockType): void {
    const id = this.focusId ?? this.blocks[this.blocks.length - 1].id;
    const offset = this.caretOffset(id);
    this.remember();
    this.blocks = setBlockType(this.blocks, id, type);
    this.render();
    this.placeCaret({ id, offset });
    this.changed();
  }

  focusStart(): void {
    this.placeCaret({ id: this.blocks[0].id, offset: 0 });
  }

  focusEnd(): void {
    const last = this.blocks[this.blocks.length - 1];
    this.placeCaret({ id: last.id, offset: last.text.length });
  }

  /** Marks this moment so Ctrl+Z can come back to it (before dictation starts, say). */
  checkpoint(): void {
    this.remember();
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  undo(): void {
    const snap = this.past.pop();
    if (!snap) return;
    this.future.push({ blocks: cloneBlocks(this.blocks), caret: this.caret() });
    this.restore(snap);
  }

  redo(): void {
    const snap = this.future.pop();
    if (!snap) return;
    this.past.push({ blocks: cloneBlocks(this.blocks), caret: this.caret() });
    this.restore(snap);
  }

  // ---------- events ----------

  private on(type: string, fn: EventListener): void {
    this.root.addEventListener(type, fn);
    this.listeners.push([type, fn]);
  }

  private keydown(e: KeyboardEvent): void {
    if (this.readOnly || inObjectInput(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (mod && key === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    const span = (e.target as HTMLElement).closest?.('.np-txt');
    const id = span?.closest<HTMLElement>('.np-blk')?.dataset.id;
    if (!span || !id) return;
    const offset = this.caretOffset(id);
    const collapsed = window.getSelection()?.isCollapsed ?? true;
    const text = this.blocks.find((b) => b.id === id)?.text ?? '';

    if (e.key === 'Enter' && mod) {
      e.preventDefault();
      if (this.blocks.find((b) => b.id === id)?.type === 'todo') this.toggle(id);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this.apply(splitBlock(this.blocks, { id, offset }));
      return;
    }
    if (e.key === 'Backspace' && collapsed && offset === 0) {
      e.preventDefault();
      const edit = backspaceAtStart(this.blocks, id);
      if (edit) this.apply(edit);
      return;
    }
    if (e.key === 'Delete' && collapsed && offset === text.length) {
      e.preventDefault();
      const edit = deleteAtEnd(this.blocks, id);
      if (edit) this.apply(edit);
      return;
    }
    const i = this.blocks.findIndex((b) => b.id === id);
    const prev = this.blocks[i - 1];
    const next = this.blocks[i + 1];
    if ((e.key === 'ArrowUp' && this.onEdgeLine(span, 'top')) || (e.key === 'ArrowLeft' && collapsed && offset === 0)) {
      if (!prev) return;
      e.preventDefault();
      this.placeCaret({ id: prev.id, offset: prev.text.length });
    } else if ((e.key === 'ArrowDown' && this.onEdgeLine(span, 'bottom')) || (e.key === 'ArrowRight' && collapsed && offset === text.length)) {
      if (!next) return;
      e.preventDefault();
      this.placeCaret({ id: next.id, offset: e.key === 'ArrowDown' ? Math.min(offset, next.text.length) : 0 });
    }
  }

  private beforeInput(e: InputEvent): void {
    if (inObjectInput(e)) return;
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
      e.preventDefault();
      if (e.inputType === 'historyUndo') this.undo();
      else this.redo();
    }
  }

  private input(e: Event): void {
    const flowBox = (e.target as HTMLElement).closest?.('.np-obj-input') as HTMLTextAreaElement | null;
    if (flowBox) return this.flowInput(flowBox);
    const span = (e.target as HTMLElement).closest?.('.np-txt') as HTMLElement | null;
    const id = span?.closest<HTMLElement>('.np-blk')?.dataset.id;
    if (!span || !id) return;
    const before = this.blocks.find((b) => b.id === id);
    if (!before) return;
    const now = Date.now();
    if (now - this.lastTypeAt > TYPING_BURST_MS || this.lastTypeId !== id) this.remember(before.text.length ? { id, offset: before.text.length } : { id, offset: 0 });
    this.lastTypeAt = now;
    this.lastTypeId = id;
    const text = PLAIN ? (span.textContent ?? '') : span.innerText.replace(/\n$/, '');
    const { blocks, shortcut } = typeInto(this.blocks, id, text);
    this.blocks = blocks;
    if (shortcut) {
      this.render();
      this.placeCaret({ id, offset: 0 });
    } else {
      const el = span.closest('.np-blk');
      if (before.ai) {
        el?.classList.remove('is-ai');
        el?.querySelector('.np-ai-star')?.remove();
      }
      if (this.blocks.length === 1) span.toggleAttribute('data-ph', !text);
    }
    this.changed();
  }

  /** Typing in a flow diagram's text box: the drawing follows at once; one undo step per burst. */
  private flowInput(box: HTMLTextAreaElement): void {
    const id = box.closest<HTMLElement>('.np-blk')?.dataset.id;
    const i = this.blocks.findIndex((b) => b.id === id);
    if (!id || i === -1) return;
    const now = Date.now();
    if (now - this.lastTypeAt > TYPING_BURST_MS || this.lastTypeId !== id) this.remember({ id, offset: 0 });
    this.lastTypeAt = now;
    this.lastTypeId = id;
    this.blocks[i] = { ...this.blocks[i], src: box.value };
    const pic = box.closest('.np-flow')?.querySelector('.np-flow-pic');
    if (pic) this.drawFlow(pic as HTMLElement, box.value, this.blocks[i].text);
    this.opts.onChange(cloneBlocks(this.blocks));
  }

  private drawFlow(pic: HTMLElement, source: string, caption: string): void {
    const { svg, empty } = flowSvg(source, caption || 'Flow diagram');
    if (empty) {
      pic.textContent = 'Type boxes and arrows below, like: Idea -> Plan -> Build';
      pic.classList.add('empty');
    } else {
      // The SVG is built from escaped text only (flowDiagram.ts), never from markup the user typed.
      pic.innerHTML = svg;
      pic.classList.remove('empty');
    }
  }

  private flowFigure(b: Block): HTMLElement {
    const fig = document.createElement('figure');
    fig.className = 'np-flow';
    fig.contentEditable = 'false';
    const pic = document.createElement('div');
    pic.className = 'np-flow-pic';
    this.drawFlow(pic, b.src ?? '', b.text);
    fig.append(pic);
    if (!this.readOnly) {
      const tools = document.createElement('div');
      tools.className = 'np-flow-tools';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'np-flow-toggle';
      const open = this.editingFlow === b.id || !(b.src ?? '').trim();
      edit.textContent = open ? 'Done' : 'Edit diagram';
      edit.setAttribute('aria-expanded', String(open));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'np-media-remove';
      remove.setAttribute('aria-label', 'Remove this diagram');
      remove.title = 'Remove (Ctrl+Z brings it back)';
      remove.textContent = '×';
      tools.append(edit);
      fig.append(tools, remove);
      if (open) {
        const box = document.createElement('textarea');
        box.className = 'np-obj-input';
        box.value = b.src ?? '';
        box.placeholder = FLOW_EXAMPLE;
        box.rows = Math.min(10, Math.max(3, (b.src ?? '').split('\n').length + 1));
        box.spellcheck = false;
        box.setAttribute('aria-label', 'Diagram text: one arrow chain per line, like Idea -> Plan -> Build');
        const help = document.createElement('p');
        help.className = 'np-flow-help';
        help.textContent = 'One chain per line. [Box], (Round), {Question?}. Label an arrow like -yes->. Start with "right" to draw it sideways.';
        fig.append(box, help);
      }
    }
    return fig;
  }

  private boardCard(b: Block): HTMLElement {
    const fig = document.createElement('figure');
    fig.className = 'np-board';
    fig.contentEditable = 'false';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'np-board-open';
    const icon = document.createElement('span');
    icon.className = 'np-board-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '▦';
    const label = document.createElement('span');
    label.className = 'np-board-label';
    label.textContent = 'Board';
    const hint = document.createElement('span');
    hint.className = 'np-board-hint';
    hint.textContent = 'Open the board →';
    open.append(icon, label, hint);
    open.setAttribute('aria-label', `Open the board ${b.text || ''}`.trim());
    fig.append(open);
    if (!this.readOnly) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'np-media-remove';
      remove.setAttribute('aria-label', 'Remove this board card');
      remove.title = 'Remove the card (the board itself stays)';
      remove.textContent = '×';
      fig.append(remove);
    }
    return fig;
  }

  private focusIn(e: Event): void {
    const id = (e.target as HTMLElement).closest?.<HTMLElement>('.np-blk')?.dataset.id;
    if (!id) return;
    this.focusId = id;
    this.opts.onFocusType?.(this.currentType(), this.focusId);
  }

  private click(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const objId = target.closest?.<HTMLElement>('.np-blk')?.dataset.id;
    if (objId && target.closest?.('.np-flow-toggle')) {
      e.preventDefault();
      this.editingFlow = this.editingFlow === objId ? null : objId;
      this.render();
      if (this.editingFlow) this.root.querySelector<HTMLTextAreaElement>(`.np-blk[data-id="${objId}"] .np-obj-input`)?.focus();
      return;
    }
    const boardBtn = target.closest?.<HTMLElement>('.np-board-open');
    if (objId && boardBtn) {
      e.preventDefault();
      const b = this.blocks.find((x) => x.id === objId);
      if (b?.src) this.opts.onOpenBoard?.(b.src);
      return;
    }
    const remove = (e.target as HTMLElement).closest?.('.np-media-remove');
    const mediaId = remove?.closest<HTMLElement>('.np-blk')?.dataset.id;
    if (remove && mediaId && !this.readOnly) {
      e.preventDefault();
      this.apply(removeMedia(this.blocks, mediaId) ?? { blocks: this.blocks, caret: { id: mediaId, offset: 0 } });
      return;
    }
    const tick = (e.target as HTMLElement).closest?.('.np-tick');
    const id = tick?.closest<HTMLElement>('.np-blk')?.dataset.id;
    if (!tick || !id || this.readOnly) return;
    e.preventDefault();
    this.toggle(id);
  }

  private paste(e: ClipboardEvent): void {
    if (this.readOnly || inObjectInput(e)) return;
    const files = mediaFiles(e.clipboardData?.files);
    if (files.length && this.opts.onFiles) {
      e.preventDefault();
      this.opts.onFiles(files);
      return;
    }
    const text = e.clipboardData?.getData('text/plain') ?? '';
    const id = (e.target as HTMLElement).closest?.<HTMLElement>('.np-blk')?.dataset.id;
    if (!id) return;
    const edit = pasteLines(this.blocks, { id, offset: this.caretOffset(id) }, text);
    if (!edit) return;
    e.preventDefault();
    this.apply(edit);
  }

  private dragOver(e: DragEvent): void {
    if (this.readOnly || !this.opts.onFiles || !e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }

  private drop(e: DragEvent): void {
    const files = mediaFiles(e.dataTransfer?.files);
    if (this.readOnly || !files.length || !this.opts.onFiles) return;
    e.preventDefault();
    // The photo goes after the line it was dropped on.
    const id = (e.target as HTMLElement).closest?.<HTMLElement>('.np-blk')?.dataset.id;
    const b = id ? this.blocks.find((x) => x.id === id) : null;
    if (b) this.lastCaret = { id: b.id, offset: b.text.length };
    this.opts.onFiles(files);
  }

  // ---------- model ----------

  private toggle(id: string): void {
    this.remember();
    this.blocks = toggleChecked(this.blocks, id);
    const el = this.root.querySelector(`.np-blk[data-id="${CSS.escape(id)}"]`);
    const done = this.blocks.find((b) => b.id === id)?.checked === true;
    el?.classList.toggle('done', done);
    el?.querySelector('.np-tick')?.setAttribute('aria-checked', String(done));
    this.changed();
  }

  private apply(edit: Edit): void {
    this.remember();
    this.blocks = edit.blocks;
    this.render();
    this.placeCaret(edit.caret);
    this.changed();
  }

  private remember(caret: Caret | null = this.caret()): void {
    this.past.push({ blocks: cloneBlocks(this.blocks), caret });
    if (this.past.length > MAX_UNDO) this.past.shift();
    this.future = [];
    // The next keystroke starts a new undo step.
    this.lastTypeAt = 0;
  }

  private restore(snap: Snapshot): void {
    this.blocks = cloneBlocks(snap.blocks);
    this.render();
    if (snap.caret && this.blocks.some((b) => b.id === snap.caret!.id)) this.placeCaret(snap.caret);
    this.changed();
  }

  private changed(): void {
    this.opts.onChange(cloneBlocks(this.blocks));
    this.opts.onFocusType?.(this.currentType(), this.focusId);
  }

  // ---------- DOM ----------

  private render(): void {
    const only = this.blocks.length === 1 && !this.blocks[0].text;
    const rows = this.blocks.map((b, i) => {
      const row = document.createElement('div');
      row.className = `np-blk t-${b.type}${b.ai ? ' is-ai' : ''}${b.checked ? ' done' : ''}${this.speaking === b.id ? ' speaking' : ''}`;
      row.dataset.id = b.id;
      if (b.ai) {
        const star = document.createElement('span');
        star.className = 'np-ai-star';
        star.contentEditable = 'false';
        star.title = 'Written by local AI. Edit it to make it yours.';
        star.textContent = '✦';
        row.append(star);
      }
      const mk = marker(this.blocks, i);
      if (mk) {
        const m = document.createElement('span');
        m.className = 'np-mk';
        m.contentEditable = 'false';
        m.setAttribute('aria-hidden', 'true');
        m.textContent = mk;
        row.append(m);
      }
      if (b.type === 'todo') {
        const tick = document.createElement('button');
        tick.type = 'button';
        tick.className = 'np-tick';
        tick.contentEditable = 'false';
        tick.setAttribute('role', 'checkbox');
        tick.setAttribute('aria-checked', String(!!b.checked));
        tick.setAttribute('aria-label', b.text ? `Done: ${b.text.slice(0, 60)}` : 'Done');
        tick.disabled = this.readOnly;
        row.append(tick);
      }
      if (b.type === 'media') row.append(this.mediaFigure(b));
      if (b.type === 'flow') row.append(this.flowFigure(b));
      if (b.type === 'board') row.append(this.boardCard(b));
      const txt = document.createElement('span');
      txt.className = 'np-txt';
      txt.textContent = b.text;
      txt.spellcheck = true;
      txt.setAttribute('role', 'textbox');
      const object = b.type === 'media' || b.type === 'flow' || b.type === 'board';
      txt.setAttribute('aria-label', b.type === 'h' ? 'Heading' : b.type === 'todo' ? 'Checklist item' : b.type === 'p' ? 'Text' : b.type === 'board' ? 'Board name' : object ? 'Caption' : 'List item');
      if (object) txt.dataset.caption = b.type === 'board' ? 'Name this board card' : 'Add a caption';
      if (!this.readOnly) txt.contentEditable = PLAIN ? 'plaintext-only' : 'true';
      else txt.setAttribute('aria-readonly', 'true');
      if (only && this.opts.placeholder) {
        txt.dataset.placeholder = this.opts.placeholder;
        txt.toggleAttribute('data-ph', true);
      }
      row.append(txt);
      return row;
    });
    this.root.replaceChildren(...rows);
    this.markLive();
  }

  /** The picture or video of a media line, loaded from the vault; a remove button sits in its corner. */
  private mediaFigure(b: Block): HTMLElement {
    const fig = document.createElement('figure');
    fig.className = 'np-media';
    fig.contentEditable = 'false';
    const kind = mediaType(b.src ?? '')?.kind;
    const el = kind === 'video' ? document.createElement('video') : document.createElement('img');
    if (el instanceof HTMLVideoElement) {
      el.controls = true;
      el.preload = 'metadata';
      el.setAttribute('aria-label', b.text || 'Video');
    } else {
      el.alt = b.text || 'Photo';
      el.decoding = 'async';
    }
    fig.append(el);
    if (b.src) {
      mediaUrl(b.src).then(
        (url) => (el.src = url),
        (e: Error) => {
          const note = document.createElement('figcaption');
          note.className = 'np-media-missing';
          note.textContent = e.message;
          el.replaceWith(note);
        },
      );
    }
    if (!this.readOnly) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'np-media-remove';
      remove.setAttribute('aria-label', kind === 'video' ? 'Remove this video' : 'Remove this photo');
      remove.title = 'Remove (Ctrl+Z brings it back)';
      remove.textContent = '×';
      fig.append(remove);
    }
    return fig;
  }

  private markLive(): void {
    for (const el of this.root.querySelectorAll('.np-blk.dict-here')) {
      el.classList.remove('dict-here');
      el.removeAttribute('data-live');
    }
    if (!this.liveState) return;
    const at = this.insertionPoint();
    const row = this.root.querySelector<HTMLElement>(`.np-blk[data-id="${CSS.escape(at.id)}"]`);
    row?.classList.add('dict-here');
    row?.setAttribute('data-live', this.liveState);
  }

  private span(id: string): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(`.np-blk[data-id="${CSS.escape(id)}"] .np-txt`);
  }

  private caret(): Caret | null {
    if (!this.focusId) return null;
    return { id: this.focusId, offset: this.caretOffset(this.focusId) };
  }

  private caretOffset(id: string): number {
    const span = this.span(id);
    const text = this.blocks.find((b) => b.id === id)?.text ?? '';
    const sel = window.getSelection();
    if (!span || !sel?.rangeCount) return text.length;
    const r = sel.getRangeAt(0);
    if (!span.contains(r.startContainer)) return text.length;
    const pre = document.createRange();
    pre.selectNodeContents(span);
    pre.setEnd(r.startContainer, r.startOffset);
    return pre.toString().length;
  }

  private placeCaret(caret: Caret): void {
    const span = this.span(caret.id);
    if (!span || this.readOnly) return;
    span.focus({ preventScroll: false });
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    let left = caret.offset;
    let node: Text | null = null;
    const walk = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode as Text;
      if (left <= n.length) {
        node = n;
        break;
      }
      left -= n.length;
    }
    if (node) range.setStart(node, left);
    else {
      range.selectNodeContents(span);
      range.collapse(caret.offset === 0);
    }
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    this.focusId = caret.id;
    this.lastCaret = { ...caret };
  }

  /** Whether the caret sits on the first (or last) visual line of a wrapped line of text. */
  private onEdgeLine(span: Element, edge: 'top' | 'bottom'): boolean {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed) return false;
    const rect = sel.getRangeAt(0).getBoundingClientRect?.();
    const box = span.getBoundingClientRect?.();
    if (!rect || !box || (rect.height === 0 && rect.top === 0)) return true;
    const line = parseFloat(getComputedStyle(span).lineHeight) || 24;
    return edge === 'top' ? rect.top - box.top < line * 0.75 : box.bottom - rect.bottom < line * 0.75;
  }
}

/** The photos and videos among dropped or pasted files. */
function mediaFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
}
