import type { EntrySummary } from '../../shared/types/Entry';

export interface TimelineMonth {
  /** YYYY-MM */
  month: string;
  entries: EntrySummary[];
}

/** Entries newest first, grouped by month, as StoryPad lays out its timeline. */
export function groupByMonth(entries: readonly EntrySummary[]): TimelineMonth[] {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const out: TimelineMonth[] = [];
  for (const e of sorted) {
    const month = e.date.slice(0, 7);
    const last = out[out.length - 1];
    if (last && last.month === month) last.entries.push(e);
    else out.push({ month, entries: [e] });
  }
  return out;
}

/** The years that have entries, newest first. */
export function yearsOf(entries: readonly EntrySummary[]): string[] {
  return [...new Set(entries.map((e) => e.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a));
}

/**
 * Entries written on this calendar day in earlier years, newest first. On 28 February in a year
 * without a 29th, entries from 29 February come up too, so they are never skipped.
 */
export function onThisDay(entries: readonly EntrySummary[], today: string): { entry: EntrySummary; yearsAgo: number }[] {
  const year = Number(today.slice(0, 4));
  const md = today.slice(5);
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = md === '02-28' && !leap(year) ? ['02-28', '02-29'] : [md];
  return entries
    .filter((e) => Number(e.date.slice(0, 4)) < year && days.includes(e.date.slice(5)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((entry) => ({ entry, yearsAgo: year - Number(entry.date.slice(0, 4)) }));
}

export const yearsAgoLabel = (n: number): string => (n === 1 ? 'A year ago' : `${n} years ago`);
