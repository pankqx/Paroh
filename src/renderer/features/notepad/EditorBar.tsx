import { LayoutGrid, SlidersHorizontal, Waypoints, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MARGIN_INKS, marginCss, setEditorMode, setLineNumbers, setMarginColor, setMarginLine, setWidePage, useEditorMode, useLineNumbers, useMarginColor, useMarginLine, useWidePage, type EditorMode } from './notePrefs';

export interface NoteTab {
  id: string;
  title: string;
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
export function EditorBar({ tabs, active, onOpen, onClose, onBoard, onGraph }: Props) {
  const mode = useEditorMode();
  return (
    <div className="np-bar">
      <div className="np-tabs" role="group" aria-label="Open notes">
        {tabs.map((t) => (
          <div key={t.id} className={`np-tab ${t.id === active ? 'on' : ''}`}>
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
        <div className="np-modes" role="group" aria-label="Editor view">
          {MODES.map((m) => (
            <button key={m.id} className={`np-mode ${mode === m.id ? 'on' : ''}`} aria-pressed={mode === m.id} onClick={() => setEditorMode(m.id)} title={m.tip}>
              {m.label}
            </button>
          ))}
        </div>
        <PageOptions />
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

/** Line numbers, the margin line and its colour, and the width of the page. */
function PageOptions() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const numbers = useLineNumbers();
  const margin = useMarginLine();
  const color = useMarginColor();
  const wide = useWidePage();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const custom = color.startsWith('#') ? color : '#d1495b';
  return (
    <div className="np-opts" ref={box} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button className={`icon-btn small ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label="Page options" title="Page options: line numbers, margin line, width">
        <SlidersHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="np-opts-pop" role="dialog" aria-label="Page options">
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
          <div className="np-opt-row np-opt-width" role="group" aria-label="Page width">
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
