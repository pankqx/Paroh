import { Archive, ChevronRight, Ellipsis, FilePlus, FileText, Folder, FolderOpen, FolderPlus, FolderTree, Hash, LayoutGrid, Mic, NotebookPen, Pencil, Pin, PinOff, Plus, Search, Star, Trash2, Waypoints } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { inFolder, parentFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { libraryList, tagTree, type LibraryFilter, type LibraryItem, type TagNode } from './library';
import { noteLabel } from './format';
import { NOTE_DRAG, PAGE_DRAG } from './NoteFolders';

interface Props {
  items: NoteListItem[] | null;
  pages: PageSummary[] | null;
  error: string | null;
  folders: string[];
  selectedId: string | null;
  selectedPageId: string | null;
  /** The folder new notes go into. */
  folder: string | null;
  filter: LibraryFilter;
  query: string;
  tag: string | null;
  /** Which overview is showing in place of the note, if any. */
  overview: 'board' | 'graph' | 'files' | null;
  onFolder: (folder: string | null) => void;
  onFilter: (f: LibraryFilter) => void;
  onQuery: (q: string) => void;
  onTag: (tag: string | null) => void;
  onSelect: (id: string) => void;
  onOpenPage: (id: string) => void;
  onNew: () => void;
  onNewPage: () => void;
  onBoard: () => void;
  onGraph: () => void;
  /** Opens the folder view: folders and files as big tiles, like a file manager. */
  onFiles: () => void;
  /** Deletes a note for good (asked first here). */
  onDeleteNote: (id: string) => void;
  /** Moves a page to the trash, where it can come back from. */
  onTrashPage: (id: string) => void;
  onPinNote: (id: string, on: boolean) => void;
  /** Opens the trash of deleted pages. */
  onOpenTrash: () => void;
  onAddFolder: (path: string) => void;
  onRenameFolder: (from: string, to: string) => void;
  onRemoveFolder: (path: string) => void;
  onMoveNote: (id: string, folder: string) => void;
  onMovePage?: (id: string, folder: string) => void;
}

const OPEN_KEY = 'paroh.notes.explorer.open';
const leaf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

function readOpen(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/** A row of the tree: a folder, a note or a page, at its depth. */
type Row = { kind: 'folder'; path: string; depth: number; count: number } | { kind: 'item'; item: LibraryItem; depth: number };

/**
 * Notes as a code editor's explorer: folders fold away, notes and pages sit inside them, and only the
 * folders you open stay open (remembered). Pinned notes sit on top, notes outside any folder at the end.
 * A search or a tag shows one flat list of what matches. The board is one click away for the wide view.
 */
export const NoteExplorer = memo(function NoteExplorer(p: Props) {
  const { items, pages, error, folders, selectedId, selectedPageId, folder, filter, query, tag, overview } = p;
  const [open, setOpenState] = useState<Set<string>>(readOpen);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [menu, setMenu] = useState<RowMenuState | null>(null);
  const setOpen = (next: Set<string>) => {
    setOpenState(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    } catch {
      // Remembered until Paroh closes.
    }
  };
  const toggle = (f: string) => {
    const next = new Set(open);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    setOpen(next);
  };

  const all = useMemo(() => (items ? libraryList(items, pages ?? [], 'all', '', null, null) : []), [items, pages]);
  const flat = query.trim() !== '' || tag !== null || filter !== 'all';
  const found = useMemo(() => (flat && items ? libraryList(items, pages ?? [], filter, query, null, tag) : []), [flat, items, pages, filter, query, tag]);
  const tags = useMemo(() => tagTree(items ?? []), [items]);
  const pinned = all.filter((it) => it.pinned);

  // The open note's folders open by themselves, so it is never hidden in a closed one.
  const current = all.find((it) => (it.kind === 'note' ? it.id === selectedId : it.id === selectedPageId));
  const curFolder = current ? folderOf(current) : '';
  const isOpen = (f: string) => open.has(f) || (curFolder !== '' && inFolder(curFolder, f));

  const rows = useMemo(() => {
    const out: Row[] = [];
    const known = [...new Set([...folders, ...all.map(folderOf).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
    const walk = (parent: string, depth: number) => {
      for (const f of known.filter((x) => parentFolder(x) === parent)) {
        out.push({ kind: 'folder', path: f, depth, count: all.filter((it) => inFolder(folderOf(it), f)).length });
        if (!isOpen(f)) continue;
        walk(f, depth + 1);
        for (const it of all.filter((x) => folderOf(x) === f && !x.pinned)) out.push({ kind: 'item', item: it, depth: depth + 1 });
      }
    };
    walk('', 0);
    for (const it of all.filter((x) => !folderOf(x) && !x.pinned)) out.push({ kind: 'item', item: it, depth: 0 });
    return out;
    // isOpen reads `open` and the current folder, which are in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folders, all, open, curFolder]);

  const drop = (target: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(NOTE_DRAG) && !(p.onMovePage && e.dataTransfer.types.includes(PAGE_DRAG))) return;
      e.preventDefault();
      setOver(target);
    },
    onDragLeave: () => setOver((o) => (o === target ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const id = e.dataTransfer.getData(NOTE_DRAG);
      const pageId = e.dataTransfer.getData(PAGE_DRAG);
      if (id) p.onMoveNote(id, target);
      else if (pageId) p.onMovePage?.(pageId, target);
    },
  });

  const nameKeys = (commit: (name: string) => void, cancel: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const name = e.currentTarget.value.replace(/\//g, ' ').trim();
      if (name) commit(name);
      cancel();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  };

  const itemRow = (it: LibraryItem, depth: number, key: string): ReactNode => {
    const on = it.kind === 'note' ? it.id === selectedId : it.id === selectedPageId;
    const title = it.kind === 'note' ? noteLabel(it.note.title, it.note.text) : it.page.title.trim() || 'Untitled page';
    const Icon = it.kind === 'page' ? FileText : it.note.spokenSeconds > 0 ? Mic : NotebookPen;
    const openMenu = (e: ReactMouseEvent, at?: DOMRect) => {
      e.preventDefault();
      e.stopPropagation();
      setMenu({ kind: it.kind, id: it.id, title, pinned: it.pinned, x: at ? at.right : e.clientX, y: at ? at.bottom : e.clientY, confirm: false });
    };
    return (
      <li key={key} className="nx-item-li" onContextMenu={(e) => openMenu(e)}>
        <button
          className={`nx-row nx-item ${on ? 'on' : ''}`}
          style={{ paddingLeft: 10 + depth * 14 }}
          aria-current={on ? 'true' : undefined}
          onClick={() => (it.kind === 'note' ? p.onSelect(it.id) : p.onOpenPage(it.id))}
          draggable={it.kind === 'note' || !!p.onMovePage}
          onDragStart={(e) => {
            e.dataTransfer.setData(it.kind === 'note' ? NOTE_DRAG : PAGE_DRAG, it.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          title={title}
        >
          <Icon size={14} aria-hidden="true" className="nx-ico" />
          <span className="nx-name">{title}</span>
          {it.pinned && (it.kind === 'page' ? <Star size={12} aria-label="Starred" className="nx-ico" /> : <Pin size={12} aria-label="Pinned" className="nx-ico" />)}
        </button>
        <button className="icon-btn small nx-more" aria-label={`More for ${title}`} aria-haspopup="menu" title="Pin, delete" onClick={(e) => openMenu(e, e.currentTarget.getBoundingClientRect())}>
          <Ellipsis size={14} aria-hidden="true" />
        </button>
      </li>
    );
  };

  return (
    <aside className="np-list nx" aria-label="Notes">
      <div className="nx-head">
        <span className="nx-title">Notes</span>
        <span className="nx-head-tools">
          <NewMenu
            open={newOpen}
            setOpen={setNewOpen}
            where={folder ? leaf(folder) : null}
            onNote={p.onNew}
            onPage={p.onNewPage}
            onFolder={() => setAdding(true)}
          />
        </span>
      </div>
      <label className="nx-search">
        <Search size={14} aria-hidden="true" />
        <input type="search" placeholder="Search notes and pages" aria-label="Search notes and pages" value={query} onChange={(e) => p.onQuery(e.target.value)} />
      </label>
      <div className="nx-views">
        <button className={`nx-row nx-board ${overview === 'board' ? 'on' : ''}`} onClick={p.onBoard} aria-pressed={overview === 'board'} title="Every note as cards, a column per folder">
          <LayoutGrid size={14} aria-hidden="true" className="nx-ico" />
          <span className="nx-name">Board</span>
        </button>
        <button className={`nx-row nx-board ${overview === 'graph' ? 'on' : ''}`} onClick={p.onGraph} aria-pressed={overview === 'graph'} title="Folders, notes and pages as boxes joined by lines">
          <Waypoints size={14} aria-hidden="true" className="nx-ico" />
          <span className="nx-name">Graph</span>
        </button>
        <button className={`nx-row nx-board ${overview === 'files' ? 'on' : ''}`} onClick={p.onFiles} aria-pressed={overview === 'files'} title="Folders and files as big tiles, like a file manager">
          <FolderTree size={14} aria-hidden="true" className="nx-ico" />
          <span className="nx-name">Folders</span>
        </button>
      </div>
      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}

      {flat ? (
        <div className="nx-section">
          <div className="nx-section-head">
            <span>{filter === 'archived' ? 'Archived' : tag ? `#${tag}` : 'Found'}</span>
            <button className="link-btn small" onClick={() => (p.onQuery(''), p.onTag(null), p.onFilter('all'))}>
              Back to folders
            </button>
          </div>
          <ul className="nx-list">
            {found.length === 0 && <li className="nx-empty small muted">{filter === 'archived' ? 'Nothing archived.' : 'Nothing matches.'}</li>}
            {found.map((it) => itemRow(it, 0, `${it.kind}-${it.id}`))}
          </ul>
        </div>
      ) : (
        <div className="nx-scroll">
          {pinned.length > 0 && (
            <div className="nx-section">
              <div className="nx-section-head">
                <span>Pinned</span>
              </div>
              <ul className="nx-list">{pinned.map((it) => itemRow(it, 0, `pin-${it.kind}-${it.id}`))}</ul>
            </div>
          )}
          <div className="nx-section">
            <div className={`nx-section-head ${over === '' ? 'drop' : ''}`} {...drop('')} title="Drop a note here to take it out of its folder">
              <span>Folders</span>
            </div>
            {items === null && !error && <p className="nx-empty small muted">Opening your notes…</p>}
            {items !== null && rows.length === 0 && <p className="nx-empty small muted">Nothing here yet. Start a note, or just talk.</p>}
            <ul className="nx-list">
              {rows.map((r) => {
                if (r.kind === 'item') return itemRow(r.item, r.depth, `${r.item.kind}-${r.item.id}`);
                const f = r.path;
                const opened = isOpen(f);
                return (
                  <li key={`f-${f}`}>
                    {renaming === f ? (
                      <input className="np-folder-input" style={{ marginLeft: 10 + r.depth * 14 }} defaultValue={leaf(f)} aria-label={`New name for ${leaf(f)}`} autoFocus maxLength={60} onBlur={() => setRenaming(null)} onKeyDown={nameKeys((name) => p.onRenameFolder(f, parentFolder(f) ? `${parentFolder(f)}/${name}` : name), () => setRenaming(null))} />
                    ) : (
                      <div className={`nx-folder ${folder === f ? 'picked' : ''} ${over === f ? 'drop' : ''}`} {...drop(f)}>
                        <button
                          className="nx-row"
                          style={{ paddingLeft: 4 + r.depth * 14 }}
                          aria-expanded={opened}
                          onClick={() => {
                            toggle(f);
                            p.onFolder(f);
                          }}
                          onDoubleClick={() => setRenaming(f)}
                          title={f}
                        >
                          <ChevronRight size={13} aria-hidden="true" className={`nx-twist ${opened ? 'open' : ''}`} />
                          {opened ? <FolderOpen size={14} aria-hidden="true" className="nx-ico" /> : <Folder size={14} aria-hidden="true" className="nx-ico" />}
                          <span className="nx-name">{leaf(f)}</span>
                          <span className="nx-count">{r.count || ''}</span>
                        </button>
                        <span className="nx-folder-tools">
                          <button className="icon-btn small" onClick={() => setRenaming(f)} aria-label={`Rename ${leaf(f)}`} title="Rename">
                            <Pencil size={12} aria-hidden="true" />
                          </button>
                          <button className="icon-btn small" onClick={() => setConfirm(f)} aria-label={`Remove ${leaf(f)}`} title="Remove folder">
                            <Trash2 size={12} aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                    )}
                    {confirm === f && (
                      <div className="np-folder-confirm" role="alertdialog" aria-label={`Remove ${leaf(f)}`}>
                        <span className="small">Remove this folder? Its notes and pages move up a level. Nothing is deleted.</span>
                        <span>
                          <button className="btn btn-small btn-danger" onClick={() => (setConfirm(null), p.onRemoveFolder(f))}>
                            Remove
                          </button>
                          <button className="btn btn-small" onClick={() => setConfirm(null)} autoFocus>
                            Keep
                          </button>
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
              {adding && (
                <li>
                  <input
                    className="np-folder-input"
                    placeholder={folder ? `Folder in ${leaf(folder)}` : 'Folder name'}
                    aria-label="New folder name"
                    autoFocus
                    maxLength={60}
                    onBlur={() => setAdding(false)}
                    onKeyDown={nameKeys((name) => {
                      p.onAddFolder(folder ? `${folder}/${name}` : name);
                      if (folder) setOpen(new Set([...open, folder]));
                    }, () => setAdding(false))}
                  />
                </li>
              )}
            </ul>
          </div>
          {tags.length > 0 && (
            <div className="nx-section">
              <button className="nx-section-head nx-fold" aria-expanded={tagsOpen} onClick={() => setTagsOpen((o) => !o)}>
                <ChevronRight size={13} aria-hidden="true" className={`nx-twist ${tagsOpen ? 'open' : ''}`} />
                <span>Tags</span>
              </button>
              {tagsOpen && <ul className="nx-list">{tagRows(tags, 0, p.onTag)}</ul>}
            </div>
          )}
          <button className="nx-row nx-archived" onClick={() => p.onFilter('archived')}>
            <Archive size={14} aria-hidden="true" className="nx-ico" />
            <span className="nx-name">Archived</span>
          </button>
          <button className="nx-row nx-archived" onClick={p.onOpenTrash} title="Deleted pages, which can come back">
            <Trash2 size={14} aria-hidden="true" className="nx-ico" />
            <span className="nx-name">Trash</span>
            <span className="nx-count">{pages?.filter((x) => x.trashedAt).length || ''}</span>
          </button>
        </div>
      )}
      {menu && (
        <RowMenu
          state={menu}
          onClose={() => setMenu(null)}
          onConfirm={() => setMenu({ ...menu, confirm: true })}
          onOpen={() => (menu.kind === 'note' ? p.onSelect(menu.id) : p.onOpenPage(menu.id))}
          onPin={() => p.onPinNote(menu.id, !menu.pinned)}
          onDelete={() => (menu.kind === 'note' ? p.onDeleteNote(menu.id) : p.onTrashPage(menu.id))}
        />
      )}
    </aside>
  );
});

function folderOf(it: LibraryItem): string {
  return (it.kind === 'note' ? it.note.folder : it.page.folder) ?? '';
}

function tagRows(tags: TagNode[], depth: number, onTag: (tag: string) => void): ReactNode {
  return tags.map((t) => (
    <li key={t.path}>
      <button className="nx-row" style={{ paddingLeft: 10 + depth * 14 }} onClick={() => onTag(t.path)} title={`#${t.path}`}>
        <Hash size={13} aria-hidden="true" className="nx-ico" />
        <span className="nx-name">{t.name}</span>
        <span className="nx-count">{t.count}</span>
      </button>
      {t.children.length > 0 && <ul className="nx-list">{tagRows(t.children, depth + 1, onTag)}</ul>}
    </li>
  ));
}

interface RowMenuState {
  kind: 'note' | 'page';
  id: string;
  title: string;
  pinned: boolean;
  x: number;
  y: number;
  /** A note is deleted for good, so the menu asks once more first. */
  confirm: boolean;
}

/** The menu on a note or page row (right click, or the … button): open, pin, delete. */
function RowMenu({ state, onClose, onConfirm, onOpen, onPin, onDelete }: { state: RowMenuState; onClose: () => void; onConfirm: () => void; onOpen: () => void; onPin: () => void; onDelete: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && onClose();
    const key = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    box.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, [onClose]);
  // Kept inside the window.
  const left = Math.min(state.x, window.innerWidth - 240);
  const top = Math.min(state.y, window.innerHeight - 170);
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <div ref={box} className="nx-menu" role="menu" aria-label={`Actions for ${state.title}`} style={{ left, top }}>
      {state.confirm ? (
        <div className="nx-menu-confirm" role="alertdialog" aria-label="Delete this note">
          <span className="small">Delete “{state.title}”, its photos and its earlier versions for good?</span>
          <span>
            <button className="btn btn-small btn-danger" onClick={run(onDelete)}>
              Delete
            </button>
            <button className="btn btn-small" onClick={onClose}>
              Keep it
            </button>
          </span>
        </div>
      ) : (
        <>
          <button role="menuitem" onClick={run(onOpen)}>
            {state.kind === 'page' ? <FileText size={14} aria-hidden="true" /> : <NotebookPen size={14} aria-hidden="true" />} Open
          </button>
          {state.kind === 'note' && (
            <button role="menuitem" onClick={run(onPin)}>
              {state.pinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />} {state.pinned ? 'Unpin' : 'Pin to the top'}
            </button>
          )}
          {state.kind === 'note' ? (
            <button role="menuitem" className="danger" onClick={onConfirm}>
              <Trash2 size={14} aria-hidden="true" /> Delete note…
            </button>
          ) : (
            <button role="menuitem" className="danger" onClick={run(onDelete)} title="It stays in the Trash and can come back">
              <Trash2 size={14} aria-hidden="true" /> Move page to the trash
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** One New button: a quick note, a page for longer writing, or a folder. */
function NewMenu({ open, setOpen, where, onNote, onPage, onFolder }: { open: boolean; setOpen: (o: boolean) => void; where: string | null; onNote: () => void; onPage: () => void; onFolder: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open, setOpen]);
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div className="nx-new" ref={box} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button className="btn btn-small nx-new-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={where ? `New, in ${where}` : 'New note, page or folder'}>
        <Plus size={14} aria-hidden="true" /> New
      </button>
      {open && (
        <div className="nx-menu nx-new-menu" role="menu" aria-label="New">
          <button role="menuitem" onClick={run(onNote)} autoFocus>
            <NotebookPen size={14} aria-hidden="true" />
            <span>
              Note<small>Quick writing or talking</small>
            </span>
          </button>
          <button role="menuitem" onClick={run(onPage)}>
            <FilePlus size={14} aria-hidden="true" />
            <span>
              Page<small>Tables, diagrams, boards, links</small>
            </span>
          </button>
          <button role="menuitem" onClick={run(onFolder)}>
            <FolderPlus size={14} aria-hidden="true" />
            <span>
              Folder<small>{where ? `Inside ${where}` : 'At the top level'}</small>
            </span>
          </button>
          {where && <p className="nx-new-where small muted">New notes and pages go into {where}.</p>}
        </div>
      )}
    </div>
  );
}
