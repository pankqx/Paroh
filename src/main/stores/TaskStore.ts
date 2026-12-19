import type { VaultFs } from '../../shared/fs/VaultFs';
import type { SubtaskChange, TaskInput } from '../../shared/ipc-contract';
import { toEntryDate } from '../../shared/localDate';
import { nextOccurrence } from '../../shared/recurrence';
import { isEntryDate } from '../../shared/types/Entry';
import { err, ok, type Result } from '../../shared/types/Result';
import type { NudgeAction, Priority, Task } from '../../shared/types/Task';
import { parseTasks, serializeTasks } from '../../shared/listMarkdown';
import { readList, writeList } from '../vault/listFile';

/** Tasks span days and recur, so they get their own file: `Tasks.md` in the vault, a checklist any editor can read. */
export class TaskStore {
  private readonly file;

  constructor(
    private fs: VaultFs,
    private today: () => string = () => toEntryDate(new Date()),
    private now: () => string = () => new Date().toISOString(),
  ) {
    this.file = { path: 'Tasks.md', legacyJson: '.paroh/tasks.json', legacyKey: 'tasks', parse: (text: string) => parseTasks(text, this.today()), serialize: serializeTasks };
  }

  list(): Promise<Result<Task[]>> {
    return attempt(() => this.read());
  }

  async create(input: TaskInput): Promise<Result<Task>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((tasks) => {
      const task: Task = { id: crypto.randomUUID(), text: input.text.trim(), createdDate: this.today(), done: false, ...optional(input) };
      tasks.push(task);
      return task;
    });
  }

  async update(id: string, input: TaskInput): Promise<Result<Task>> {
    const problem = validate(input);
    if (problem) return err(problem);
    return this.write((tasks) => {
      const task = find(tasks, id);
      task.text = input.text.trim();
      if (input.dueDate) task.dueDate = input.dueDate;
      else delete task.dueDate;
      if (input.recurring) task.recurring = input.recurring;
      else delete task.recurring;
      setOptional(task, 'notes', input.notes?.trim() || undefined);
      setOptional(task, 'priority', input.priority);
      return task;
    });
  }

  /** Marking a recurring task done leaves this instance done and schedules the next one (§7 edge cases). */
  toggle(id: string): Promise<Result<Task>> {
    return this.write((tasks) => {
      const task = find(tasks, id);
      if (task.done) {
        task.done = false;
        delete task.doneDate;
        return task;
      }
      task.done = true;
      task.doneDate = this.today();
      if (task.recurring) {
        const from = task.dueDate && task.dueDate > this.today() ? task.dueDate : this.today();
        const due = nextOccurrence(task.recurring, from);
        const exists = tasks.some((t) => !t.done && t.text === task.text && t.recurring === task.recurring && t.dueDate === due);
        if (!exists)
          tasks.push({
            id: crypto.randomUUID(),
            text: task.text,
            createdDate: this.today(),
            dueDate: due,
            done: false,
            recurring: task.recurring,
            ...(task.notes ? { notes: task.notes } : {}),
            ...(task.priority ? { priority: task.priority } : {}),
            // The next one gets the same steps, all unticked.
            ...(task.subtasks?.length ? { subtasks: task.subtasks.map((s) => ({ id: crypto.randomUUID(), text: s.text, done: false })) } : {}),
          });
      }
      return task;
    });
  }

  /** "Did you finish this?" — done, move to today, or a short reflection (which also moves it to today). */
  resolveNudge(id: string, action: NudgeAction, reflection?: string): Promise<Result<Task>> {
    return this.write((tasks) => {
      const task = find(tasks, id);
      const today = this.today();
      if (action === 'done') {
        task.done = true;
        task.doneDate = today;
        return task;
      }
      if (task.dueDate && task.dueDate < today) task.carriedOverFrom ??= task.dueDate;
      task.dueDate = today;
      if (action === 'reflect' && reflection?.trim()) task.stallReflection = reflection.trim().slice(0, 500);
      return task;
    });
  }

  comment(id: string, text: string): Promise<Result<Task>> {
    const clean = text?.trim();
    if (!clean) return Promise.resolve(err('Write a comment first'));
    if (clean.length > 1000) return Promise.resolve(err('Keep a comment under 1000 characters'));
    return this.write((tasks) => {
      const task = find(tasks, id);
      task.comments = [...(task.comments ?? []), { id: crypto.randomUUID(), text: clean, at: this.now() }];
      return task;
    });
  }

  uncomment(id: string, commentId: string): Promise<Result<Task>> {
    return this.write((tasks) => {
      const task = find(tasks, id);
      task.comments = (task.comments ?? []).filter((c) => c.id !== commentId);
      if (!task.comments.length) delete task.comments;
      return task;
    });
  }

  /** Subtasks are small steps; ticking the last one leaves the task open, so the screen can ask first. */
  subtask(id: string, change: SubtaskChange): Promise<Result<Task>> {
    const problem = validateSubtask(change);
    if (problem) return Promise.resolve(err(problem));
    return this.write((tasks) => {
      const task = find(tasks, id);
      const list = [...(task.subtasks ?? [])];
      const at = (subtaskId: string) => {
        const i = list.findIndex((s) => s.id === subtaskId);
        if (i < 0) throw new Error('That step no longer exists');
        return i;
      };
      switch (change.kind) {
        case 'add':
          if (list.length >= MAX_SUBTASKS) throw new Error(`A task can hold up to ${MAX_SUBTASKS} steps`);
          list.push({ id: crypto.randomUUID(), text: oneLine(change.text), done: false });
          break;
        case 'toggle': {
          const i = at(change.subtaskId);
          list[i] = { ...list[i], done: !list[i].done };
          break;
        }
        case 'rename': {
          const i = at(change.subtaskId);
          list[i] = { ...list[i], text: oneLine(change.text) };
          break;
        }
        case 'remove':
          list.splice(at(change.subtaskId), 1);
          break;
        case 'move': {
          const [moved] = list.splice(at(change.subtaskId), 1);
          list.splice(Math.max(0, Math.min(list.length, Math.trunc(change.to))), 0, moved);
          break;
        }
        case 'restore': {
          // Undo after a delete: put it back unless it is already there.
          if (list.some((s) => s.id === change.subtask.id)) break;
          const s = change.subtask;
          list.splice(Math.max(0, Math.min(list.length, Math.trunc(change.at))), 0, { id: s.id, text: oneLine(s.text), done: !!s.done });
          break;
        }
      }
      if (list.length) task.subtasks = list;
      else delete task.subtasks;
      return task;
    });
  }

  remove(id: string): Promise<Result<void>> {
    return this.write((tasks) => {
      tasks.splice(tasks.indexOf(find(tasks, id)), 1);
    });
  }

  private queue: Promise<unknown> = Promise.resolve();

  /** Read-modify-write, one at a time, so two quick clicks can't overwrite each other. */
  private write<T>(change: (tasks: Task[]) => T): Promise<Result<T>> {
    const run = this.queue.then(() =>
      attempt(async () => {
        const tasks = await this.read();
        const result = change(tasks);
        await writeList(this.fs, this.file, tasks);
        return result;
      }),
    );
    this.queue = run;
    return run;
  }

  private read(): Promise<Task[]> {
    return readList(this.fs, this.file);
  }
}

