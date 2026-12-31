import { Check, ChevronDown, ChevronLeft, ChevronRight, NotebookPen, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';
import type { EntrySummary } from '../../../shared/types/Entry';
import type { Habit } from '../../../shared/types/Habit';
import type { PlanEvent } from '../../../shared/types/Planner';
import { MOOD_EMOJI } from '../../components/MoodSelector';
import { fromEntryDate } from '../../domain/dates';
import { formatTime } from '../../domain/planner';
import { useHabits } from '../../hooks/useHabits';
import { useTasks } from '../../hooks/useTasks';
import { habitColor } from '../habits/habitColor';
import { AREAS } from './areas';
import { SHOW_ALL, SHOW_DEFAULT, SHOW_NONE, accentOf, dayIndex, monthAt, monthCells, monthDays, parseShow, type CalendarShow, type DayItems } from './calendarDays';
import { PlanDialog } from './PlanDialog';
import { usePlanner } from './usePlanner';
import { YearView } from './YearView';
import { YearRail } from './YearRail';
import { useFocusMode, usePanel } from '../../app/panels';
import { useMediaQuery } from '../../hooks/useMediaQuery';

type Mode = 'month' | 'agenda' | 'year';

const MODE_KEY = 'paroh.calendar.mode';
const SHOW_KEY = 'paroh.calendar.show';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHOW_OPTIONS: [keyof CalendarShow, string][] = [
  ['plans', 'Plans'],
  ['tasks', 'Tasks with a date'],
  ['journal', 'Journal days'],
  ['habits', 'Habits kept'],
];

const readMode = (): Mode => {
  const v = localStorage.getItem(MODE_KEY);
  return v === 'agenda' || v === 'year' ? v : 'month';
};
const monthName = (month: string) => fromEntryDate(`${month}-01`).toLocaleDateString(undefined, { month: 'long' });
const accentStyle = (month: string) => ({ '--month': accentOf(month) }) as CSSProperties;

interface Props {
  today: string;
  entries: EntrySummary[];
  onOpenEntry: (date: string) => void;
}

/**
 * The calendar, after Planzer's white one: plain white paper in every theme, months that scroll on
 * without end, and a day panel with that day's journal page, plans, tasks and habits.
 */
/** Where the day panel turns into a bottom sheet (planner.css). */
const SHEET_QUERY = '(max-width: 899px)';

export function PlannerPage({ today, entries, onOpenEntry }: Props) {
  const planner = usePlanner();
  const tasks = useTasks();
  const habits = useHabits(today);
  const [mode, setModeState] = useState<Mode>(readMode);
  const [show, setShowState] = useState<CalendarShow>(() => parseShow(localStorage.getItem(SHOW_KEY)));
  const [picked, setPicked] = useState(today);
  // The day panel (right) and the year rail (left) can each be hidden, and focus mode hides both.
  const [panelWide, setPanelWide] = usePanel('calendar', 'right');
  // On a phone the day panel is a sheet over the month, so it opens only when a day is tapped (not on arrival),
  // and closing it there doesn't hide the panel on the computer.
  const narrow = useMediaQuery(SHEET_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);
  const panelOpen = narrow ? sheetOpen : panelWide;
  const setPanel = narrow ? setSheetOpen : setPanelWide;
  const [railOpen] = usePanel('calendar', 'left');
  const focusMode = useFocusMode();
  const panel = panelOpen && !focusMode;
  const rail = railOpen && !focusMode;
  const [visible, setVisible] = useState(today.slice(0, 7));
  const [dialog, setDialog] = useState<{ date: string; event?: PlanEvent } | null>(null);
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const jump = useRef<((month: string, smooth: boolean) => void) | null>(null);

  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };
  const setShow = (s: CalendarShow) => {
    setShowState(s);
    localStorage.setItem(SHOW_KEY, JSON.stringify(s));
  };
  const itemsOn = useMemo(() => dayIndex(planner.events, tasks.tasks, entries, habits.history), [planner.events, tasks.tasks, entries, habits.history]);
  const pick = (date: string) => {
    setPicked(date);
    setPanel(true);
  };
  const goToday = () => {
    setPicked(today);
    setYear(Number(today.slice(0, 4)));
    jump.current?.(today.slice(0, 7), true);
  };
  const error = planner.error ?? tasks.error ?? habits.error;

  return (
    <div className={`pz mode-${mode}`}>
      <header className="pz-head">
        <h1 className="pz-title">Calendar</h1>
        <div className="pz-seg" role="tablist" aria-label="View">
          {(['month', 'agenda', 'year'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
              {m === 'month' ? 'Month' : m === 'agenda' ? 'Agenda' : 'Year'}
            </button>
          ))}
        </div>
        <div className="pz-tools">
          <button className="pz-btn" onClick={goToday}>
            Today
          </button>
          {mode !== 'year' && <ShowMenu show={show} onChange={setShow} />}
          <button className="pz-btn pz-primary" onClick={() => setDialog({ date: picked })}>
            <Plus size={15} aria-hidden="true" />
            Add plan
          </button>
        </div>
      </header>

      {error && (
        <div className="pz-error" role="alert">
          {error}{' '}
          <button
            className="link-btn"
            onClick={() => {
              planner.dismissError();
              tasks.dismissError();
              habits.dismissError();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {mode === 'year' ? (
        <div className="pz-year">
          <div className="pz-year-nav">
            <button className="pz-icon" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <h2 className="pz-year-title">{year}</h2>
            <button className="pz-icon" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <YearView
            year={year}
            today={today}
            events={planner.events}
            goals={planner.goals}
            entries={entries}
            focus={null}
            onOpenMonth={(m) => {
              setPicked(m === today.slice(0, 7) ? today : `${m}-01`);
              setMode('month');
            }}
            onOpenPlan={(event) => setDialog({ date: event.start, event })}
            onSaveGoal={planner.saveGoal}
            onRemoveGoal={(id) => void planner.removeGoal(id)}
          />
        </div>
      ) : (
        <div className={`pz-body ${panel ? 'with-panel' : ''} ${rail ? 'with-rail' : ''}`}>
          {rail && <YearRail visible={visible} today={today} events={planner.events} onJump={(month) => jump.current?.(month, true)} />}
          <div className="pz-scroll">
            <EndlessMonths
              start={picked.slice(0, 7)}
              jumpRef={jump}
              onVisible={setVisible}
              render={(month) =>
                mode === 'month' ? (
                  <MonthGrid key={month} month={month} today={today} picked={picked} show={show} itemsOn={itemsOn} habits={habits.habits} onPick={pick} />
                ) : (
                  <AgendaMonth key={month} month={month} today={today} picked={picked} show={show} itemsOn={itemsOn} habits={habits.habits} onPick={pick} />
                )
              }
            />
          </div>
          <AnimatePresence>
            {panel && (
              <DayPanel
                key="panel"
                date={picked}
                today={today}
                items={itemsOn(picked)}
                habits={habits.habits}
                onClose={() => setPanel(false)}
                onOpenEntry={onOpenEntry}
                onNewPlan={() => setDialog({ date: picked })}
                onOpenPlan={(event) => setDialog({ date: event.start, event })}
                onToggleTask={(id) => void tasks.toggle(id)}
                onAddTask={(text) => tasks.create({ text, dueDate: picked })}
                onToggleHabit={(id) => void habits.toggle(id)}
              />
            )}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {dialog && (
          <PlanDialog
            key={dialog.event?.id ?? dialog.date}
            event={dialog.event}
            date={dialog.date}
            onClose={() => setDialog(null)}
            onSave={(input) => planner.saveEvent(input, dialog.event?.id)}
            onRemove={
              dialog.event
                ? () => {
                    void planner.removeEvent(dialog.event!.id);
                    setDialog(null);
                  }
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ShowMenu({ show, onChange }: { show: CalendarShow; onChange: (s: CalendarShow) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const on = Object.values(show).filter(Boolean).length;
  return (
    <div className="pz-show" ref={ref}>
      <button className="pz-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        Show{on ? ` (${on})` : ''}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="pz-menu">
          <div className="pz-menu-h">Show on the calendar</div>
          {SHOW_OPTIONS.map(([k, label]) => (
            <label key={k}>
              <input type="checkbox" checked={show[k]} onChange={(e) => onChange({ ...show, [k]: e.target.checked })} />
              <span>{label}</span>
            </label>
          ))}
          <div className="pz-menu-f">
            <button onClick={() => onChange(SHOW_ALL)}>Show all</button>
            <button onClick={() => onChange(SHOW_NONE)}>Dates only</button>
            <button onClick={() => onChange(SHOW_DEFAULT)}>Default</button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * An endless column of months. It starts around `start`, adds months as you near either end, and keeps
 * your place steady when months are added above you.
 */
/** Scrolls a box to a position. jsdom has no element scrollTo, so fall back to scrollTop. */
function scrollBoxTo(box: HTMLElement, top: number, smooth = false): void {
  if (typeof box.scrollTo === 'function') box.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  else box.scrollTop = top;
}

function EndlessMonths({ start, render, jumpRef, onVisible }: { start: string; render: (month: string) => ReactNode; jumpRef: MutableRefObject<((month: string, smooth: boolean) => void) | null>; onVisible?: (month: string) => void }) {
  const [origin, setOrigin] = useState(start);
  const [range, setRange] = useState<[number, number]>([-6, 12]);
  const list = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ month: string; top: number } | null>(null);
  const jumping = useRef<string | null>(start);
  const onVisibleRef = useRef(onVisible);
  useEffect(() => {
    onVisibleRef.current = onVisible;
  }, [onVisible]);

  const jumpTo = useCallback((month: string, smooth: boolean) => {
    const sc = list.current?.parentElement;
    const el = list.current?.querySelector<HTMLElement>(`[data-month="${month}"]`);
    if (sc && el && list.current) scrollBoxTo(sc, el.offsetTop - list.current.offsetTop - 8, smooth);
    else {
      jumping.current = month;
      setOrigin(month);
      setRange([-6, 12]);
    }
  }, []);
  useEffect(() => {
    jumpRef.current = jumpTo;
  }, [jumpRef, jumpTo]);

  useLayoutEffect(() => {
    const box = list.current;
    const sc = box?.parentElement;
    if (!box || !sc) return;
    const find = (month: string) => box.querySelector<HTMLElement>(`[data-month="${month}"]`);
    if (jumping.current) {
      const el = find(jumping.current);
      if (el) scrollBoxTo(sc, el.offsetTop - box.offsetTop - 8);
      jumping.current = null;
      return;
    }
    if (anchor.current) {
      const el = find(anchor.current.month);
      if (el) scrollBoxTo(sc, sc.scrollTop + el.offsetTop - anchor.current.top);
      anchor.current = null;
    }
  }, [range, origin]);

  useEffect(() => {
    const sc = list.current?.parentElement;
    if (!sc) return;
    const firstMonth = () => {
      const first = sc.querySelector<HTMLElement>('[data-month]');
      return first?.dataset.month ? { month: first.dataset.month, top: first.offsetTop } : null;
    };
    // The month at the top of the view, for the year rail.
    let lastSeen = '';
    const report = () => {
      if (!onVisibleRef.current) return;
      const line = sc.scrollTop + 120;
      let seen = '';
      for (const el of sc.querySelectorAll<HTMLElement>('[data-month]')) {
        if (el.offsetTop - (list.current?.offsetTop ?? 0) > line) break;
        seen = el.dataset.month ?? seen;
      }
      if (seen && seen !== lastSeen) {
        lastSeen = seen;
        onVisibleRef.current(seen);
      }
    };
    const onScroll = () => {
      report();
      if (sc.scrollTop < 800) {
        anchor.current = firstMonth();
        setRange(([a, b]) => [a - 6, Math.min(b, a - 6 + 48)]);
      } else if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 1000) {
        setRange(([a, b]) => {
          const nb = b + 6;
          const na = Math.max(a, nb - 48);
          if (na !== a) anchor.current = firstMonth();
          return [na, nb];
        });
      }
    };
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => sc.removeEventListener('scroll', onScroll);
  }, []);

  const months: ReactNode[] = [];
  for (let i = range[0]; i <= range[1]; i++) months.push(render(monthAt(origin, i)));
  return (
    <div className="pz-list" ref={list}>
      {months}
    </div>
  );
}

interface MonthProps {
  month: string;
  today: string;
  picked: string;
  show: CalendarShow;
  itemsOn: (date: string) => DayItems;
  habits: Habit[];
  onPick: (date: string) => void;
}

function MonthHeading({ month }: { month: string }) {
  return (
    <h2 className="pz-month-h" style={accentStyle(month)}>
      <span>{monthName(month)}</span> <em>{month.slice(0, 4)}</em>
    </h2>
  );
}

function MonthGrid({ month, today, picked, show, itemsOn, habits, onPick }: MonthProps) {
  const cells = monthCells(month);
  return (
    <section className="pz-month" data-month={month} aria-label={`${monthName(month)} ${month.slice(0, 4)}`}>
      <MonthHeading month={month} />
      <div className="pz-wd" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="pz-grid">
        {cells.map((date, i) => {
          if (!date) return <span key={`blank-${i}`} className="pz-cell blank" />;
          const it = itemsOn(date);
          const chips = [
            ...(show.plans ? it.plans.map((p) => ({ id: p.id, label: p.title, cls: `plan area-${p.area}`, done: false })) : []),
            ...(show.tasks ? it.tasks.map((t) => ({ id: t.id, label: t.text, cls: 'task', done: t.done })) : []),
          ];
          const entry = show.journal ? it.entry : undefined;
          const kept = show.habits ? habits.filter((h) => it.habits.includes(h.id)) : [];
          const long = fromEntryDate(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
          return (
            <button
              key={date}
              className={`pz-cell ${date === today ? 'today' : ''} ${date === picked ? 'picked' : ''} ${date < today ? 'past' : ''} ${i % 7 >= 5 ? 'weekend' : ''}`}
              onClick={() => onPick(date)}
              aria-label={`${long}${entry ? ', journal written' : ''}${chips.length ? `, ${chips.length} planned` : ''}`}
              aria-pressed={date === picked}
              aria-current={date === today ? 'date' : undefined}
            >
              <span className="pz-n">{Number(date.slice(8))}</span>
              {entry && <span className="pz-entry">{entry.mood ? MOOD_EMOJI[entry.mood] : <NotebookPen size={12} aria-hidden="true" />}</span>}
              {chips.length > 0 && (
                <span className="pz-chips">
                  {chips.slice(0, 3).map((c) => (
                    <span key={c.id} className={`pz-chip ${c.cls} ${c.done ? 'done' : ''}`}>
                      {c.label}
                    </span>
                  ))}
                  {chips.length > 3 && <span className="pz-more">+{chips.length - 3}</span>}
                </span>
              )}
              {kept.length > 0 && (
                <span className="pz-dots">
                  {kept.slice(0, 6).map((h) => (
                    <i key={h.id} className={`habit-${habitColor(h, habits.indexOf(h))}`} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AgendaMonth({ month, today, picked, show, itemsOn, habits, onPick }: MonthProps) {
  return (
    <section className="pz-agenda" data-month={month} aria-label={`${monthName(month)} ${month.slice(0, 4)}`}>
      <MonthHeading month={month} />
      {monthDays(month).map((date) => {
        const it = itemsOn(date);
        const d = fromEntryDate(date);
        const kept = show.habits ? habits.filter((h) => it.habits.includes(h.id)) : [];
        return (
          <button key={date} className={`pz-row ${date === today ? 'today' : ''} ${date === picked ? 'picked' : ''} ${date < today ? 'past' : ''}`} onClick={() => onPick(date)} aria-pressed={date === picked} aria-current={date === today ? 'date' : undefined}>
            <span className="pz-row-date">
              <b>{d.getDate()}</b>
              <small>{d.toLocaleDateString(undefined, { weekday: 'short' })}</small>
            </span>
            <span className="pz-row-items">
              {show.plans &&
                it.plans.map((p) => (
                  <span key={p.id} className={`pz-line plan area-${p.area}`}>
                    {p.time && <em>{formatTime(p.time)}</em>}
                    {p.title}
                  </span>
                ))}
              {show.tasks &&
                it.tasks.map((t) => (
                  <span key={t.id} className={`pz-line task ${t.done ? 'done' : ''}`}>
                    {t.text}
                  </span>
                ))}
              {show.journal && it.entry && (
                <span className="pz-note">
                  {it.entry.mood ? `${MOOD_EMOJI[it.entry.mood]} ` : ''}
                  {it.entry.title || it.entry.excerpt || 'Journal'}
                </span>
              )}
              {kept.length > 0 && (
                <span className="pz-dots">
                  {kept.map((h) => (
                    <i key={h.id} className={`habit-${habitColor(h, habits.indexOf(h))}`} title={h.name} />
                  ))}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </section>
  );
}

interface PanelProps {
  date: string;
  today: string;
  items: DayItems;
  habits: Habit[];
  onClose: () => void;
  onOpenEntry: (date: string) => void;
  onNewPlan: () => void;
  onOpenPlan: (event: PlanEvent) => void;
  onToggleTask: (id: string) => void;
  onAddTask: (text: string) => Promise<boolean>;
  onToggleHabit: (id: string) => void;
}

function DayPanel({ date, today, items, habits, onClose, onOpenEntry, onNewPlan, onOpenPlan, onToggleTask, onAddTask, onToggleHabit }: PanelProps) {
  const [draft, setDraft] = useState('');
  const d = fromEntryDate(date);
  const active = habits.filter((h) => !h.archived);
  const add = async () => {
    const text = draft.trim();
    if (text && (await onAddTask(text))) setDraft('');
  };
  return (
    <motion.aside className="pz-panel" aria-label="The day" initial={{ x: 32, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 32, opacity: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
      <div className="pz-panel-head" style={accentStyle(date.slice(0, 7))}>
        <div>
          <div className="pz-panel-wd">{d.toLocaleDateString(undefined, { weekday: 'long' })}</div>
          <div className="pz-panel-date">
            {d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
            {date === today && <span className="pz-today-tag">Today</span>}
          </div>
        </div>
        <button className="pz-icon" onClick={onClose} aria-label="Close the day">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {(date <= today || items.entry) && (
        <button className="pz-open" onClick={() => onOpenEntry(date)}>
          <span>
            <NotebookPen size={15} aria-hidden="true" /> {items.entry ? 'Open the journal' : 'Write in the journal'}
          </span>
          {items.entry && (
            <small>
              {items.entry.mood ? `${MOOD_EMOJI[items.entry.mood]} ` : ''}
              {items.entry.title || items.entry.excerpt}
            </small>
          )}
        </button>
      )}

      <section className="pz-sec">
        <div className="pz-sec-h">
          Plans
          <button className="pz-add" onClick={onNewPlan} aria-label="Add a plan on this day">
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
        {items.plans.map((p) => (
          <button key={p.id} className={`pz-plan area-${p.area}`} onClick={() => onOpenPlan(p)}>
            <i aria-hidden="true" />
            <span>
              {p.title}
              <small>{p.time ? formatTime(p.time) : p.end ? `Until ${fromEntryDate(p.end).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : AREAS[p.area].label}</small>
            </span>
          </button>
        ))}
        {!items.plans.length && <p className="pz-empty">Nothing planned.</p>}
      </section>

      <section className="pz-sec">
        <div className="pz-sec-h">Tasks</div>
        <ul className="pz-tasks">
          {items.tasks.map((t) => (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <button className="pz-check" role="checkbox" aria-checked={t.done} aria-label={t.text} onClick={() => onToggleTask(t.id)}>
                {t.done && <Check size={12} aria-hidden="true" />}
              </button>
              <span>{t.text}</span>
            </li>
          ))}
        </ul>
        <form
          className="pz-quick"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a task for this day" aria-label="Add a task for this day" />
        </form>
      </section>

      {active.length > 0 && (
        <section className="pz-sec">
          <div className="pz-sec-h">Habits</div>
          <div className="pz-habits">
            {active.map((h) => {
              const on = items.habits.includes(h.id);
              return (
                <button key={h.id} className={`habit-${habitColor(h, habits.indexOf(h))} ${on ? 'on' : ''}`} disabled={date !== today} aria-pressed={on} onClick={() => onToggleHabit(h.id)} title={date === today ? undefined : 'Habits are ticked on the day itself'}>
                  <i aria-hidden="true">{on && <Check size={12} />}</i>
                  {h.name}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </motion.aside>
  );
}
