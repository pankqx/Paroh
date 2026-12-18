import { describe, expect, it } from 'vitest';
import { accentOf, dayIndex, MONTH_ACCENTS, monthAt, monthCells, monthDays, parseShow, SHOW_DEFAULT } from '../../src/renderer/features/planner/calendarDays';
import type { PlanEvent } from '../../src/shared/types/Planner';
import type { Task } from '../../src/shared/types/Task';

describe('monthCells', () => {
  it('starts on Monday and pads the grid to whole weeks', () => {
    // December 2026 starts on a Tuesday, so one blank comes first.
    const cells = monthCells('2026-12');
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });

  it('needs no blanks when the month starts on a Monday', () => {
    expect(monthCells('2027-02')[0]).toBe('2027-02-01');
    expect(monthDays('2027-02')).toHaveLength(28);
    expect(monthDays('2028-02')).toHaveLength(29);
  });
});

describe('months', () => {
  it('moves across years', () => {
    expect(monthAt('2026-12', 1)).toBe('2027-01');
    expect(monthAt('2026-01', -1)).toBe('2025-12');
  });

  it('gives each month its own accent', () => {
    expect(accentOf('2026-01')).toBe(MONTH_ACCENTS[0]);
    expect(accentOf('2026-12')).toBe(MONTH_ACCENTS[11]);
    expect(new Set(MONTH_ACCENTS).size).toBe(12);
  });
});

describe('parseShow', () => {
  it('falls back to the calm default for missing or broken values', () => {
    expect(parseShow(null)).toEqual(SHOW_DEFAULT);
    expect(parseShow('not json')).toEqual(SHOW_DEFAULT);
    expect(parseShow('"tasks"')).toEqual(SHOW_DEFAULT);
  });

  it('keeps only the four known switches', () => {
    expect(parseShow('{"tasks":true,"habits":"yes","extra":1}')).toEqual({ ...SHOW_DEFAULT, tasks: true });
  });
});

describe('dayIndex', () => {
  const task = (id: string, text: string, dueDate?: string, done = false): Task => ({ id, text, createdDate: '2026-12-01', dueDate, done });
  const plan: PlanEvent = { id: 'p1', title: 'Trip', start: '2026-12-20', end: '2026-12-22', area: 'travel' };

  it('looks up plans, tasks, the entry and habits for a day', () => {
    const at = dayIndex(
      [plan],
      [task('a', 'Zebra', '2026-12-21'), task('b', 'Apple', '2026-12-21', true), task('c', 'Mango', '2026-12-21'), task('d', 'Someday')],
      [{ date: '2026-12-21', title: 'A good day', tags: [], excerpt: '' }],
      [{ date: '2026-12-21', habits: ['walk'] }],
    );
    const day = at('2026-12-21');
    expect(day.plans.map((p) => p.id)).toEqual(['p1']);
    // Open tasks first, then by name.
    expect(day.tasks.map((t) => t.text)).toEqual(['Mango', 'Zebra', 'Apple']);
    expect(day.entry?.title).toBe('A good day');
    expect(day.habits).toEqual(['walk']);
  });

  it('gives an empty day when nothing is planned', () => {
    expect(dayIndex([plan], [], [], [])('2026-12-25')).toEqual({ plans: [], tasks: [], entry: undefined, habits: [] });
  });
});
