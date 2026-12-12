import type { Database, DbFilter, DbOption, DbProperty, DbPropertyType, DbRow, DbSort, DbValue, DbView } from '../../shared/types/Database';

/**
 * The rules of a Pages database, without the screen: what a view shows, in which order, in which
 * column or on which day, and every edit as a function that returns a new database.
 */
let counter = 0;
export function dbId(prefix = ''): string {
  counter = (counter + 1) % 100_000;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Option tints, in the order new options take them. */
export const OPTION_TINTS = ['library', 'today', 'habits', 'planner', 'boards', 'tasks', 'lookback', 'notepad', 'pages', 'journal'];

export function property(db: Database, id: string): DbProperty | undefined {
  return db.properties.find((p) => p.id === id);
}

export function optionOf(prop: DbProperty | undefined, id: unknown): DbOption | undefined {
  return typeof id === 'string' ? prop?.options?.find((o) => o.id === id) : undefined;
}

/** A cell as words, for search, sorting and filters. */
export function cellText(db: Database, row: DbRow, propId: string): string {
  if (propId === 'title') return row.title;
  const prop = property(db, propId);
  const v = row.values[propId];
  if (!prop || v === null || v === undefined) return '';
  if (prop.type === 'select') return optionOf(prop, v)?.name ?? '';
  if (prop.type === 'multi') return (Array.isArray(v) ? v : []).map((id) => optionOf(prop, id)?.name ?? '').filter(Boolean).join(', ');
  if (prop.type === 'checkbox') return v === true ? 'yes' : '';
  return String(v);
}

function isEmpty(v: DbValue | undefined): boolean {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || v === false;
}

export function matchesFilter(db: Database, row: DbRow, filter: DbFilter | null | undefined): boolean {
  if (!filter) return true;
  const raw = filter.prop === 'title' ? row.title : row.values[filter.prop];
  const text = cellText(db, row, filter.prop).toLowerCase();
  const wanted = (filter.value ?? '').toLowerCase().trim();
  switch (filter.op) {
    case 'checked':
      return raw === true;
    case 'unchecked':
      return raw !== true;
    case 'empty':
      return isEmpty(raw);
    case 'filled':
      return !isEmpty(raw);
    case 'is': {
      if (!wanted) return true;
      const prop = property(db, filter.prop);
      // A select matches by option name; several values match when any of them does.
      if (prop?.type === 'multi') return text.split(', ').includes(wanted);
      return text === wanted;
    }
    case 'contains':
      return !wanted || text.includes(wanted);
  }
}

function sortKey(db: Database, row: DbRow, prop: string): string | number {
  if (prop === 'title') return row.title.toLowerCase();
  const p = property(db, prop);
  const v = row.values[prop];
  if (!p) return '';
  if (p.type === 'number') return typeof v === 'number' ? v : Number.POSITIVE_INFINITY;
  if (p.type === 'select') {
    // Options sort in the order they are listed (To do, Doing, Done), not alphabetically.
    const at = p.options?.findIndex((o) => o.id === v) ?? -1;
    return at === -1 ? Number.POSITIVE_INFINITY : at;
  }
  if (p.type === 'checkbox') return v === true ? 0 : 1;
  if (p.type === 'date') return typeof v === 'string' && v ? v : '￿';
  return cellText(db, row, prop).toLowerCase() || '￿';
}

export function sortRows(db: Database, rows: DbRow[], sort: DbSort | null | undefined): DbRow[] {
  if (!sort) return rows;
  const dir = sort.dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = sortKey(db, a, sort.prop);
    const y = sortKey(db, b, sort.prop);
    return (x < y ? -1 : x > y ? 1 : 0) * dir;
  });
}

/** The rows a view shows: filtered, then sorted. */
export function visibleRows(db: Database, view: DbView, search = ''): DbRow[] {
  const q = search.trim().toLowerCase();
  const rows = db.rows.filter((r) => matchesFilter(db, r, view.filter)).filter((r) => !q || [r.title, ...db.properties.map((p) => cellText(db, r, p.id))].join(' ').toLowerCase().includes(q));
  return sortRows(db, rows, view.sort);
}

export interface BoardColumn {
  /** Option id, or '' for rows with none. */
  id: string;
  name: string;
  tint: string;
  rows: DbRow[];
}

/** Board columns from a select property: one per option, plus "No …" when some rows have none. */
export function boardColumns(db: Database, view: DbView, rows: DbRow[]): BoardColumn[] {
  const prop = view.groupBy ? property(db, view.groupBy) : db.properties.find((p) => p.type === 'select');
  if (!prop || prop.type !== 'select') return [{ id: '', name: 'All', tint: 'pages', rows }];
  const cols: BoardColumn[] = (prop.options ?? []).map((o) => ({ id: o.id, name: o.name, tint: o.tint, rows: rows.filter((r) => r.values[prop.id] === o.id) }));
  const none = rows.filter((r) => !optionOf(prop, r.values[prop.id]));
  if (none.length || !cols.length) cols.unshift({ id: '', name: `No ${prop.name.toLowerCase()}`, tint: 'pages', rows: none });
  return cols;
}

