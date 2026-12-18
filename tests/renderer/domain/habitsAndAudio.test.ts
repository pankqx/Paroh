import { describe, expect, it } from 'vitest';
import type { AudioLog } from '../../../src/shared/types/AudioLog';
import type { Habit } from '../../../src/shared/types/Habit';
import { groupByDay, localDay } from '../../../src/renderer/domain/audioDays';
import { recentDays } from '../../../src/renderer/domain/streak';
import { LOOK_BACK_PARTS } from '../../../src/renderer/features/lookback/LookBackSwitch';

const today = '2026-10-02'; // a Friday

describe('recentDays', () => {
  const weekdays: Habit = { id: 'w', name: 'Stretch', frequency: 'weekdays', createdAt: '2026-09-25', archived: false };

  it('gives the last two weeks, oldest first, ending today', () => {
    const days = recentDays(weekdays, new Set(), today);
    expect(days).toHaveLength(14);
    expect(days[0].date).toBe('2026-09-19');
    expect(days[13].date).toBe(today);
  });

  it('marks done, missed, rest days, days before the habit began, and an unticked today', () => {
    const done = new Set(['2026-09-29', '2026-09-27']);
    const state = Object.fromEntries(recentDays(weekdays, done, today).map((d) => [d.date, d.state]));
    expect(state['2026-09-29']).toBe('done');
    expect(state['2026-09-27']).toBe('done'); // a Sunday, still counted when it was done
    expect(state['2026-09-30']).toBe('missed');
    expect(state['2026-09-28']).toBe('missed');
    expect(state['2026-09-26']).toBe('off'); // Saturday
    expect(state['2026-09-22']).toBe('off'); // before the habit existed
    expect(state[today]).toBe('open');
  });

  it('shows today as done once it is ticked', () => {
    expect(recentDays(weekdays, new Set([today]), today).at(-1)?.state).toBe('done');
  });
});

describe('groupByDay', () => {
  const log = (id: string, createdAt: string): AudioLog => ({ id, filePath: `audio/${id}.webm`, title: id, createdAt });

  it('groups recordings by local day, newest day and newest recording first, with friendly labels', () => {
    const at = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
    const groups = groupByDay([log('a', at('2026-09-30', '09:00')), log('b', at(today, '08:00')), log('c', at(today, '21:30')), log('d', at('2026-10-01', '12:00'))], today);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', groups[2].label]);
    expect(groups[2].date).toBe('2026-09-30');
    expect(groups[0].logs.map((l) => l.id)).toEqual(['c', 'b']);
  });

  it('reads a timestamp as the day it is where the person is', () => {
    expect(localDay(new Date('2026-10-02T23:59:00').toISOString())).toBe('2026-10-02');
    expect(localDay('not a date')).toBe('not a date'.slice(0, 10));
  });
});

describe('Look back', () => {
  it('has two parts: the month and life stories', () => {
    expect(LOOK_BACK_PARTS.map((p) => p.label)).toEqual(['Month', 'Life stories']);
  });
});
