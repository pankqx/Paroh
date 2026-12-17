import { Folder, Mic, Pin, Plus, Search } from 'lucide-react';
import { memo } from 'react';
import type { NoteListItem } from '../../../shared/types/Note';
import { filterNotes, type NoteFilter } from './useNotes';
import { listTime, noteLabel, snippet } from './format';
import { NOTE_DRAG, NoteFolders } from './NoteFolders';

interface Props {
  items: NoteListItem[] | null;
  error: string | null;
  selectedId: string | null;
  filter: NoteFilter;
  query: string;
  onFilter: (f: NoteFilter) => void;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  folders: string[];
  folder: string | null;
  onFolder: (folder: string | null) => void;
  onAddFolder: (path: string) => void;
  onRenameFolder: (from: string, to: string) => void;
  onRemoveFolder: (path: string) => void;
  onMoveNote: (id: string, folder: string) => void;
}

const FILTERS: { id: NoteFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'voice', label: 'Voice' },
  { id: 'archived', label: 'Archived' },
];

/** The Notepad's left column: new, search, four filters, and every note as a small card. */
export const NoteListPane = memo(function NoteListPane({ items, error, selectedId, filter, query, onFilter, onQuery, onSelect, onNew, folders, folder, onFolder, onAddFolder, onRenameFolder, onRemoveFolder, onMoveNote }: Props) {
  const shown = items ? filterNotes(items, filter, query, folder) : [];
  return (
    <aside className="np-list" aria-label="Notes">
      <div className="np-list-head">
        <h1 className="np-list-title">Notepad</h1>
        <button className="np-new" onClick={onNew} aria-label={folder ? `New note in ${folder}` : 'New note'} title={folder ? `New note in ${folder}` : 'New note (Ctrl+Alt+N anywhere)'}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <label className="np-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Search your notes…" aria-label="Search notes" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
      <NoteFolders folders={folders} items={items} selected={folder} onSelect={onFolder} onAdd={onAddFolder} onRename={onRenameFolder} onRemove={onRemoveFolder} onMoveNote={onMoveNote} />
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
        {items !== null && shown.length === 0 && (
          <li className="np-empty small muted">{query ? 'Nothing matches that search.' : folder && filter === 'all' ? 'This folder is empty. Drag a note here, or start a new one.' : filter === 'archived' ? 'Nothing archived.' : filter === 'pinned' ? 'Pin a note to keep it at the top.' : filter === 'voice' ? 'Dictated notes show up here.' : 'No notes yet. Start one, or just talk.'}</li>
        )}
        {shown.map((n) => (
          <li key={n.id}>
            <button
              className={`np-card ${n.id === selectedId ? 'on' : ''}`}
              aria-current={n.id === selectedId ? 'true' : undefined}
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
          </li>
        ))}
      </ul>
    </aside>
  );
});
