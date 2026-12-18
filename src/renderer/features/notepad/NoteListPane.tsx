import { ChevronRight, FileText, Folder, Hash, Mic, NotebookPen, Pin, Plus, Search, Star } from 'lucide-react';
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { libraryList, tagTree, type LibraryFilter, type TagNode } from './library';
import { listTime, noteLabel, snippet } from './format';
import { NOTE_DRAG, NoteFolders, PAGE_DRAG } from './NoteFolders';

interface Props {
  items: NoteListItem[] | null;
  pages: PageSummary[] | null;
  error: string | null;
  selectedId: string | null;
  selectedPageId: string | null;
  filter: LibraryFilter;
  query: string;
  tag: string | null;
  onFilter: (f: LibraryFilter) => void;
  onQuery: (q: string) => void;
  onTag: (tag: string | null) => void;
  onSelect: (id: string) => void;
  onOpenPage: (id: string) => void;
  onNew: () => void;
  onNewPage: () => void;
  folders: string[];
  folder: string | null;
  onFolder: (folder: string | null) => void;
  onAddFolder: (path: string) => void;
  onRenameFolder: (from: string, to: string) => void;
  onRemoveFolder: (path: string) => void;
  onMoveNote: (id: string, folder: string) => void;
  onMovePage?: (id: string, folder: string) => void;
}

const FILTERS: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'voice', label: 'Voice' },
  { id: 'pages', label: 'Pages' },
  { id: 'archived', label: 'Archived' },
];

function emptyText(query: string, filter: LibraryFilter, folder: string | null, tag: string | null): string {
  if (query) return 'Nothing matches that search.';
  if (tag) return `Nothing is tagged #${tag} here.`;
  if (folder && filter === 'all') return 'This folder is empty. Drag a note or page here, or start a new one.';
  switch (filter) {
    case 'archived':
      return 'Nothing archived.';
    case 'pinned':
      return 'Pin a note, or star a page, to keep it at the top.';
    case 'voice':
      return 'Dictated notes show up here.';
    case 'pages':
      return 'No pages yet. Pages are for longer writing, with headings, tables and links.';
    default:
      return 'Nothing here yet. Start a note, or just talk.';
  }
}

/**
 * The left column of Notes: quick notes and pages in one list, with folders, nested tags (Bear style) and a
 * search that looks through both.
 */
