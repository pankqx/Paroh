import type { SubtaskChange } from './ipc-contract';
import type { Subtask } from './types/Task';

export const MAX_SUBTASKS = 100;

/** A subtask is one line in Tasks.md, so line breaks and runs of spaces become one space. */
export const subtaskText = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * One change to a task's subtasks, as a new list. The store saves it; the screen uses the same function to
 * show the change at once, before the save comes back. Throws when the subtask is gone.
 */
export function applySubtaskChange(subtasks: readonly Subtask[], change: SubtaskChange, newId: () => string): Subtask[] {
  const list = [...subtasks];
  const at = (subtaskId: string) => {
    const i = list.findIndex((s) => s.id === subtaskId);
    if (i < 0) throw new Error('That subtask no longer exists');
    return i;
  };
  const place = (n: number) => Math.max(0, Math.min(list.length, Math.trunc(n) || 0));
  switch (change.kind) {
    case 'add':
      if (list.length >= MAX_SUBTASKS) throw new Error(`A task can hold up to ${MAX_SUBTASKS} subtasks`);
      list.push({ id: newId(), text: subtaskText(change.text), done: false });
      break;
    case 'toggle': {
      const i = at(change.subtaskId);
      list[i] = { ...list[i], done: !list[i].done };
      break;
    }
    case 'rename': {
      const i = at(change.subtaskId);
      list[i] = { ...list[i], text: subtaskText(change.text) };
      break;
    }
    case 'remove':
      list.splice(at(change.subtaskId), 1);
      break;
    case 'move': {
      const [moved] = list.splice(at(change.subtaskId), 1);
      list.splice(place(change.to), 0, moved);
      break;
    }
    case 'restore': {
      // Undo after a delete: put it back where it was, unless it is already there.
      const s = change.subtask;
      if (!list.some((x) => x.id === s.id)) list.splice(place(change.at), 0, { id: s.id, text: subtaskText(s.text), done: !!s.done });
      break;
    }
  }
  return list;
}
