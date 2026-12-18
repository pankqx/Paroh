import type { EntrySummary } from '../../../shared/types/Entry';
import type { HabitDay } from '../../../shared/types/Habit';
import type { PlanEvent } from '../../../shared/types/Planner';
import type { Task } from '../../../shared/types/Task';
import { toEntryDate } from '../../domain/dates';
import { eventsOn, shiftMonth } from '../../domain/planner';

/** One quiet ink per month, as in Planzer's white calendar. January first. */
export const MONTH_ACCENTS = ['#5b7c99', '#b56576', '#6a994e', '#c9a227', '#e07a5f', '#3d8b8b', '#4a6fa5', '#d1495b', '#8d6a9f', '#c46d2b', '#7b6d8d', '#4f6d7a'] as const;

export const accentOf = (month: string): string => MONTH_ACCENTS[Number(month.slice(5, 7)) - 1] ?? MONTH_ACCENTS[0];

/** What the calendar can show on each day. Dates only is the calm default. */
export interface CalendarShow {
  plans: boolean;
  tasks: boolean;
  journal: boolean;
  habits: boolean;
}

export const SHOW_ALL: CalendarShow = { plans: true, tasks: true, journal: true, habits: true };
export const SHOW_DEFAULT: CalendarShow = { plans: true, tasks: false, journal: true, habits: false };
export const SHOW_NONE: CalendarShow = { plans: false, tasks: false, journal: false, habits: false };

/** Reads the saved choice, keeping only the four known switches. */
export function parseShow(raw: string | null): CalendarShow {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Record<keyof CalendarShow, unknown>>) : null;
    if (!v || typeof v !== 'object') return SHOW_DEFAULT;
    return {
      plans: typeof v.plans === 'boolean' ? v.plans : SHOW_DEFAULT.plans,
      tasks: typeof v.tasks === 'boolean' ? v.tasks : SHOW_DEFAULT.tasks,
      journal: typeof v.journal === 'boolean' ? v.journal : SHOW_DEFAULT.journal,
      habits: typeof v.habits === 'boolean' ? v.habits : SHOW_DEFAULT.habits,
    };
  } catch {
    return SHOW_DEFAULT;
  }
}

/** Monday-first cells for one month: the day's date, or null for the blanks before the 1st and after the last day. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(toEntryDate(new Date(y, m - 1, d)));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Every day of a month, as dates. */
export function monthDays(month: string): string[] {
  return monthCells(month).filter((d): d is string => d !== null);
}

/** The month `by` months after `month` ("2026-12" + 1 = "2027-01"). */
export const monthAt = (month: string, by: number): string => shiftMonth(month, by);

export interface DayItems {
  plans: PlanEvent[];
  tasks: Task[];
  entry?: EntrySummary;
  /** Ids of the habits kept that day. */
  habits: string[];
}

/** Everything the calendar draws, looked up by date once instead of once per cell. */
export function dayIndex(events: PlanEvent[], tasks: Task[], entries: EntrySummary[], history: HabitDay[]): (date: string) => DayItems {
  const tasksByDay = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.dueDate) continue;
    const list = tasksByDay.get(t.dueDate) ?? [];
    list.push(t);
    tasksByDay.set(t.dueDate, list);
  }
  for (const list of tasksByDay.values()) list.sort((a, b) => Number(a.done) - Number(b.done) || a.text.localeCompare(b.text));
  const entryByDay = new Map(entries.map((e) => [e.date, e]));
  const habitsByDay = new Map(history.map((h) => [h.date, h.habits]));
  return (date) => ({ plans: eventsOn(events, date), tasks: tasksByDay.get(date) ?? [], entry: entryByDay.get(date), habits: habitsByDay.get(date) ?? [] });
}