export const NoteListPane = memo(function NoteListPane(props: Props) {
  const { items, pages, error, selectedId, selectedPageId, filter, query, tag, onFilter, onQuery, onTag, onSelect, onOpenPage, onNew, onNewPage, folders, folder, onFolder, onAddFolder, onRenameFolder, onRemoveFolder, onMoveNote, onMovePage } = props;
  const shown = useMemo(() => (items ? libraryList(items, pages ?? [], filter, query, folder, tag) : []), [items, pages, filter, query, folder, tag]);
  const tags = useMemo(() => tagTree(items ?? []), [items]);
  const [menu, setMenu] = useState(false);
  const newBtn = useRef<HTMLButtonElement | null>(null);
  const pick = (run: () => void) => {
    setMenu(false);
    run();
  };

  return (
    <aside className="np-list" aria-label="Notes">
      <div className="np-list-head">
        <h1 className="np-list-title">Notes</h1>
        <div className="np-new-wrap" onKeyDown={(e) => e.key === 'Escape' && menu && (setMenu(false), newBtn.current?.focus())}>
          <button ref={newBtn} className="np-new" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label="New" title="New note or page">
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
          </button>
          {menu && (
            <>
              <button className="np-new-scrim" aria-label="Close" tabIndex={-1} onClick={() => setMenu(false)} />
              <div className="np-new-menu" role="menu" aria-label="New">
                <button role="menuitem" className="np-new-opt" autoFocus onClick={() => pick(onNew)}>
                  <NotebookPen size={16} aria-hidden="true" />
                  <span>
                    <b>Note</b>
                    <small>{folder ? `Quick, typed or spoken, in ${folder.slice(folder.lastIndexOf('/') + 1)}` : 'Quick, typed or spoken (Ctrl+Alt+N)'}</small>
                  </span>
                </button>
                <button role="menuitem" className="np-new-opt" onClick={() => pick(onNewPage)}>
                  <FileText size={16} aria-hidden="true" />
                  <span>
                    <b>Page</b>
                    <small>Longer writing, with tables, links and databases</small>
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <label className="np-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Search notes and pages…" aria-label="Search notes and pages" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
      <NoteFolders folders={folders} items={items} pages={pages} selected={folder} onSelect={onFolder} onAdd={onAddFolder} onRename={onRenameFolder} onRemove={onRemoveFolder} onMoveNote={onMoveNote} onMovePage={onMovePage} />
      {tags.length > 0 && <TagList tags={tags} selected={tag} onSelect={onTag} />}
      <div className="np-filters" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} className={`np-filter ${filter === f.id ? 'on' : ''}`} aria-pressed={filter === f.id} onClick={() => onFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}
      <ul className="np-cards">
        {items === null && !error && <li className="np-empty small muted">Opening your notes…</li>}
        {items !== null && shown.length === 0 && <li className="np-empty small muted">{emptyText(query, filter, folder, tag)}</li>}
        {shown.map((it) =>
          it.kind === 'note' ? (
            <li key={`n-${it.id}`}>
              <NoteCard n={it.note} on={it.id === selectedId} folder={folder} onSelect={onSelect} />
            </li>
          ) : (
            <li key={`p-${it.id}`}>
              <button
                className={`np-card page ${it.id === selectedPageId ? 'on' : ''}`}
                aria-current={it.id === selectedPageId ? 'true' : undefined}
                onClick={() => onOpenPage(it.id)}
                draggable={!!onMovePage}
                onDragStart={(e) => {
                  e.dataTransfer.setData(PAGE_DRAG, it.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
              >
                <span className="np-card-top">
                  <span className="np-card-title">{it.page.title.trim() || 'Untitled page'}</span>
                  <span className="np-card-time">{listTime(it.page.updatedAt)}</span>
                </span>
                {it.page.text.trim() && <span className="np-card-text">{it.page.text.trim().slice(0, 140)}</span>}
                <span className="np-card-meta">
                  <span className="np-chip tint-page">
                    <FileText size={11} aria-hidden="true" /> Page
                  </span>
                  {it.page.folder && it.page.folder !== folder && (
                    <span className="np-chip" title={it.page.folder}>
                      <Folder size={11} aria-hidden="true" /> {it.page.folder.slice(it.page.folder.lastIndexOf('/') + 1)}
                    </span>
                  )}
                  {it.page.favourite && (
                    <span className="np-chip tint-pin">
                      <Star size={11} aria-hidden="true" /> Starred
                    </span>
                  )}
                </span>
              </button>
            </li>
          ),
        )}
      </ul>
    </aside>
  );
});

function NoteCard({ n, on, folder, onSelect }: { n: NoteListItem; on: boolean; folder: string | null; onSelect: (id: string) => void }) {
  return (
    <button
      className={`np-card ${on ? 'on' : ''}`}
      aria-current={on ? 'true' : undefined}
      onClick={() => onSelect(n.id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(NOTE_DRAG, n.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <span className="np-card-top">
        <span className="np-card-title">{noteLabel(n.title, n.text)}</span>
        <span className="np-card-time">{listTime(n.updatedAt)}</span>
      </span>
      {snippet(n) && <span className="np-card-text">{snippet(n)}</span>}
      <span className="np-card-meta">
        {n.folder && n.folder !== folder && (
          <span className="np-chip" title={n.folder}>
            <Folder size={11} aria-hidden="true" /> {n.folder.slice(n.folder.lastIndexOf('/') + 1)}
          </span>
        )}
        {n.pinned && (
          <span className="np-chip tint-pin">
            <Pin size={11} aria-hidden="true" /> Pinned
          </span>
        )}
        {n.spokenSeconds > 0 && (
          <span className="np-chip tint-voice">
            <Mic size={11} aria-hidden="true" /> Voice
          </span>
        )}
        {n.tags.slice(0, 2).map((t) => (
          <span key={t} className="np-chip">
            #{t}
          </span>
        ))}
      </span>
    </button>
  );
}

/** Tags as a tree: `uni/semester 3` sits under `uni`. Picking one shows the notes with it or a tag under it. */
function TagList({ tags, selected, onSelect }: { tags: TagNode[]; selected: string | null; onSelect: (tag: string | null) => void }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(selected ? selected.split('/').map((_, i, a) => a.slice(0, i + 1).join('/')) : []));
  const toggle = (path: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  const rows = (list: TagNode[], depth: number): ReactNode =>
    list.map((t) => (
      <li key={t.path}>
        <div className={`np-tagl-row ${selected === t.path ? 'on' : ''}`} style={{ paddingLeft: depth * 14 }}>
          {t.children.length > 0 ? (
            <button className={`np-folder-twist ${open.has(t.path) ? 'open' : ''}`} onClick={() => toggle(t.path)} aria-label={open.has(t.path) ? `Close #${t.path}` : `Open #${t.path}`} aria-expanded={open.has(t.path)}>
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          ) : (
            <span className="np-folder-twist" aria-hidden="true" />
          )}
          <button className={`np-tagl ${selected === t.path ? 'on' : ''}`} aria-pressed={selected === t.path} onClick={() => onSelect(selected === t.path ? null : t.path)} title={`#${t.path}`}>
            <Hash size={13} aria-hidden="true" />
            <span className="np-folder-name">{t.name}</span>
            <span className="np-folder-count">{t.count}</span>
          </button>
        </div>
        {t.children.length > 0 && open.has(t.path) && <ul className="np-folder-list">{rows(t.children, depth + 1)}</ul>}
      </li>
    ));
  return (
    <nav className="np-folders np-tags" aria-label="Tags">
      <div className="np-folders-head">
        <span className="np-folders-title">Tags</span>
        {selected && (
          <button className="btn btn-ghost btn-small" onClick={() => onSelect(null)}>
            Clear
          </button>
        )}
      </div>
      <ul className="np-folder-list">{rows(tags, 0)}</ul>
    </nav>
  );
}
