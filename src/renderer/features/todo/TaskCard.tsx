import { CalendarClock, ChevronDown, ChevronRight, Flag, MessageCircle, Repeat, StickyNote, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SubtaskChange } from '../../../shared/ipc-contract';
import type { Task } from '../../../shared/types/Task';
import { formatShortDate } from '../../domain/dates';
import { deadline } from '../../domain/tasks';
import { SubtaskChip, SubtaskList } from './Subtasks';

interface Props {
  task: Task;
  today: string;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onRemove: () => void;
  /** Ticks a subtask from the card, without opening the details. */
  onSubtask?: (change: SubtaskChange) => Promise<boolean>;
  children?: ReactNode;
}

export const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' } as const;

/**
 * One task: a drawn checkbox, the task, a line of its explanation, and chips for subtasks, deadline, repeat
 * and comments. A task with subtasks can fold them open on the card to tick them there.
 */
export function TaskCard({ task, today, selected, onToggle, onOpen, onRemove, onSubtask, children }: Props) {
  const due = task.dueDate && !task.done ? deadline(task.dueDate, today) : null;
  const comments = task.comments?.length ?? 0;
  const [stepsOpen, setStepsOpen] = useState(false);
  const canFold = !!onSubtask && !!task.subtasks?.length;
  return (
    <li className={`task-card ${task.done ? 'done' : ''} ${selected ? 'selected' : ''} ${task.priority ? `prio-${task.priority}` : ''}`}>
      <input type="checkbox" className="task-check" checked={task.done} onChange={onToggle} aria-label={`${task.done ? 'Reopen' : 'Complete'}: ${task.text}`} />
      <button className="task-main" onClick={onOpen} aria-label={`Open details: ${task.text}`} aria-expanded={selected}>
        <span className="task-title">{task.text}</span>
        {task.notes && (
          <span className="task-notes">
            <StickyNote size={12} aria-hidden="true" />
            {task.notes}
          </span>
        )}
        <span className="task-chips">
          <SubtaskChip task={task} />
          {task.priority && (
            <span className={`task-chip prio prio-${task.priority}`}>
              <Flag size={12} aria-hidden="true" />
              {PRIORITY_LABEL[task.priority]}
            </span>
          )}
          {due && (
            <span className={`task-chip due-${due.tone}`}>
              <CalendarClock size={12} aria-hidden="true" />
              {due.text}
            </span>
          )}
          {task.recurring && (
            <span className="task-chip">
              <Repeat size={12} aria-hidden="true" />
              {task.recurring === 'daily' ? 'Every day' : task.recurring === 'weekdays' ? 'Weekdays' : 'Every week'}
            </span>
          )}
          {comments > 0 && (
            <span className="task-chip">
              <MessageCircle size={12} aria-hidden="true" />
              {comments}
            </span>
          )}
          {task.done && task.doneDate && <span className="task-chip">Done {task.doneDate === today ? 'today' : formatShortDate(task.doneDate)}</span>}
        </span>
      </button>
      {canFold && (
        <button className={`icon-btn task-steps-toggle ${stepsOpen ? 'on' : ''}`} aria-expanded={stepsOpen} aria-label={`Subtasks: ${task.text}`} title={stepsOpen ? 'Hide subtasks' : 'Show subtasks'} onClick={() => setStepsOpen((o) => !o)}>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      <button className="icon-btn task-remove" aria-label={`Delete task: ${task.text}`} onClick={onRemove}>
        <Trash2 size={15} aria-hidden="true" />
      </button>
      <ChevronRight className="task-open-icon" size={16} aria-hidden="true" />
      {canFold && stepsOpen && <SubtaskList compact task={task} onChange={onSubtask} onCompleteTask={onToggle} />}
      {children}
    </li>
  );
}
