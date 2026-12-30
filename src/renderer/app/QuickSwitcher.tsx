import { BookOpen, FileText, NotebookPen, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { EntrySummary } from '../../shared/types/Entry';
import { formatLongDate } from '../domain/dates';
import { fuzzyFilter } from '../domain/fuzzy';
import { openNewNote } from '../features/notepad/newNote';
import type { Navigate } from './App';

interface Item {
  id: string;
  kind: 'note' | 'page' | 'day';
  title: string;
  /** Where it lives, shown faintly after the title. */
  where: string;
  at: string;
  open: () => void;
}

const ICON = { note: NotebookPen, page: FileText, day: BookOpen };
const LIMIT = 60;

/**
 * Ctrl+O, like Obsidian's quick switcher: type a few letters of any note, page or journal day and press
 * Enter to open it. With nothing typed it lists what changed most recently.
 */
export function QuickSwitcher({ entries, onClose, onNavigate }: { entries: EntrySummary[]; onClose: () => void; onNavigate: Navigate }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => input.current?.focus(), []);

  useEffect(() => {
    let live = true;
    void Promise.all([window.paroh.notes.list(), window.paroh.pages.list()]).then(([n, p]) => {
      if (!live) return;
      const go = (fn: () => void) => () => (fn(), onClose());
      const notes: Item[] = n.ok
        ? n.value.filter((x) => !x.archived).map((x) => ({ id: `n:${x.id}`, kind: 'note', title: x.title.trim() || 'Untitled note', where: x.folder ?? 'Notes', at: x.updatedAt, open: go(() => onNavigate({ name: 'notepad', id: x.id })) }))
        : [];
      const pages: Item[] = p.ok
        ? p.value.filter((x) => !x.trashedAt && !x.template).map((x) => ({ id: `p:${x.id}`, kind: 'page', title: x.title.trim() || 'Untitled page', where: x.folder ?? 'Pages', at: x.updatedAt, open: go(() => onNavigate({ name: 'pages', id: x.id })) }))
        : [];
      const days: Item[] = entries.map((e) => ({ id: `d:${e.date}`, kind: 'day', title: e.title.trim() || formatLongDate(e.date), where: e.title.trim() ? formatLongDate(e.date) : 'Journal', at: e.date, open: go(() => onNavigate({ name: 'editor', date: e.date })) }));
      setItems([...notes, ...pages, ...days].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)));
    });
    return () => {
      live = false;
    };
  }, [entries, onClose, onNavigate]);

  const results = useMemo(() => fuzzyFilter(query, items, (i) => `${i.title} ${i.where}`).slice(0, LIMIT), [query, items]);
  const rows = results.length;

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const create = () => {
    onClose();
    void openNewNote(onNavigate);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown' || (e.key === 'n' && e.ctrlKey)) {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, rows));
    } else if (e.key === 'ArrowUp' || (e.key === 'p' && e.ctrlKey)) {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active < rows) results[active]?.open();
      else create();
    }
  };

  return (
    <div className="palette-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette switcher" role="dialog" aria-modal="true" aria-label="Open a note or page">
        <div className="palette-head">
          <NotebookPen size={18} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={input}
            className="palette-input"
            placeholder="Type a note, page or day…"
            aria-label="Find a note, page or day"
            role="combobox"
            aria-expanded="true"
            aria-controls="switcher-list"
            aria-activedescendant={`switcher-${active}`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
          />
          <kbd className="kbd" aria-hidden="true">
            Esc
          </kbd>
        </div>
        <ul className="palette-list" id="switcher-list" role="listbox" aria-label="Notes, pages and days" ref={list}>
          {results.map((r, i) => {
            const Icon = ICON[r.kind];
            return (
              <li key={r.id} id={`switcher-${i}`} data-index={i} role="option" aria-selected={i === active} className={`palette-item ${i === active ? 'on' : ''}`} onMouseMove={() => setActive(i)} onClick={r.open}>
                <Icon size={16} className="palette-icon" aria-hidden="true" />
                <span className="switcher-title">{r.title}</span>
                <span className="switcher-where">{r.where}</span>
              </li>
            );
          })}
          <li id={`switcher-${rows}`} data-index={rows} role="option" aria-selected={active === rows} className={`palette-item ${active === rows ? 'on' : ''}`} onMouseMove={() => setActive(rows)} onClick={create}>
            <Plus size={16} className="palette-icon" aria-hidden="true" />
            <span className="switcher-title">New note</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
