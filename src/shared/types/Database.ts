/**
 * A database: rows with properties, seen as a board, a table, a calendar or a gallery. Each is
 * `<vault>/databases/<id>.json`, and a page shows one wherever it says `<div data-database="id">`.
 */
export type DbPropertyType = 'text' | 'number' | 'select' | 'multi' | 'date' | 'checkbox' | 'url';
export const DB_PROPERTY_TYPES: readonly DbPropertyType[] = ['text', 'number', 'select', 'multi', 'date', 'checkbox', 'url'];

export interface DbOption {
  id: string;
  name: string;
  /** One of the page tints, by name. */
  tint: string;
}

export interface DbProperty {
  id: string;
  name: string;
  type: DbPropertyType;
  /** The choices of a `select` or `multi`. */
  options?: DbOption[];
}

/** A cell: text, a number, a date (`YYYY-MM-DD`), an option id, several option ids, or a tick. */
export type DbValue = string | number | boolean | string[] | null;

export interface DbRow {
  id: string;
  title: string;
  values: Record<string, DbValue>;
  /** A few lines of notes, shown when the row is opened. */
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type DbViewType = 'board' | 'table' | 'calendar' | 'gallery';
export const DB_VIEW_TYPES: readonly DbViewType[] = ['board', 'table', 'calendar', 'gallery'];

export type DbFilterOp = 'is' | 'contains' | 'checked' | 'unchecked' | 'empty' | 'filled';

export interface DbFilter {
  /** `title` or a property id. */
  prop: string;
  op: DbFilterOp;
  value?: string;
}

export interface DbSort {
  prop: string;
  dir: 'asc' | 'desc';
}

export interface DbView {
  id: string;
  name: string;
  type: DbViewType;
  /** The select property the board's columns come from. */
  groupBy?: string;
  /** The date property the calendar places rows by. */
  dateProp?: string;
  sort?: DbSort | null;
  filter?: DbFilter | null;
  /** Properties left off cards and columns. */
  hidden?: string[];
}

export interface Database {
  schema_version: 1;
  id: string;
  title: string;
  properties: DbProperty[];
  rows: DbRow[];
  views: DbView[];
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSummary {
  id: string;
  title: string;
  rows: number;
  updatedAt: string;
}
