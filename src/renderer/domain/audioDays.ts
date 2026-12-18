import type { AudioLog } from '../../shared/types/AudioLog';
import { addDays, formatLongDate } from './dates';

export interface AudioDay {
  date: string;
  label: string;
  logs: AudioLog[];
}

/** The local calendar day an ISO timestamp falls on, as YYYY-MM-DD. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Recordings grouped by the day they were made, newest day first, each day newest first. */
export function groupByDay(logs: AudioLog[], today: string): AudioDay[] {
  const byDay = new Map<string, AudioLog[]>();
  for (const log of logs) {
    const day = localDay(log.createdAt);
    byDay.set(day, [...(byDay.get(day) ?? []), log]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, list]) => ({
      date,
      label: date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : formatLongDate(date),
      logs: [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    }));
}
