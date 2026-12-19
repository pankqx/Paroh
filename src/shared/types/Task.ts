export type Recurrence = 'daily' | 'weekdays' | 'weekly';
export type Priority = 'low' | 'medium' | 'high';

/** A note left on a task over time ("called them, waiting to hear back"). */
export interface TaskComment {
  id: string;
  text: string;
  /** ISO timestamp. */
  at: string;
}

/** One small step inside a task. Saved as an indented checklist line under the task in `Tasks.md`. */
export interface Subtask {
  id: string;
  text: string;
  done: boolean;
}

/** Stored as a checklist in `<vault>/Tasks.md` (older versions used `.paroh/tasks.json`). No `dueDate` means Someday. */
export interface Task {
  id: string;
  text: string;
  createdDate: string;
  dueDate?: string;
  done: boolean;
  doneDate?: string;
  recurring?: Recurrence;
  carriedOverFrom?: string;
  stallReflection?: string;
  /** A small explanation of the task, in plain text. */
  notes?: string;
  priority?: Priority;
  comments?: TaskComment[];
  /** Small steps, in order. Ticking them all leaves the task itself open until you mark it done. */
  subtasks?: Subtask[];
}

export type NudgeAction = 'done' | 'moveToday' | 'reflect';
