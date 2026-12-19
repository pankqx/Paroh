import { describe, expect, it } from 'vitest';
import { calendarFeed, evolutionSource, foldLine, icsText } from '../../src/shared/calendarFeed';
import type { PlanEvent } from '../../src/shared/types/Planner';
import type { Task } from '../../src/shared/types/Task';

const now = new Date(Date.UTC(2026, 11, 19, 8, 30, 0));
const plan = (p: Partial<PlanEvent>): PlanEvent => ({ id: 'p1', title: 'Plan', start: '2026-12-20', area: 'personal', ...p });
const task = (t: Partial<Task>): Task => ({ id: 't1', text: 'Task', createdDate: '2026-12-01', done: false, ...t });

describe('calendar feed for Ubuntu', () => {
  it('escapes text the way iCalendar wants it', () => {
    expect(icsText('a; b, c\\d\nnext')).toBe('a\\; b\\, c\\\\d\\nnext');
  });

  it('folds long lines at 75 bytes without splitting a character', () => {
    const line = `SUMMARY:${'é'.repeat(60)}`;
    const folded = foldLine(line).split('\r\n ');
    expect(folded.length).toBeGreaterThan(1);
    for (const part of folded) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.join('')).toBe(line);
  });

  it('writes timed plans in local time, day plans as whole days, and only open dated tasks', () => {
    const ics = calendarFeed(
      [plan({ id: 'a', title: 'Dentist', time: '09:30' }), plan({ id: 'b', title: 'Trip', start: '2026-12-30', end: '2027-01-02' })],
      [task({ id: 'x', text: 'Pay rent', dueDate: '2026-12-21' }), task({ id: 'y', text: 'Done one', dueDate: '2026-12-21', done: true }), task({ id: 'z', text: 'No date' })],
      now,
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261220T093000\r\nDURATION:PT1H');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20270103');
    expect(ics).toContain('SUMMARY:Pay rent');
    expect(ics).not.toContain('Done one');
    expect(ics).not.toContain('No date');
    expect(ics).toContain('DTSTAMP:20261219T083000Z');
    expect(ics.split('BEGIN:VEVENT').length - 1).toBe(2);
  });

  it('points Ubuntu’s calendar at the file, read only', () => {
    const src = evolutionSource('/home/me/Paroh/.paroh/calendar/paroh.ics');
    expect(src).toContain('CustomFile=/home/me/Paroh/.paroh/calendar/paroh.ics');
    expect(src).toContain('BackendName=local');
    expect(src).toContain('WritingEnabled=false');
  });
});
