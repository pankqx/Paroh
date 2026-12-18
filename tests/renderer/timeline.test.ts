import { describe, expect, it } from 'vitest';
import type { EntrySummary } from '../../src/shared/types/Entry';
import { groupByMonth, onThisDay, yearsAgoLabel, yearsOf } from '../../src/renderer/domain/timeline';

const e = (date: string, title = date): EntrySummary => ({ date, title, tags: [], excerpt: '' });

describe('timeline', () => {
  it('groups entries by month, newest first', () => {
    const months = groupByMonth([e('2026-11-02'), e('2026-12-01'), e('2026-11-20'), e('2025-12-31')]);
    expect(months.map((m) => m.month)).toEqual(['2026-12', '2026-11', '2025-12']);
    expect(months[1].entries.map((x) => x.date)).toEqual(['2026-11-20', '2026-11-02']);
    expect(groupByMonth([])).toEqual([]);
  });

  it('lists the years that have entries, newest first, once each', () => {
    expect(yearsOf([e('2024-01-01'), e('2026-03-03'), e('2024-05-05')])).toEqual(['2026', '2024']);
  });

  it('finds this day in earlier years and never today itself', () => {
    const found = onThisDay([e('2026-12-18'), e('2025-12-18'), e('2023-12-18'), e('2025-12-17')], '2026-12-18');
    expect(found.map((f) => [f.entry.date, f.yearsAgo])).toEqual([
      ['2025-12-18', 1],
      ['2023-12-18', 3],
    ]);
  });

  it('shows 29 February on 28 February in a year without one', () => {
    expect(onThisDay([e('2024-02-29'), e('2025-02-28')], '2027-02-28').map((f) => f.entry.date)).toEqual(['2025-02-28', '2024-02-29']);
    expect(onThisDay([e('2024-02-29')], '2028-02-28')).toEqual([]);
  });

  it('says how long ago in words', () => {
    expect(yearsAgoLabel(1)).toBe('A year ago');
    expect(yearsAgoLabel(4)).toBe('4 years ago');
  });
});
