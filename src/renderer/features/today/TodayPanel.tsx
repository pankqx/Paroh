import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CheckRow } from '../../components/CheckRow';
import { fromEntryDate, toEntryDate } from '../../domain/dates';
import { formatTime } from '../../domain/planner';
import { groupTasks } from '../../domain/tasks';
import { useTasks } from '../../hooks/useTasks';
import { accentOf, monthAt, monthCells } from '../planner/calendarDays';
import { usePlanner } from '../planner/usePlanner';
import { SubtaskCount } from '../todo/Subtasks';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * The Today panel: a slim window down the right of the screen, opened from Paroh's icon in Ubuntu's top
 * bar or with `paroh --today`. The month, the day's plans and the day's tasks, white like the calendar.
 * It reads everything again each time it comes to the front.
 */
export function TodayPanel() {
  const [round, setRound] = useState(0);
  useEffect(() => {
    const again = () => setRound((r) => r + 1);
    window.addEventListener('focus', again);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && void window.paroh.topBar.closeToday();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('focus', again);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return <TodayBody key={round} />;
}

function TodayBody() {
  const today = toEntryDate(new Date());
  const [picked, setPicked] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [draft, setDraft] = useState('');
  const planner = usePlanner();
  const tasks = useTasks();
  const plansOn = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of planner.events) {
      const end = e.end ?? e.start;
      for (let d = e.start, n = 0; d <= end && n < 366; n++) {
        map.set(d, (map.get(d) ?? 0) + 1);
        const next = fromEntryDate(d);
        next.setDate(next.getDate() + 1);
        d = toEntryDate(next);
      }
    }
    return map;
  }, [planner.events]);
  const dayPlans = planner.events.filter((e) => e.start <= picked && (e.end ?? e.start) >= picked).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const g = groupTasks(tasks.tasks, picked);
  const dayTasks = picked === today ? [...g.nudges, ...g.today] : tasks.tasks.filter((t) => !t.done && t.dueDate === picked);
  const doneToday = tasks.tasks.filter((t) => t.done && t.doneDate === picked);
  const d = fromEntryDate(picked);
  const add = async () => {
    if (draft.trim() && (await tasks.create({ text: draft, dueDate: picked }))) setDraft('');
  };

  return (
    <div className="tp">
      <header className="tp-head">
        <div>
          <div className="tp-weekday">{d.toLocaleDateString(undefined, { weekday: 'long' })}</div>
          <h1 className="tp-date">{d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</h1>
        </div>
        <button className="tp-icon" onClick={() => void window.paroh.topBar.closeToday()} aria-label="Close" title="Close (Esc)">
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <section className="tp-month" aria-label="Month" style={{ '--month': accentOf(month) } as CSSProperties}>
        <div className="tp-month-head">
          <button className="tp-icon" onClick={() => setMonth(monthAt(month, -1))} aria-label="Previous month">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="tp-month-name">{fromEntryDate(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
          <button className="tp-icon" onClick={() => setMonth(monthAt(month, 1))} aria-label="Next month">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="tp-grid" role="group" aria-label="Days">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="tp-wd" aria-hidden="true">
              {w}
            </span>
          ))}
          {monthCells(month).map((date, i) =>
            date ? (
              <button key={date} className={`tp-day ${date === today ? 'today' : ''} ${date === picked ? 'picked' : ''}`} onClick={() => setPicked(date)} aria-pressed={date === picked} aria-label={`${fromEntryDate(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${plansOn.get(date) ? `, ${plansOn.get(date)} planned` : ''}`}>
                {Number(date.slice(8))}
                {plansOn.get(date) ? <i className="tp-dot" aria-hidden="true" /> : null}
              </button>
            ) : (
              <span key={`b${i}`} />
            ),
          )}
        </div>
      </section>

      <section className="tp-block" aria-label="Plans">
        <h2 className="tp-title">Plans</h2>
        {dayPlans.length === 0 ? (
          <p className="tp-empty">Nothing planned{picked === today ? ' today' : ''}.</p>
        ) : (
          <ul className="tp-plans">
            {dayPlans.map((e) => (
              <li key={e.id} className={`tp-plan area-${e.area}`}>
                <span className="tp-plan-time">{e.time ? formatTime(e.time) : 'All day'}</span>
                <span className="tp-plan-title">{e.title}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tp-block" aria-label="Tasks">
        <h2 className="tp-title">Tasks</h2>
        <ul className="check-list">
          {dayTasks.map((t) => (
            <CheckRow key={t.id} checked={false} label={t.text} onToggle={() => void tasks.toggle(t.id)}>
              <SubtaskCount task={t} className="tp-steps" />
            </CheckRow>
          ))}
          {doneToday.map((t) => (
            <CheckRow key={t.id} checked label={t.text} onToggle={() => void tasks.toggle(t.id)}>
              <SubtaskCount task={t} className="tp-steps" />
            </CheckRow>
          ))}
        </ul>
        {dayTasks.length + doneToday.length === 0 && <p className="tp-empty">No tasks for this day.</p>}
        <form
          className="tp-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a task for this day" aria-label="New task" />
          <button className="tp-icon" type="submit" aria-label="Add the task" disabled={!draft.trim()}>
            <Plus size={16} aria-hidden="true" />
          </button>
        </form>
        {(tasks.error ?? planner.error) && (
          <p className="error-text small" role="alert">
            {tasks.error ?? planner.error}
          </p>
        )}
      </section>
    </div>
  );
}
