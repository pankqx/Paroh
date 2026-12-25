import { FolderTree, LayoutGrid, SlidersHorizontal, Waypoints, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { setWritingStyle, useWritingStyle, WRITING_FONTS, WRITING_PAPERS, WRITING_SHEETS, WRITING_SIZE } from './writingStyle';
import { MARGIN_INKS, marginCss, setEditorMode, setLineNumbers, setMarginColor, setMarginLine, setWidePage, useEditorMode, useLineNumbers, useMarginColor, useMarginLine, useWidePage, type EditorMode } from './notePrefs';

export interface NoteTab {
  id: string;
  title: string;
  /** A page open in Notes, beside the notes. */
  page?: boolean;
}

interface Props {
  tabs: NoteTab[];
  active: string | null;
  onOpen: (id: string) => void;
  onClose: (id: string) => void;
  /** Opens the board of every note, folder by folder. */
  onBoard: () => void;
  /** Opens the graph: folders, notes and pages as boxes and lines. */
  onGraph: () => void;
  /** Opens the folder view. */
  onFiles?: () => void;
  /** A page is in front: Live, Source and Split are for notes, so they step aside. */
  page?: boolean;
}

const MODES: { id: EditorMode; label: string; tip: string }[] = [
  { id: 'live', label: 'Live', tip: 'Written as it will look, like Bear' },
  { id: 'source', label: 'Source', tip: 'Plain Markdown, with line numbers' },
  { id: 'split', label: 'Split', tip: 'Markdown on the left, the finished note on the right, like Joplin' },
];

/**
 * The bar above a note, like a code editor's: a tab for each open note, then Live, Source and Split, and
 * the page options (line numbers, the margin line and its colour, the width).
 */
export function EditorBar({ tabs, active, onOpen, onClose, onBoard, onGraph, onFiles, page = false }: Props) {
  const mode = useEditorMode();
  const strip = useRef<HTMLDivElement>(null);
  // The open tab always scrolls into sight, like a code editor's.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('.np-tab.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active, tabs.length]);
  // A mouse wheel moves along the row of tabs (they only scroll sideways).
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  return (
    <div className="np-bar">
      <div className="np-tabs" role="group" aria-label="Open notes and pages" ref={strip}>
        {tabs.map((t) => (
          // `is-page`, not `page`: `.page` is the class of a whole screen and would stretch the tab.
          <div key={t.id} className={`np-tab ${t.id === active ? 'on' : ''} ${t.page ? 'is-page' : ''}`}>
            <button aria-current={t.id === active ? 'page' : undefined} className="np-tab-name" onClick={() => onOpen(t.id)} onAuxClick={(e) => e.button === 1 && onClose(t.id)} title={t.title}>
              {t.title}
            </button>
            <button className="np-tab-x" onClick={() => onClose(t.id)} aria-label={`Close ${t.title}`} title="Close (middle click)">
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <div className="np-bar-tools">
        {!page && (
        <div className="np-modes" role="group" aria-label="Editor view">
          {MODES.map((m) => (
            <button key={m.id} className={`np-mode ${mode === m.id ? 'on' : ''}`} aria-pressed={mode === m.id} onClick={() => setEditorMode(m.id)} title={m.tip}>
              {m.label}
            </button>
          ))}
        </div>
        )}
        <PageOptions />
        {onFiles && (
          <button className="icon-btn small" onClick={onFiles} aria-label="Folder view" title="Folders: every folder and file as tiles">
            <FolderTree size={16} aria-hidden="true" />
          </button>
        )}
        <button className="icon-btn small" onClick={onBoard} aria-label="Board of all notes" title="Board: every note, folder by folder">
          <LayoutGrid size={16} aria-hidden="true" />
        </button>
        <button className="icon-btn small" onClick={onGraph} aria-label="Graph of all notes" title="Graph: folders, notes and pages as boxes and lines">
          <Waypoints size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Text size, font, paper and sheet, then line numbers, the margin line and its colour, and the width. */
export function PageOptions() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const numbers = useLineNumbers();
  const margin = useMarginLine();
  const color = useMarginColor();
  const wide = useWidePage();
  const ws = useWritingStyle();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const custom = color.startsWith('#') ? color : '#d1495b';
  return (
    <div className="np-opts" ref={box} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button className={`icon-btn small ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label="Page style" title="Page style: text size, paper, A5 or long, lines and grid">
        <SlidersHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="np-opts-pop" role="dialog" aria-label="Page style">
          <div className="np-opt-row np-opt-size">
            <span>Text size</span>
            <button className="icon-btn small" onClick={() => setWritingStyle({ size: ws.size - 1 })} disabled={ws.size <= WRITING_SIZE.min} aria-label="Smaller text">
              A−
            </button>
            <input type="range" min={WRITING_SIZE.min} max={WRITING_SIZE.max} step={1} value={ws.size} onChange={(e) => setWritingStyle({ size: Number(e.target.value) })} aria-label="Text size" aria-valuetext={`${ws.size} pixels`} />
            <button className="icon-btn small" onClick={() => setWritingStyle({ size: ws.size + 1 })} disabled={ws.size >= WRITING_SIZE.max} aria-label="Bigger text">
              A+
            </button>
            <span className="np-opt-val">{ws.size}</span>
          </div>
          <Chips label="Font" options={WRITING_FONTS} value={ws.font} onPick={(font) => setWritingStyle({ font })} />
          <Chips label="Paper" options={WRITING_PAPERS} value={ws.paper} onPick={(paper) => setWritingStyle({ paper })} />
          <Chips label="Sheet" options={WRITING_SHEETS} value={ws.sheet} onPick={(sheet) => setWritingStyle({ sheet })} />
          <hr className="np-opt-rule" />
          <label className="np-opt-row">
            <input type="checkbox" checked={numbers} onChange={(e) => setLineNumbers(e.target.checked)} />
            <span>Line numbers</span>
          </label>
          <label className="np-opt-row">
            <input type="checkbox" checked={margin} onChange={(e) => setMarginLine(e.target.checked)} />
            <span>Margin line</span>
          </label>
          <div className="np-inks" role="radiogroup" aria-label="Margin line colour">
            {MARGIN_INKS.map((ink) => (
              <button key={ink.id} role="radio" aria-checked={color === ink.id} className={`np-ink ${color === ink.id ? 'on' : ''}`} style={{ background: ink.css }} onClick={() => (setMarginColor(ink.id), setMarginLine(true))} aria-label={ink.label} title={ink.label} />
            ))}
            <label className={`np-ink custom ${color.startsWith('#') ? 'on' : ''}`} title="Pick any colour" style={{ background: marginCss(custom) }}>
              <span className="visually-hidden">Pick any colour</span>
              <input type="color" value={custom} onChange={(e) => (setMarginColor(e.target.value), setMarginLine(true))} />
            </label>
          </div>
          <div className="np-opt-row np-opt-width" role="group" aria-label="Page width" hidden={ws.sheet === 'a5'}>
            <span>Width</span>
            <button className={`np-mode ${!wide ? 'on' : ''}`} aria-pressed={!wide} onClick={() => setWidePage(false)}>
              Readable
            </button>
            <button className={`np-mode ${wide ? 'on' : ''}`} aria-pressed={wide} onClick={() => setWidePage(true)}>
              Full
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Chips<T extends string>({ label, options, value, onPick }: { label: string; options: readonly { id: T; label: string; tip?: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="np-opt-row np-opt-width" role="group" aria-label={label}>
      <span>{label}</span>
      {options.map((o) => (
        <button key={o.id} className={`np-mode ${value === o.id ? 'on' : ''}`} aria-pressed={value === o.id} onClick={() => onPick(o.id)} title={o.tip}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
