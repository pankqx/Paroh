import { ChevronRight, Folder, FolderOpen, FolderPlus, Inbox, Pencil, Trash2 } from 'lucide-react';
import { memo, useMemo, useState, type DragEvent, type KeyboardEvent } from 'react';
import { inFolder, parentFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';

/** The drag type a note card carries, so a folder only lights up for a note. */
export const NOTE_DRAG = 'application/x-paroh-note';

interface Props {
  folders: string[];
  items: NoteListItem[] | null;
  /** The open folder; null shows every note. */
  selected: string | null;
  onSelect: (folder: string | null) => void;
  onAdd: (path: string) => void;
  onRename: (from: string, to: string) => void;
  onRemove: (path: string) => void;
  onMoveNote: (id: string, folder: string) => void;
}

const leaf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const depth = (path: string) => path.split('/').length - 1;

/** Folders for notes, like the folders of a vault: a tree with counts, new, rename, remove, and notes dropped in. */
export const NoteFolders = memo(function NoteFolders({ folders, items, selected, onSelect, onAdd, onRename, onRemove, onMoveNote }: Props) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const counts = useMemo(() => {
    const live = (items ?? []).filter((n) => !n.archived);
    const map = new Map<string, number>();
    for (const f of folders) map.set(f, live.filter((n) => inFolder(n.folder, f)).length);
    return { all: live.length, map };
  }, [folders, items]);

  const hasKids = (f: string) => folders.some((x) => x !== f && inFolder(x, f));
  const hidden = (f: string) => [...closed].some((c) => c !== f && inFolder(f, c));
  const toggle = (f: string) =>
    setClosed((s) => {
      const next = new Set(s);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  const drop = (folder: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(NOTE_DRAG)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOver(folder);
    },
    onDragLeave: () => setOver((o) => (o === folder ? null : o)),
    onDrop: (e: DragEvent) => {
      const id = e.dataTransfer.getData(NOTE_DRAG);
      setOver(null);
      if (!id) return;
      e.preventDefault();
      onMoveNote(id, folder);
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

  return (
    <nav className="np-folders" aria-label="Folders">
      <div className="np-folders-head">
        <span className="np-folders-title">Folders</span>
        <button className="icon-btn" onClick={() => setAdding(true)} aria-label={selected ? `New folder in ${leaf(selected)}` : 'New folder'} title={selected ? `New folder in ${leaf(selected)}` : 'New folder'}>
          <FolderPlus size={15} aria-hidden="true" />
        </button>
      </div>
      <ul className="np-folder-list">
        <li>
          <button className={`np-folder ${selected === null ? 'on' : ''} ${over === '' ? 'drop' : ''}`} aria-current={selected === null ? 'true' : undefined} onClick={() => onSelect(null)} title="Every note. Drop a note here to take it out of its folder." {...drop('')}>
            <Inbox size={15} aria-hidden="true" />
            <span className="np-folder-name">All notes</span>
            <span className="np-folder-count">{counts.all}</span>
          </button>
        </li>
        {folders.map((f) =>
          hidden(f) ? null : (
            <li key={f} style={{ paddingLeft: depth(f) * 14 }}>
              {renaming === f ? (
                <input className="np-folder-input" defaultValue={leaf(f)} aria-label={`New name for ${leaf(f)}`} autoFocus maxLength={60} onBlur={() => setRenaming(null)} onKeyDown={nameKeys((name) => onRename(f, parentFolder(f) ? `${parentFolder(f)}/${name}` : name), () => setRenaming(null))} />
              ) : (
                <div className={`np-folder-row ${selected === f ? 'on' : ''}`}>
                  {hasKids(f) ? (
                    <button className={`np-folder-twist ${closed.has(f) ? '' : 'open'}`} onClick={() => toggle(f)} aria-label={closed.has(f) ? `Open ${leaf(f)}` : `Close ${leaf(f)}`} aria-expanded={!closed.has(f)}>
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="np-folder-twist" aria-hidden="true" />
                  )}
                  <button className={`np-folder ${selected === f ? 'on' : ''} ${over === f ? 'drop' : ''}`} aria-current={selected === f ? 'true' : undefined} onClick={() => onSelect(f)} onDoubleClick={() => setRenaming(f)} title={f} {...drop(f)}>
                    {selected === f ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />}
                    <span className="np-folder-name">{leaf(f)}</span>
                    <span className="np-folder-count">{counts.map.get(f) || ''}</span>
                  </button>
                  {selected === f && (
                    <span className="np-folder-actions">
                      <button className="icon-btn" onClick={() => setRenaming(f)} aria-label={`Rename ${leaf(f)}`} title="Rename">
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                      <button className="icon-btn" onClick={() => setConfirm(f)} aria-label={`Remove ${leaf(f)}`} title="Remove folder">
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </span>
                  )}
                </div>
              )}
              {confirm === f && (
                <div className="np-folder-confirm" role="alertdialog" aria-label={`Remove ${leaf(f)}`}>
                  <span className="small">Remove this folder? Its notes move up a level. No note is deleted.</span>
                  <span>
                    <button
                      className="btn btn-small btn-danger"
                      onClick={() => {
                        setConfirm(null);
                        onRemove(f);
                      }}
                    >
                      Remove
                    </button>
                    <button className="btn btn-small" onClick={() => setConfirm(null)} autoFocus>
                      Keep
                    </button>
                  </span>
                </div>
              )}
            </li>
          ),
        )}
        {adding && (
          <li style={{ paddingLeft: selected ? (depth(selected) + 1) * 14 : 0 }}>
            <input
              className="np-folder-input"
              placeholder="Folder name"
              aria-label="New folder name"
              autoFocus
              maxLength={60}
              onBlur={() => setAdding(false)}
              onKeyDown={nameKeys((name) => {
                const path = selected ? `${selected}/${name}` : name;
                onAdd(path);
                if (selected) setClosed((s) => new Set([...s].filter((c) => c !== selected)));
              }, () => setAdding(false))}
            />
          </li>
        )}
      </ul>
    </nav>
  );
});
