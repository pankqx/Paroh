import { ArrowUp, ChevronRight, FileText, Folder, FolderPlus, Grid2x2, LayoutGrid, List, Mic, NotebookPen, Pin, Plus, Search, Star, Waypoints } from 'lucide-react';
import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { inFolder, parentFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { listTime } from './format';
import { boardCards, type BoardCard } from './NoteBoard';
import { NOTE_DRAG, PAGE_DRAG } from './NoteFolders';

interface Props {
  items: NoteListItem[] | null;
  pages: PageSummary[] | null;
  folders: string[];
  onOpenNote: (id: string) => void;
  onOpenPage: (id: string) => void;
  onMoveNote: (id: string, folder: string) => void;
  onMovePage: (id: string, folder: string) => void;
  onAddFolder: (path: string) => void;
  /** A new note in this folder ('' for the top level). */
  onNewNote: (folder: string) => void;
  onBoard: () => void;
  onGraph: () => void;
}

export type FilesSort = 'name' | 'recent';
export type FilesLook = 'tiles' | 'list';

const PATH_KEY = 'paroh.notes.files.path';
const SORT_KEY = 'paroh.notes.files.sort';
const LOOK_KEY = 'paroh.notes.files.look';
const leaf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function keep(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Remembered until Paroh closes.
  }
}

export interface FolderTile {
  path: string;
  name: string;
  /** Notes and pages inside, at any depth. */
  count: number;
  /** Folders directly inside. */
  folders: number;
  /** The newest change inside, for sorting by recent. */
  at: string;
}

/**
 * What one folder holds, like a file manager shows it: the folders directly inside, then the notes and
 * pages directly inside. Exported for tests.
 */
export function folderContents(cards: readonly BoardCard[], folders: readonly string[], path: string, sort: FilesSort): { folders: FolderTile[]; files: BoardCard[] } {
  const known = [...new Set([...folders, ...cards.map((c) => c.folder).filter(Boolean)])];
  // A file filed two levels down still shows its folder one level down here.
  const childPaths = new Set<string>();
  for (const f of known) {
    if (path && !inFolder(f, path)) continue;
    if (f === path) continue;
    const rest = path ? f.slice(path.length + 1) : f;
    const first = rest.split('/')[0];
    if (first) childPaths.add(path ? `${path}/${first}` : first);
  }
  const tiles: FolderTile[] = [...childPaths].map((p) => {
    const inside = cards.filter((c) => inFolder(c.folder, p));
    return {
      path: p,
      name: leaf(p),
      count: inside.length,
      folders: known.filter((f) => parentFolder(f) === p).length,
      at: inside.reduce((m, c) => (c.at > m ? c.at : m), ''),
    };
  });
  const files = cards.filter((c) => c.folder === path);
  if (sort === 'name') {
    tiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    files.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.title.localeCompare(b.title, undefined, { numeric: true }));
  } else {
    tiles.sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name));
    files.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at));
  }
  return { folders: tiles, files };
}

/**
 * The folder view: every folder and file as big tiles (or a list), one folder at a time, like a file
 * manager. Double click a folder to go in, use the path at the top to come back, and drag a tile onto a
 * folder (or onto a part of the path) to move it there.
 */
