import { ChevronRight, FileText, Folder, Mic, Pin, Plus, Search, Star, Waypoints } from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import { inFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { listTime, noteLabel, snippet } from './format';
import { NOTE_DRAG, PAGE_DRAG } from './NoteFolders';

interface Props {
  /** Switches to the graph of the same notes. */
  onGraph?: () => void;
  items: NoteListItem[] | null;
  pages: PageSummary[] | null;
  folders: string[];
  onOpenNote: (id: string) => void;
  onOpenPage: (id: string) => void;
  onMoveNote: (id: string, folder: string) => void;
  onMovePage?: (id: string, folder: string) => void;
  /** A new note in this folder ('' for none). */
  onNew: (folder: string) => void;
}

/** One card: a note or a page, with the folder it sits in. */
export interface BoardCard {
  kind: 'note' | 'page';
  id: string;
  title: string;
  text: string;
  folder: string;
  at: string;
  pinned: boolean;
  voice: boolean;
  tags: string[];
}

export interface BoardColumn {
  /** The folder a card dropped here goes into; null for a column that only gathers (Pinned, Recent). */
  folder: string | null;
  key: string;
  name: string;
  /** A folder with folders inside, which can be opened as a board of its own. */
  deeper: boolean;
  cards: BoardCard[];
}

const SCOPE_KEY = 'paroh.notes.board.scope';
const RECENT = 6;
const leaf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const byNewest = (a: BoardCard, b: BoardCard) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at);

export function boardCards(items: readonly NoteListItem[], pages: readonly PageSummary[]): BoardCard[] {
  return [
    ...items.filter((n) => !n.archived).map((n): BoardCard => ({ kind: 'note', id: n.id, title: noteLabel(n.title, n.text), text: snippet(n), folder: n.folder ?? '', at: n.updatedAt, pinned: n.pinned, voice: n.spokenSeconds > 0, tags: n.tags })),
    ...pages.filter((p) => !p.trashedAt && !p.template).map((p): BoardCard => ({ kind: 'page', id: p.id, title: p.title.trim() || 'Untitled page', text: p.text.trim().slice(0, 160), folder: p.folder ?? '', at: p.updatedAt, pinned: !!p.favourite, voice: false, tags: [] })),
  ];
}

/**
 * The board, like a Walling wall: one column per folder, holding every note in it and in the folders
 * under it, so deep folders never become a maze. Open a column to see its own folders as columns.
 * At the top level, Pinned and Recent come first and notes outside any folder come last.
 */
export function boardColumns(cards: readonly BoardCard[], folders: readonly string[], scope: string | null, query = ''): BoardColumn[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? cards.filter((c) => words.every((w) => `${c.title}\n${c.text}\n${c.tags.join(' ')}`.toLowerCase().includes(w))) : [...cards];
  const inScope = scope === null ? shown : shown.filter((c) => inFolder(c.folder, scope));
  const depth = scope === null ? 0 : scope.split('/').length;
  // The folders one level below the scope, including ones that exist only because notes sit deeper.
  const children = new Set<string>();
  for (const f of [...folders, ...inScope.map((c) => c.folder)]) {
    if (!f || (scope !== null && !inFolder(f, scope)) || f === scope) continue;
    const parts = f.split('/');
    if (parts.length > depth) children.add(parts.slice(0, depth + 1).join('/'));
  }
  const cols: BoardColumn[] = [];
  if (scope === null) {
    const pinned = inScope.filter((c) => c.pinned).sort(byNewest);
    if (pinned.length) cols.push({ folder: null, key: 'pinned', name: 'Pinned', deeper: false, cards: pinned });
    if (!words.length) cols.push({ folder: null, key: 'recent', name: 'Recent', deeper: false, cards: [...inScope].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT) });
  } else {
    const here = inScope.filter((c) => c.folder === scope).sort(byNewest);
    cols.push({ folder: scope, key: `here:${scope}`, name: `In ${leaf(scope)}`, deeper: false, cards: here });
  }
  for (const f of [...children].sort((a, b) => leaf(a).localeCompare(leaf(b)))) {
    cols.push({ folder: f, key: f, name: leaf(f), deeper: folders.some((x) => x !== f && inFolder(x, f)) || inScope.some((c) => c.folder !== f && inFolder(c.folder, f)), cards: inScope.filter((c) => inFolder(c.folder, f)).sort(byNewest) });
  }
  if (scope === null) cols.push({ folder: '', key: 'loose', name: 'Not in a folder', deeper: false, cards: inScope.filter((c) => !c.folder).sort(byNewest) });
  return cols;
}

/** Opens the board inside a folder next time it shows (the graph's folder boxes use this). */
export function setBoardScope(folder: string | null): void {
  try {
    if (folder) localStorage.setItem(SCOPE_KEY, folder);
    else localStorage.removeItem(SCOPE_KEY);
  } catch {
    // Kept until Paroh closes.
  }
}

function readScope(): string | null {
  try {
    return localStorage.getItem(SCOPE_KEY) || null;
  } catch {
    return null;
  }
}

