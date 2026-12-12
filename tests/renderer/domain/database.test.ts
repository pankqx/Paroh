import { describe, expect, it } from 'vitest';
import { starterDatabase } from '../../../src/main/stores/DatabaseStore';
import { addProperty, addRow, boardColumns, calendarMonth, cellText, ensureOption, moveToColumn, moveToDay, parseCell, removeProperty, setCell, sortRows, updateView, visibleRows } from '../../../src/renderer/domain/database';
import type { Database } from '../../../src/shared/types/Database';

function sample(): Database {
  let db = starterDatabase('db-1', 'Tasks', '2026-12-12T00:00:00Z');
  const rows: [string, string, string, string][] = [
    ['Write the demo script', 'doing', '2026-12-16', 'high'],
    ['Test on Ubuntu 22.04', 'todo', '2026-12-17', 'high'],
    ['Record walkthrough', 'todo', '2026-12-17', 'medium'],
    ['Pick the final theme', 'done', '2026-12-14', 'low'],
  ];
  for (const [title, status, due, priority] of rows) db = addRow(db, { title, values: { status, due, priority } }).db;
  return db;
}

describe('database views', () => {
  it('groups a board by status in option order, with a column for rows without one', () => {
    let db = sample();
    db = addRow(db, { title: 'Loose idea' }).db;
    const view = db.views[0];
    const cols = boardColumns(db, view, visibleRows(db, view));
    expect(cols.map((c) => [c.name, c.rows.length])).toEqual([
      ['No status', 1],
      ['To do', 2],
      ['Doing', 1],
      ['Done', 1],
    ]);
  });

  it('sorts selects by option order, dates by day, and empty values last', () => {
    const db = sample();
    expect(sortRows(db, db.rows, { prop: 'priority', dir: 'asc' }).map((r) => r.values.priority)).toEqual(['high', 'high', 'medium', 'low']);
    expect(sortRows(db, db.rows, { prop: 'due', dir: 'desc' })[0].title).toBe('Test on Ubuntu 22.04');
    expect(sortRows(db, db.rows, { prop: 'title', dir: 'asc' })[0].title).toBe('Pick the final theme');
  });

  it('filters by option name, text and emptiness, and searches every cell', () => {
    const db = sample();
    const view = updateView(db, 'table', { filter: { prop: 'status', op: 'is', value: 'To do' } }).views[1];
    expect(visibleRows(db, view).map((r) => r.title)).toEqual(['Test on Ubuntu 22.04', 'Record walkthrough']);
    expect(visibleRows(db, { ...view, filter: { prop: 'title', op: 'contains', value: 'demo' } }).length).toBe(1);
    expect(visibleRows(db, { ...view, filter: { prop: 'tags', op: 'empty' } }).length).toBe(4);
    expect(visibleRows(db, { ...view, filter: null }, 'medium').map((r) => r.title)).toEqual(['Record walkthrough']);
  });

  it('lays a month out in Monday weeks with rows on their days', () => {
    const db = sample();
    const weeks = calendarMonth(db, db.views[2], db.rows, 2026, 11, new Date(2026, 11, 12));
    expect(weeks[0].map((d) => d.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const day17 = weeks.flat().find((d) => d.date === '2026-12-17');
    expect(day17?.rows.map((r) => r.title)).toEqual(['Test on Ubuntu 22.04', 'Record walkthrough']);
    expect(weeks.flat().find((d) => d.today)?.date).toBe('2026-12-12');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
});

describe('database edits', () => {
  it('moves cards between columns and days', () => {
    let db = sample();
    const id = db.rows[1].id;
    db = moveToColumn(db, db.views[0], id, 'done');
    db = moveToDay(db, db.views[2], id, '2026-12-20');
    expect(db.rows[1].values).toMatchObject({ status: 'done', due: '2026-12-20' });
    db = moveToColumn(db, db.views[0], id, '');
    expect(db.rows[1].values.status).toBeNull();
  });

  it('creates options once by name and shows them as words', () => {
    let db = sample();
    const first = ensureOption(db, 'tags', 'Demo');
    db = first.db;
    const again = ensureOption(db, 'tags', 'demo');
    expect(again.optionId).toBe(first.optionId);
    db = setCell(db, db.rows[0].id, 'tags', [first.optionId]);
    expect(cellText(db, db.rows[0], 'tags')).toBe('Demo');
    expect(cellText(db, db.rows[0], 'status')).toBe('Doing');
  });

  it('removes a property with its values and the view settings that used it', () => {
    let db = sample();
    db = updateView(db, 'table', { sort: { prop: 'priority', dir: 'asc' }, filter: { prop: 'priority', op: 'filled' } });
    db = removeProperty(db, 'priority');
    expect(db.properties.map((p) => p.id)).not.toContain('priority');
    expect(db.rows.every((r) => !('priority' in r.values))).toBe(true);
    expect(db.views[1]).toMatchObject({ sort: null, filter: null });
    expect(removeProperty(db, 'status').views[0].groupBy).toBeUndefined();
  });

  it('adds properties and reads typed values by type', () => {
    const { db, prop } = addProperty(sample(), 'Hours', 'number');
    expect(db.properties.at(-1)).toEqual(prop);
    expect(parseCell('number', '2,5')).toBe(2.5);
    expect(parseCell('number', 'abc')).toBeNull();
    expect(parseCell('date', '2026-12-18')).toBe('2026-12-18');
    expect(parseCell('date', '18/12')).toBeNull();
    expect(parseCell('checkbox', 'true')).toBe(true);
  });
});
