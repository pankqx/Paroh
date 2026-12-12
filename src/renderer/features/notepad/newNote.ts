import type { Navigate } from '../../app/App';

/** "New note" from the dock, the command palette or Home: makes the note, then opens it in the Notepad. */
export async function openNewNote(onNavigate: Navigate): Promise<void> {
  const r = await window.paroh.notes.create();
  onNavigate(r.ok ? { name: 'notepad', id: r.value.id } : { name: 'notepad' });
}