function find(tasks: Task[], id: string): Task {
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new Error('That task no longer exists');
  return task;
}

function validate(input: TaskInput): string | null {
  if (!input.text?.trim()) return 'Write what the task is';
  if (input.text.trim().length > 300) return 'Keep the task under 300 characters';
  if (input.dueDate !== undefined && !isEntryDate(input.dueDate)) return 'That due date is not a real date';
  if (input.recurring && !input.dueDate) return 'A repeating task needs a start date';
  if (input.notes && input.notes.length > 2000) return 'Keep the explanation under 2000 characters';
  if (input.priority && !PRIORITIES.includes(input.priority)) return 'That priority is not one Paroh knows';
  return null;
}

const PRIORITIES: Priority[] = ['low', 'medium', 'high'];
const MAX_SUBTASKS = 100;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

const SUBTASK_KINDS: SubtaskChange['kind'][] = ['add', 'toggle', 'rename', 'remove', 'move', 'restore'];

function validateSubtask(change: SubtaskChange): string | null {
  if (!change || !SUBTASK_KINDS.includes(change.kind)) return 'That change to a step is not one Paroh knows';
  const text = change.kind === 'add' || change.kind === 'rename' ? change.text : change.kind === 'restore' ? change.subtask?.text : null;
  if (text === null) return null;
  if (typeof text !== 'string' || !oneLine(text)) return 'Write what the step is';
  if (oneLine(text).length > 300) return 'Keep a step under 300 characters';
  if (change.kind === 'restore' && !/^[\w-]+$/.test(change.subtask.id ?? '')) return 'That step can’t be put back';
  return null;
}

function optional(input: TaskInput): Partial<Task> {
  return {
    ...(input.dueDate ? { dueDate: input.dueDate } : {}),
    ...(input.recurring ? { recurring: input.recurring } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    ...(input.priority ? { priority: input.priority } : {}),
  };
}

function setOptional<K extends 'notes' | 'priority'>(task: Task, key: K, value: Task[K] | undefined) {
  if (value) task[key] = value;
  else delete task[key];
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}