export interface CalendarDay {
  /** `YYYY-MM-DD`, or '' for the padding days around the month. */
  date: string;
  day: number;
  rows: DbRow[];
  today: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** A month as weeks of seven days starting on Monday, with each row on its date. */
export function calendarMonth(db: Database, view: DbView, rows: DbRow[], year: number, month: number, today = new Date()): CalendarDay[][] {
  const dateProp = view.dateProp ?? db.properties.find((p) => p.type === 'date')?.id;
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: CalendarDay[] = [];
  for (let i = 0; i < lead; i++) cells.push({ date: '', day: 0, rows: [], today: false });
  for (let d = 1; d <= days; d++) {
    const date = `${year}-${pad(month + 1)}-${pad(d)}`;
    cells.push({ date, day: d, rows: dateProp ? rows.filter((r) => r.values[dateProp] === date) : [], today: date === isoDay(today) });
  }
  while (cells.length % 7) cells.push({ date: '', day: 0, rows: [], today: false });
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// ---------- edits ----------

function touch(db: Database, rows: DbRow[]): Database {
  return { ...db, rows };
}

export function addRow(db: Database, patch: Partial<Pick<DbRow, 'title' | 'values'>> = {}, at = new Date().toISOString()): { db: Database; row: DbRow } {
  const row: DbRow = { id: dbId('r'), title: patch.title ?? '', values: { ...(patch.values ?? {}) }, notes: '', createdAt: at, updatedAt: at };
  return { db: touch(db, [...db.rows, row]), row };
}

export function updateRow(db: Database, rowId: string, patch: Partial<Pick<DbRow, 'title' | 'notes'>>, at = new Date().toISOString()): Database {
  return touch(
    db,
    db.rows.map((r) => (r.id === rowId ? { ...r, ...patch, updatedAt: at } : r)),
  );
}

export function setCell(db: Database, rowId: string, propId: string, value: DbValue, at = new Date().toISOString()): Database {
  if (propId === 'title') return updateRow(db, rowId, { title: String(value ?? '') }, at);
  return touch(
    db,
    db.rows.map((r) => (r.id === rowId ? { ...r, values: { ...r.values, [propId]: value }, updatedAt: at } : r)),
  );
}

export function removeRow(db: Database, rowId: string): Database {
  return touch(
    db,
    db.rows.filter((r) => r.id !== rowId),
  );
}

/** Adds a choice to a select or multi property (or finds one with that name) and returns its id. */
export function ensureOption(db: Database, propId: string, name: string): { db: Database; optionId: string } {
  const prop = property(db, propId);
  const clean = name.trim().slice(0, 60);
  if (!prop || !clean) return { db, optionId: '' };
  const existing = prop.options?.find((o) => o.name.toLowerCase() === clean.toLowerCase());
  if (existing) return { db, optionId: existing.id };
  const option: DbOption = { id: dbId('o'), name: clean, tint: OPTION_TINTS[(prop.options?.length ?? 0) % OPTION_TINTS.length] };
  return { db: { ...db, properties: db.properties.map((p) => (p.id === propId ? { ...p, options: [...(p.options ?? []), option] } : p)) }, optionId: option.id };
}

export function addProperty(db: Database, name: string, type: DbPropertyType): { db: Database; prop: DbProperty } {
  const prop: DbProperty = { id: dbId('p'), name: name.trim().slice(0, 60) || 'Property', type, ...(type === 'select' || type === 'multi' ? { options: [] } : {}) };
  return { db: { ...db, properties: [...db.properties, prop] }, prop };
}

export function renameProperty(db: Database, propId: string, name: string): Database {
  return { ...db, properties: db.properties.map((p) => (p.id === propId ? { ...p, name: name.slice(0, 60) } : p)) };
}

/** Removes a property, its values, and any view setting that used it. */
export function removeProperty(db: Database, propId: string): Database {
  const clear = (v: DbView): DbView => ({
    ...v,
    groupBy: v.groupBy === propId ? undefined : v.groupBy,
    dateProp: v.dateProp === propId ? undefined : v.dateProp,
    sort: v.sort?.prop === propId ? null : v.sort,
    filter: v.filter?.prop === propId ? null : v.filter,
    hidden: v.hidden?.filter((h) => h !== propId),
  });
  return {
    ...db,
    properties: db.properties.filter((p) => p.id !== propId),
    rows: db.rows.map((r) => {
      const values = { ...r.values };
      delete values[propId];
      return { ...r, values };
    }),
    views: db.views.map(clear),
  };
}

export function updateView(db: Database, viewId: string, patch: Partial<DbView>): Database {
  return { ...db, views: db.views.map((v) => (v.id === viewId ? { ...v, ...patch } : v)) };
}

/** The value a row gets when it is dropped into a board column or a calendar day. */
export function moveToColumn(db: Database, view: DbView, rowId: string, optionId: string): Database {
  const prop = view.groupBy ?? db.properties.find((p) => p.type === 'select')?.id;
  return prop ? setCell(db, rowId, prop, optionId || null) : db;
}

export function moveToDay(db: Database, view: DbView, rowId: string, date: string): Database {
  const prop = view.dateProp ?? db.properties.find((p) => p.type === 'date')?.id;
  return prop ? setCell(db, rowId, prop, date) : db;
}

/** Turns a typed value into what the cell keeps, by property type. */
export function parseCell(type: DbPropertyType, raw: string): DbValue {
  if (type === 'number') {
    const n = Number(raw.replace(',', '.'));
    return raw.trim() && Number.isFinite(n) ? n : null;
  }
  if (type === 'checkbox') return raw === 'true';
  if (type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  return raw.slice(0, 5000);
}
