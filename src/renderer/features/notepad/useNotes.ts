import { useCallback, useEffect, useState } from 'react';
import { inFolder, plainText, wordCount } from '../../../shared/noteBlocks';
import type { Note, NoteListItem } from '../../../shared/types/Note';

/** The Notepad's list, kept fresh when another window (the quick note) adds or changes a note. */
export function useNotes() {
  const [items, setItems] = useState<NoteListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>([]);

  const reloadFolders = useCallback(async () => {
    const r = await window.paroh.notes.folders?.();
    if (r?.ok) setFolders(r.value);
  }, []);

  const reload = useCallback(async () => {
    const r = await window.paroh.notes.list();
    if (r.ok) {
      setItems(r.value);
      setError(null);
    } else setError(r.error);
    void reloadFolders();
  }, [reloadFolders]);

  useEffect(() => {
    let live = true;
    void window.paroh.notes.list().then((r) => {
      if (!live) return;
      if (r.ok) setItems(r.value);
      else setError(r.error);
    });
    void window.paroh.notes.folders?.().then((r) => {
      if (live && r?.ok) setFolders(r.value);
    });
    const off = window.paroh.notes.onChanged?.(() => void reload());
    return () => {
      live = false;
      off?.();
    };
  }, [reload]);

  /** Puts a saved note's new state into the list without reading every file again. */
  const patch = useCallback((note: Note) => {
    setItems((list) => {
      const item = toListItem(note);
      const rest = (list ?? []).filter((n) => n.id !== note.id);
      return [item, ...rest].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }, []);

  const drop = useCallback((id: string) => setItems((list) => (list ?? []).filter((n) => n.id !== id)), []);

  return { items, error, folders, setFolders, reload, patch, drop };
}

export function toListItem(note: Note): NoteListItem {
  return {
    id: note.id,
    title: note.title,
    text: plainText(note.blocks),
    tags: note.tags,
    ...(note.folder ? { folder: note.folder } : {}),
    pinned: note.pinned,
    archived: note.archived,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    spokenSeconds: note.spokenSeconds,
    words: wordCount(note.blocks),
  };
}

export type NoteFilter = 'all' | 'pinned' | 'voice' | 'archived';

/**
 * The list as shown: the open folder (and the folders inside it), the filter, then every search word somewhere
 * in the title, text or tags; pinned first. A search looks in every folder, so a note is never lost in one.
 */
export function filterNotes(items: readonly NoteListItem[], filter: NoteFilter, query: string, folder: string | null = null): NoteListItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter((n) => folder === null || words.length > 0 || inFolder(n.folder, folder))
    .filter((n) => (filter === 'archived' ? n.archived : !n.archived))
    .filter((n) => (filter === 'pinned' ? n.pinned : filter === 'voice' ? n.spokenSeconds > 0 : true))
    .filter((n) => {
      if (!words.length) return true;
      const hay = `${n.title}\n${n.text}\n${n.tags.join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}
