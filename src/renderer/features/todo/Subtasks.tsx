import { CheckCheck, ListChecks, Plus, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { SubtaskChange } from '../../../shared/ipc-contract';
import type { Subtask, Task } from '../../../shared/types/Task';
import { stepProgress } from '../../domain/tasks';

/** "2/5" with a thin bar, for a task card's row of chips. Says nothing when the task has no subtasks. */
export function SubtaskChip({ task }: { task: Task }) {
  const p = stepProgress(task);
  if (!p) return null;
  return (
    <span className={`task-chip subtask-chip ${p.done === p.total ? 'all-done' : ''}`}>
      <ListChecks size={12} aria-hidden="true" />
      <span className="visually-hidden">
        {p.done} of {p.total} subtasks done
      </span>
      <span aria-hidden="true">
        {p.done}/{p.total}
      </span>
      <span className="subtask-bar" aria-hidden="true">
        <i style={{ width: `${(p.done / p.total) * 100}%` }} />
      </span>
    </span>
  );
}

/** The same count as a small plain label, for the short task lists on Home and in the Today panel. */
export function SubtaskCount({ task, className = 'subtask-count' }: { task: Task; className?: string }) {
  const p = stepProgress(task);
  if (!p) return null;
  return (
    <span className={className}>
      <span className="visually-hidden">
        {p.done} of {p.total} subtasks done
      </span>
      <span aria-hidden="true">
        {p.done}/{p.total}
      </span>
    </span>
  );
}

interface Props {
  task: Task;
  onChange: (change: SubtaskChange) => Promise<boolean>;
  /** Marks the task itself done, when every subtask is ticked and you say yes. */
  onCompleteTask: () => void;
  /** On a task card: tick only. In the details panel: add, rename, delete and reorder too. */
  compact?: boolean;
}

/**
 * A task's subtasks as a checklist. Ticking the last one never completes the task by itself; a quiet line
 * asks first. Delete needs no confirm: Undo stays for a few seconds instead.
 */
export function SubtaskList({ task, onChange, onCompleteTask, compact }: Props) {
  const steps = task.subtasks ?? [];
  const p = stepProgress(task);
  const [draft, setDraft] = useState('');
  const [undo, setUndo] = useState<{ subtask: Subtask; at: number } | null>(null);
  // "Not yet" holds until the ticks change again: it remembers the count it was said for.
  const [notYetAt, setNotYetAt] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const allDone = !!p && p.done === p.total && !task.done;
  const notYet = !!p && notYetAt === `${p.done}/${p.total}`;

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);

  const focusStep = (id: string | undefined) =>
    requestAnimationFrame(() => {
      const el = id ? listRef.current?.querySelector<HTMLInputElement>(`[data-step="${id}"]`) : null;
      (el ?? addRef.current)?.focus();
    });

  async function add() {
    const text = draft.trim();
    if (text && (await onChange({ kind: 'add', text }))) setDraft('');
  }

  function remove(s: Subtask, at: number) {
    setUndo({ subtask: s, at });
    void onChange({ kind: 'remove', subtaskId: s.id });
  }

  async function move(s: Subtask, to: number) {
    if (to < 0 || to >= steps.length) return;
    if (await onChange({ kind: 'move', subtaskId: s.id, to })) focusStep(s.id);
  }

  if (compact && !steps.length) return null;

  return (
    <div className={`subtasks ${compact ? 'compact' : ''}`}>
      {steps.length > 0 && (
        <ul className="subtask-list" ref={listRef} aria-label={`Subtasks of ${task.text}`}>
          {steps.map((s, i) =>
            compact ? (
              <li key={s.id} className={`subtask ${s.done ? 'done' : ''}`}>
                <label className="subtask-label">
                  <input type="checkbox" checked={s.done} onChange={() => void onChange({ kind: 'toggle', subtaskId: s.id })} />
                  <span className="subtask-text">{s.text}</span>
                </label>
              </li>
            ) : (
              <SubtaskRow
                key={s.id}
                step={s}
                onToggle={() => void onChange({ kind: 'toggle', subtaskId: s.id })}
                onRename={(text) => void onChange({ kind: 'rename', subtaskId: s.id, text })}
                onRemove={(focusBack) => {
                  remove(s, i);
                  if (focusBack) focusStep(steps[i - 1]?.id ?? steps[i + 1]?.id);
                }}
                onMove={(by) => void move(s, i + by)}
                onNext={() => focusStep(steps[i + 1]?.id)}
              />
            ),
          )}
        </ul>
      )}

      {!compact && (
        <form
          className="subtask-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Plus size={15} aria-hidden="true" />
          <input
            ref={addRef}
            className="subtask-input"
            placeholder={steps.length ? 'Add another subtask' : 'Add a subtask'}
            aria-label="Add a subtask"
            value={draft}
            maxLength={300}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Esc clears what you typed first; a second Esc closes the panel as usual.
              if (e.key === 'Escape' && draft) {
                e.stopPropagation();
                setDraft('');
              }
            }}
          />
        </form>
      )}

      {undo && (
        <div className="subtask-undo" role="status">
          <span>Subtask deleted.</span>
          <button
            className="link-btn"
            onClick={() => {
              void onChange({ kind: 'restore', subtask: undo.subtask, at: undo.at });
              setUndo(null);
            }}
          >
            <Undo2 size={13} aria-hidden="true" />
            Undo
          </button>
        </div>
      )}

      {allDone && !notYet && (
        <div className="subtask-all-done" role="status">
          <CheckCheck size={15} aria-hidden="true" />
          <span className="grow">All subtasks done — mark the task done?</span>
          <button className="btn btn-primary btn-small" onClick={onCompleteTask}>
            Mark done
          </button>
          <button className="link-btn" onClick={() => setNotYetAt(p ? `${p.done}/${p.total}` : null)}>
            Not yet
          </button>
        </div>
      )}
    </div>
  );
}

interface RowProps {
  step: Subtask;
  onToggle: () => void;
  onRename: (text: string) => void;
  /** `focusBack` is true when the row went by keyboard, so focus moves to a neighbour. */
  onRemove: (focusBack: boolean) => void;
  onMove: (by: -1 | 1) => void;
  onNext: () => void;
}

/** One editable subtask: tick it, type over it, Alt+↑/↓ to move it, Backspace on an empty line to delete it. */
function SubtaskRow({ step, onToggle, onRename, onRemove, onMove, onNext }: RowProps) {
  // What you are typing; null shows the saved text, so a change from elsewhere shows at once.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? step.text;

  const save = () => {
    const clean = text.trim();
    setDraft(null);
    if (clean && clean !== step.text) onRename(clean);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
      onNext();
    } else if (e.key === 'Escape' && draft !== null) {
      // Esc first puts back what was there; a second Esc closes the panel as usual.
      e.stopPropagation();
      setDraft(null);
    } else if (e.key === 'Backspace' && !text) {
      e.preventDefault();
      onRemove(true);
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      save();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    }
  };

  return (
    <li className={`subtask ${step.done ? 'done' : ''}`}>
      <input type="checkbox" checked={step.done} onChange={onToggle} aria-label={`Done: ${step.text}`} />
      <input
        className="subtask-input"
        data-step={step.id}
        aria-label={`Subtask: ${step.text}`}
        title="Alt+↑ or Alt+↓ moves it"
        value={text}
        maxLength={300}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={onKeyDown}
      />
      <button className="icon-btn small subtask-delete" aria-label={`Delete subtask: ${step.text}`} onClick={() => onRemove(false)}>
        <X size={14} aria-hidden="true" />
      </button>
    </li>
  );
}