export function NoteBoard({ onGraph, items, pages, folders, onOpenNote, onOpenPage, onMoveNote, onMovePage, onNew }: Props) {
  const [scope, setScopeState] = useState<string | null>(readScope);
  const [query, setQuery] = useState('');
  const [over, setOver] = useState<string | null>(null);
  const setScope = (s: string | null) => {
    setScopeState(s);
    setBoardScope(s);
  };
  const cards = useMemo(() => boardCards(items ?? [], pages ?? []), [items, pages]);
  // A folder that was removed since: back to the top.
  const live = scope === null || folders.some((f) => inFolder(f, scope)) || cards.some((c) => inFolder(c.folder, scope)) ? scope : null;
  const cols = useMemo(() => boardColumns(cards, folders, live, query), [cards, folders, live, query]);
  const crumbs = live ? live.split('/').map((part, i, all) => ({ name: part, path: all.slice(0, i + 1).join('/') })) : [];

  const dropProps = (col: BoardColumn) =>
    col.folder === null
      ? {}
      : {
          onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes(NOTE_DRAG) && !(onMovePage && e.dataTransfer.types.includes(PAGE_DRAG))) return;
            e.preventDefault();
            setOver(col.key);
          },
          onDragLeave: () => setOver((o) => (o === col.key ? null : o)),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            setOver(null);
            const note = e.dataTransfer.getData(NOTE_DRAG);
            const page = e.dataTransfer.getData(PAGE_DRAG);
            if (note) onMoveNote(note, col.folder ?? '');
            else if (page) onMovePage?.(page, col.folder ?? '');
          },
        };

  return (
    <section className="nb" aria-label="Board">
      <header className="nb-head">
        <nav className="nb-crumbs" aria-label="Where you are">
          <button className={`nb-crumb ${live ? '' : 'on'}`} onClick={() => setScope(null)} aria-current={live ? undefined : 'page'}>
            All notes
          </button>
          {crumbs.map((c) => (
            <span key={c.path} className="nb-crumb-step">
              <ChevronRight size={13} aria-hidden="true" />
              <button className={`nb-crumb ${c.path === live ? 'on' : ''}`} onClick={() => setScope(c.path)} aria-current={c.path === live ? 'page' : undefined}>
                {c.name}
              </button>
            </span>
          ))}
        </nav>
        <label className="nb-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" placeholder="Filter the board…" aria-label="Filter the board" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {onGraph && (
          <button className="btn btn-small" onClick={onGraph}>
            <Waypoints size={14} aria-hidden="true" /> Graph
          </button>
        )}
      </header>
      {items === null ? (
        <p className="nb-empty muted">Opening your notes…</p>
      ) : (
        <div className="nb-cols">
          {cols.map((col) => (
            <div key={col.key} className={`nb-col ${over === col.key ? 'over' : ''} ${col.folder === null ? 'gather' : ''}`} {...dropProps(col)}>
              <div className="nb-col-head">
                {col.folder ? (
                  <button className="nb-col-name" onClick={() => setScope(col.folder)} title={col.deeper ? `Open ${col.name}: its folders become columns` : `Open ${col.name}`}>
                    <Folder size={14} aria-hidden="true" />
                    <span>{col.name}</span>
                    {col.deeper && <ChevronRight size={13} aria-hidden="true" />}
                  </button>
                ) : (
                  <span className="nb-col-name plain">
                    {col.key === 'pinned' ? <Pin size={14} aria-hidden="true" /> : null}
                    <span>{col.name}</span>
                  </span>
                )}
                <span className="nb-col-count">{col.cards.length}</span>
                {col.folder !== null && (
                  <button className="icon-btn small" onClick={() => onNew(col.folder ?? '')} aria-label={`New note in ${col.name}`} title="New note here">
                    <Plus size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <ul className="nb-cards">
                {col.cards.length === 0 && <li className="nb-empty small muted">{col.folder === null ? 'Nothing here yet.' : 'Drop a note here.'}</li>}
                {col.cards.map((c) => (
                  <li key={`${c.kind}-${c.id}`}>
                    <button
                      className="nb-card"
                      onClick={() => (c.kind === 'note' ? onOpenNote(c.id) : onOpenPage(c.id))}
                      draggable={c.kind === 'note' || !!onMovePage}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(c.kind === 'note' ? NOTE_DRAG : PAGE_DRAG, c.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                    >
                      <span className="nb-card-title">{c.title}</span>
                      {c.text && <span className="nb-card-text">{c.text}</span>}
                      <span className="nb-card-meta">
                        <span>{listTime(c.at)}</span>
                        {c.kind === 'page' && (
                          <span className="nb-chip">
                            <FileText size={11} aria-hidden="true" /> Page
                          </span>
                        )}
                        {c.voice && (
                          <span className="nb-chip">
                            <Mic size={11} aria-hidden="true" /> Voice
                          </span>
                        )}
                        {c.pinned && col.key !== 'pinned' && (c.kind === 'page' ? <Star size={11} aria-label="Starred" /> : <Pin size={11} aria-label="Pinned" />)}
                        {/* Where it sits below this column's folder, so nothing deep is lost. */}
                        {c.folder && c.folder !== col.folder && (col.folder === null || col.folder === '' || inFolder(c.folder, col.folder)) && (
                          <span className="nb-chip" title={c.folder}>
                            <Folder size={11} aria-hidden="true" /> {col.folder ? c.folder.slice(col.folder.length + 1) : leaf(c.folder)}
                          </span>
                        )}
                        {c.tags.slice(0, 2).map((t) => (
                          <span key={t} className="nb-chip">
                            #{t}
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