export function NoteFiles({ items, pages, folders, onOpenNote, onOpenPage, onMoveNote, onMovePage, onAddFolder, onNewNote, onBoard, onGraph }: Props) {
  const cards = useMemo(() => boardCards(items ?? [], pages ?? []), [items, pages]);
  const known = useMemo(() => new Set([...folders, ...cards.map((c) => c.folder).filter(Boolean)]), [folders, cards]);
  const [path, setPathState] = useState(() => {
    try {
      return localStorage.getItem(PATH_KEY) ?? '';
    } catch {
      return '';
    }
  });
  // A folder that was renamed or removed elsewhere falls back to the top.
  const here = path && ![...known].some((f) => inFolder(f, path)) ? '' : path;
  const setPath = (p: string) => {
    setPathState(p);
    keep(PATH_KEY, p);
  };
  const [sort, setSortState] = useState<FilesSort>(() => read(SORT_KEY, ['name', 'recent'] as const, 'name'));
  const [look, setLookState] = useState<FilesLook>(() => read(LOOK_KEY, ['tiles', 'list'] as const, 'tiles'));
  const [query, setQuery] = useState('');
  const [over, setOver] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const { folders: tiles, files } = useMemo(() => {
    if (!words.length) return folderContents(cards, folders, here, sort);
    // A search looks in this folder and every folder under it.
    const found = cards.filter((c) => (!here || inFolder(c.folder, here)) && words.every((w) => `${c.title} ${c.text}`.toLowerCase().includes(w)));
    return { folders: [], files: found };
    // words is rebuilt each render from query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, folders, here, sort, query]);

  const crumbs = here ? here.split('/').map((name, i, all) => ({ name, path: all.slice(0, i + 1).join('/') })) : [];

  const dropOn = (target: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(NOTE_DRAG) && !e.dataTransfer.types.includes(PAGE_DRAG)) return;
      e.preventDefault();
      setOver(target);
    },
    onDragLeave: () => setOver((o) => (o === target ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const id = e.dataTransfer.getData(NOTE_DRAG);
      const pageId = e.dataTransfer.getData(PAGE_DRAG);
      if (id) onMoveNote(id, target);
      else if (pageId) onMovePage(pageId, target);
    },
  });
  const open = (c: BoardCard) => (c.kind === 'note' ? onOpenNote(c.id) : onOpenPage(c.id));
  const onTileKey = (e: KeyboardEvent, go: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go();
    } else if (e.key === 'Backspace' && here) {
      e.preventDefault();
      setPath(parentFolder(here));
    }
  };

  const empty = items !== null && tiles.length === 0 && files.length === 0;

  return (
    <div className={`nf ${look}`} aria-label="Folders">
      <div className="nf-bar">
        <button className="icon-btn small" onClick={() => setPath(parentFolder(here))} disabled={!here} aria-label="Up one folder" title="Up one folder (Backspace)">
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <nav className="nf-path" aria-label="Folder path">
          <button className={`nf-crumb ${over === '' ? 'drop' : ''}`} onClick={() => setPath('')} aria-current={here === '' ? 'page' : undefined} {...dropOn('')} title="Drop here to take a note out of its folder">
            All notes
          </button>
          {crumbs.map((c) => (
            <span key={c.path} className="nf-crumb-wrap">
              <ChevronRight size={13} aria-hidden="true" />
              <button className={`nf-crumb ${over === c.path ? 'drop' : ''}`} onClick={() => setPath(c.path)} aria-current={c.path === here ? 'page' : undefined} {...dropOn(c.path)}>
                {c.name}
              </button>
            </span>
          ))}
        </nav>
        <label className="nf-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" placeholder={here ? `Search in ${leaf(here)}` : 'Search all'} aria-label="Search in this folder" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="np-modes" role="group" aria-label="Sort">
          {(['name', 'recent'] as const).map((s) => (
            <button key={s} className={`np-mode ${sort === s ? 'on' : ''}`} aria-pressed={sort === s} onClick={() => (setSortState(s), keep(SORT_KEY, s))}>
              {s === 'name' ? 'A–Z' : 'Recent'}
            </button>
          ))}
        </div>
        <div className="np-modes" role="group" aria-label="Look">
          <button className={`np-mode ${look === 'tiles' ? 'on' : ''}`} aria-pressed={look === 'tiles'} onClick={() => (setLookState('tiles'), keep(LOOK_KEY, 'tiles'))} aria-label="Tiles" title="Tiles">
            <Grid2x2 size={14} aria-hidden="true" />
          </button>
          <button className={`np-mode ${look === 'list' ? 'on' : ''}`} aria-pressed={look === 'list'} onClick={() => (setLookState('list'), keep(LOOK_KEY, 'list'))} aria-label="List" title="List">
            <List size={14} aria-hidden="true" />
          </button>
        </div>
        <button className="btn btn-small" onClick={() => setNaming(true)}>
          <FolderPlus size={14} aria-hidden="true" /> Folder
        </button>
        <button className="btn btn-small btn-primary" onClick={() => onNewNote(here)}>
          <Plus size={14} aria-hidden="true" /> Note
        </button>
        <button className="icon-btn small" onClick={onBoard} aria-label="Board" title="Board: a column per folder">
          <LayoutGrid size={16} aria-hidden="true" />
        </button>
        <button className="icon-btn small" onClick={onGraph} aria-label="Graph" title="Graph: boxes and lines">
          <Waypoints size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="nf-scroll">
        {naming && (
          <input
            className="np-folder-input nf-name"
            placeholder={here ? `New folder in ${leaf(here)}` : 'New folder name'}
            aria-label="New folder name"
            autoFocus
            maxLength={60}
            onBlur={() => setNaming(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const name = e.currentTarget.value.replace(/\//g, ' ').trim();
                if (name) onAddFolder(here ? `${here}/${name}` : name);
                setNaming(false);
              } else if (e.key === 'Escape') setNaming(false);
            }}
          />
        )}
        {empty && <p className="nf-empty muted">{words.length ? 'Nothing matches.' : 'This folder is empty. Start a note here, or drag one in from the list.'}</p>}
        {tiles.length > 0 && (
          <>
            <h3 className="nf-head">Folders</h3>
            <ul className="nf-grid" role="list">
              {tiles.map((t) => (
                <li key={t.path}>
                  <button
                    className={`nf-tile nf-folder ${over === t.path ? 'drop' : ''} ${picked === t.path ? 'picked' : ''}`}
                    onClick={() => setPicked(t.path)}
                    onDoubleClick={() => (setPath(t.path), setPicked(null))}
                    onKeyDown={(e) => onTileKey(e, () => setPath(t.path))}
                    aria-label={`${t.name}, folder, ${t.count} ${t.count === 1 ? 'item' : 'items'}`}
                    title="Double click to open"
                    {...dropOn(t.path)}
                  >
                    <span className="nf-icon folder" aria-hidden="true">
                      <Folder size={look === 'tiles' ? 34 : 16} strokeWidth={1.5} />
                    </span>
                    <span className="nf-name">{t.name}</span>
                    <span className="nf-sub">
                      {t.count} {t.count === 1 ? 'item' : 'items'}
                      {t.folders > 0 ? ` · ${t.folders} ${t.folders === 1 ? 'folder' : 'folders'}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {files.length > 0 && (
          <>
            <h3 className="nf-head">{words.length ? 'Found' : 'Notes and pages'}</h3>
            <ul className="nf-grid" role="list">
              {files.map((c) => {
                const Icon = c.kind === 'page' ? FileText : c.voice ? Mic : NotebookPen;
                return (
                  <li key={`${c.kind}-${c.id}`}>
                    <button
                      className={`nf-tile nf-file ${c.kind}`}
                      onClick={() => open(c)}
                      onKeyDown={(e) => onTileKey(e, () => open(c))}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(c.kind === 'note' ? NOTE_DRAG : PAGE_DRAG, c.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      title={c.title}
                    >
                      <span className={`nf-icon ${c.kind}`} aria-hidden="true">
                        <Icon size={look === 'tiles' ? 22 : 15} strokeWidth={1.6} />
                      </span>
                      <span className="nf-name">
                        {c.title}
                        {c.pinned && (c.kind === 'page' ? <Star size={11} aria-label="Starred" /> : <Pin size={11} aria-label="Pinned" />)}
                      </span>
                      {look === 'tiles' && c.text && <span className="nf-peek">{c.text}</span>}
                      <span className="nf-sub">
                        {c.kind === 'page' ? 'Page' : 'Note'} · {listTime(c.at)}
                        {words.length && c.folder !== here ? ` · ${c.folder || 'top level'}` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
