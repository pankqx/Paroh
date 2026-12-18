import { Archive, ArchiveRestore, Check, ChevronDown, Flame, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { addDays, fromEntryDate } from '../../../shared/localDate';
import type { Habit, HabitDay } from '../../../shared/types/Habit';
import { formatLongDate, formatShortDate } from '../../domain/dates';
import { bestStreak, completedDates, computeStreak, isScheduled, keptRate, recentDays } from '../../domain/streak';
import { useHabits } from '../../hooks/useHabits';
import { habitColor } from './habitColor';
import { HabitForm } from './HabitForm';
import { HabitHeatmap } from './HabitHeatmap';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FREQ_LABEL = (h: Habit) => (h.frequency === 'daily' ? 'Every day' : h.frequency === 'weekdays' ? 'Weekdays' : (h.customDays ?? []).map((d) => DAY_NAMES[d]).join(' · '));
const DAY_WORD = {
  done: 'done',
  missed: 'not done',
  off: 'a rest day',
  open: 'not yet',
} as const;

/**
 * Habits, kept simple: one quiet row per habit with a tick, the streak and the last two weeks.
 * The numbers and the half-year of squares wait behind "Details" for when you want them.
 */
export function HabitsPage({ today }: { today: string }) {
  const { habits, history, todayDone, toggle, create, update, setArchived, error, dismissError } = useHabits(today);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const colorOf = (h: Habit) => habitColor(h, habits.indexOf(h));
  const dueToday = active.filter((h) => isScheduled(h, today) || todayDone.has(h.id));
  const doneToday = dueToday.filter((h) => todayDone.has(h.id)).length;
  const showForm = adding || habits.length === 0;

  const row = (h: Habit) => {
    const done = completedDates(h.id, history);
    const streak = computeStreak(h, done, today);
    const color = colorOf(h);
    const checked = todayDone.has(h.id);
    const offToday = !isScheduled(h, today);
    const expanded = open === h.id;
    if (editing === h.id)
      return (
        <li key={h.id} className={`habit-row habit-${color} editing`}>
          <HabitForm initial={h} submitLabel="Save" onSubmit={async (input) => (await update(h.id, input)) && (setEditing(null), true)} onCancel={() => setEditing(null)} />
        </li>
      );
    return (
      <li key={h.id} className={`habit-row habit-${color} ${checked ? 'checked' : ''} ${h.archived ? 'archived' : ''}`}>
        <div className="habit-row-main">
          <label className="habit-tick">
            <input type="checkbox" checked={checked} disabled={h.archived} onChange={() => void toggle(h.id)} aria-label={`${h.name}, done today`} />
            <span className="habit-tick-face" aria-hidden="true">
              <Check size={18} strokeWidth={3} />
            </span>
          </label>
          <div className="habit-card-title">
            <span className="habit-name">{h.name}</span>
            <span className="habit-freq">
              {FREQ_LABEL(h)}
              {offToday && !h.archived && ' · a rest day today'}
            </span>
          </div>
          <ol className="habit-days" aria-label={`${h.name}, the last two weeks`}>
            {recentDays(h, done, today).map(({ date, state }) => (
              <li key={date} className={`habit-day habit-day-${state}`} title={`${formatShortDate(date)}: ${DAY_WORD[state]}`} aria-label={`${formatShortDate(date)}: ${DAY_WORD[state]}`} />
            ))}
          </ol>
          <span className={`habit-streak ${streak > 0 ? 'lit' : ''}`} aria-label={`${streak} day streak`}>
            <Flame size={15} aria-hidden="true" />
            {streak}
          </span>
          <button className="icon-btn small habit-more" aria-expanded={expanded} aria-label={`Details for ${h.name}`} title="Details" onClick={() => setOpen(expanded ? null : h.id)}>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        {expanded && <HabitDetails habit={h} done={done} today={today} onEdit={() => setEditing(h.id)} onArchive={() => void setArchived(h.id, !h.archived)} />}
      </li>
    );
  };

  return (
    <div className="page habits-page">
      <div className="page-head habits-head">
        <div>
          <div className="page-kicker">{formatLongDate(today)}</div>
          <h1 className="page-title">Habits</h1>
          {habits.length > 0 && <p className="todo-sub">{dueToday.length === 0 ? 'Nothing to keep today. Rest is part of it.' : doneToday === dueToday.length ? 'All kept today.' : `${doneToday} of ${dueToday.length} kept today.`}</p>}
        </div>
        <div className="page-head-actions">
          {active.length > 0 && <WeekStrip habits={active} history={history} today={today} />}
          {habits.length > 0 && !adding && (
            <button className="btn btn-primary" onClick={() => setAdding(true)}>
              <Plus size={15} aria-hidden="true" /> New habit
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <HabitForm
          submitLabel="Add habit"
          onSubmit={async (input) => {
            const ok = await create(input);
            if (ok) setAdding(false);
            return ok;
          }}
          onCancel={habits.length > 0 ? () => setAdding(false) : undefined}
          defaultColor={habitColor(
            {
              id: '',
              name: '',
              frequency: 'daily',
              createdAt: today,
              archived: false,
            },
            habits.length,
          )}
        />
      )}
      {error && (
        <div className="banner-error" role="alert">
          {error}{' '}
          <button className="link-btn" onClick={dismissError}>
            Dismiss
          </button>
        </div>
      )}
      {active.length === 0 && <p className="task-empty">{habits.length === 0 ? "Start with one small thing you'd like to do most days." : 'Every habit is archived.'}</p>}
      <ul className="habit-list">{active.map(row)}</ul>
      {active.length > 0 && <p className="habits-note micro muted">Only today can be ticked. Past days stay as an honest record.</p>}
      {archived.length > 0 && (
        <details className="habits-archived">
          <summary>
            Archived <span className="task-count">{archived.length}</span>
          </summary>
          <ul className="habit-list">{archived.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

/** The numbers and the half-year of squares, shown when a habit is opened. */
function HabitDetails({ habit, done, today, onEdit, onArchive }: { habit: Habit; done: Set<string>; today: string; onEdit: () => void; onArchive: () => void }) {
  const best = bestStreak(habit, done, today);
  const rate = Math.round(keptRate(habit, done, today) * 100);
  return (
    <div className="habit-details">
      <dl className="habit-stats">
        <div className="habit-stat">
          <dt className="habit-stat-label">Best run</dt>
          <dd className="habit-stat-value">
            {best} {best === 1 ? 'day' : 'days'}
          </dd>
        </div>
        <div className="habit-stat">
          <dt className="habit-stat-label">Last 30 days</dt>
          <dd className="habit-stat-value">{rate}%</dd>
        </div>
        <div className="habit-stat">
          <dt className="habit-stat-label">Since</dt>
          <dd className="habit-stat-value">{formatShortDate(habit.createdAt)}</dd>
        </div>
      </dl>
      <HabitHeatmap name={habit.name} done={done} scheduled={(d) => isScheduled(habit, d) && d >= habit.createdAt} today={today} weeks={26} />
      <div className="habit-detail-actions">
        {!habit.archived && (
          <button className="btn btn-small" onClick={onEdit}>
            <Pencil size={13} aria-hidden="true" /> Edit
          </button>
        )}
        <button className="btn btn-small" onClick={onArchive}>
          {habit.archived ? <ArchiveRestore size={13} aria-hidden="true" /> : <Archive size={13} aria-hidden="true" />}
          {habit.archived ? 'Restore' : 'Archive'}
        </button>
      </div>
    </div>
  );
}

/** The last seven days, each a dot that fills with how much of that day's habits were kept. */
function WeekStrip({ habits, history, today }: { habits: Habit[]; history: HabitDay[]; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <ol className="week-strip" aria-label="The last seven days">
      {days.map((date) => {
        const kept = new Set(history.find((d) => d.date === date)?.habits ?? []);
        const due = habits.filter((h) => kept.has(h.id) || (isScheduled(h, date) && date >= h.createdAt));
        const share = due.length ? due.filter((h) => kept.has(h.id)).length / due.length : 0;
        const label = fromEntryDate(date).toLocaleDateString(undefined, {
          weekday: 'short',
        });
        return (
          <li key={date} className={`week-day ${date === today ? 'today' : ''}`} aria-label={`${label}: ${Math.round(share * 100)}% kept`}>
            <span className="week-dot" style={{ ['--share' as string]: share }} aria-hidden="true" />
            <span className="week-label" aria-hidden="true">
              {label.slice(0, 2)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
