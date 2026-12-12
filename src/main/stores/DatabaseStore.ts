import { isNotFound, joinPath, type VaultFs } from '../../shared/fs/VaultFs';
import { err, ok, type Result } from '../../shared/types/Result';
import { DB_PROPERTY_TYPES, DB_VIEW_TYPES, type Database, type DatabaseSummary, type DbProperty, type DbRow, type DbView } from '../../shared/types/Database';
import { readJsonFile, writeJsonFile } from '../vault/jsonFile';

const DIR = 'databases';
const ID_RE = /^[a-z0-9-]{1,80}$/;

export const DB_LIMITS = { rows: 5000, properties: 40, views: 12, title: 200, cell: 5000, notes: 20_000 } as const;

let counter = 0;
const shortId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++ % 1296).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** A fresh database: Status, Due, Priority and Tags, with a board, a table, a calendar and a gallery. */
export function starterDatabase(id: string, title: string, at: string): Database {
  const status: DbProperty = {
    id: 'status',
    name: 'Status',
    type: 'select',
    options: [
      { id: 'todo', name: 'To do', tint: 'library' },
      { id: 'doing', name: 'Doing', tint: 'today' },
      { id: 'done', name: 'Done', tint: 'habits' },
    ],
  };
  const priority: DbProperty = {
    id: 'priority',
    name: 'Priority',
    type: 'select',
    options: [
      { id: 'high', name: 'High', tint: 'planner' },
      { id: 'medium', name: 'Medium', tint: 'boards' },
      { id: 'low', name: 'Low', tint: 'tasks' },
    ],
  };
  return {
    schema_version: 1,
    id,
    title,
    properties: [status, { id: 'due', name: 'Due', type: 'date' }, priority, { id: 'tags', name: 'Tags', type: 'multi', options: [] }],
    rows: [],
    views: [
      { id: 'board', name: 'Board', type: 'board', groupBy: 'status' },
      { id: 'table', name: 'Table', type: 'table' },
      { id: 'calendar', name: 'Calendar', type: 'calendar', dateProp: 'due' },
      { id: 'gallery', name: 'Gallery', type: 'gallery' },
    ],
    createdAt: at,
    updatedAt: at,
  };
}

/** Databases as readable JSON in `databases/`, one file each. */
export class DatabaseStore {
  constructor(
    private fs: VaultFs,
    private now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<Result<DatabaseSummary[]>> {
    return attempt(async () => {
      let names: string[];
      try {
        names = await this.fs.list(DIR);
      } catch (e) {
        if (isNotFound(e)) return [];
        throw e;
      }
      const out: DatabaseSummary[] = [];
      for (const name of names) {
        const id = name.replace(/\.json$/, '');
        if (!name.endsWith('.json') || !ID_RE.test(id)) continue;
        const db = await readJsonFile<Database | null>(this.fs, this.path(id), null).catch(() => null);
        if (db && typeof db.title === 'string') out.push({ id, title: db.title, rows: Array.isArray(db.rows) ? db.rows.length : 0, updatedAt: db.updatedAt ?? '' });
      }
      return out.sort((a, b) => a.title.localeCompare(b.title));
    });
  }

  load(id: string): Promise<Result<Database>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That database does not exist'));
    return attempt(async () => {
      const db = await readJsonFile<Database | null>(this.fs, this.path(id), null);
      if (!db) throw new Error('That database does not exist');
      const problem = validate({ ...db, id });
      if (problem) throw new Error(`That database file is damaged: ${problem}`);
      return { ...db, id };
    });
  }

  create(title = 'Untitled database'): Promise<Result<Database>> {
    return this.queued(async () => {
      const id = await this.uniqueId();
      const db = starterDatabase(id, title.trim().slice(0, DB_LIMITS.title) || 'Untitled database', this.now().toISOString());
      await this.write(db);
      return db;
    });
  }

  save(db: Database): Promise<Result<Database>> {
    const problem = validate(db);
    if (problem) return Promise.resolve(err(problem));
    return this.queued(async () => {
      try {
        await this.fs.stat(this.path(db.id));
      } catch (e) {
        if (isNotFound(e)) throw new Error('That database was deleted');
        throw e;
      }
      const next: Database = { ...db, schema_version: 1, updatedAt: this.now().toISOString() };
      await this.write(next);
      return next;
    });
  }

  remove(id: string): Promise<Result<void>> {
    if (!ID_RE.test(id)) return Promise.resolve(err('That database does not exist'));
    return this.queued(() => this.fs.remove(this.path(id)));
  }

  private queue: Promise<unknown> = Promise.resolve();

  private queued<T>(fn: () => Promise<T>): Promise<Result<T>> {
    const run = this.queue.then(() => attempt(fn));
    this.queue = run;
    return run;
  }

  private path(id: string): string {
    return joinPath(DIR, `${id}.json`);
  }

  private async write(db: Database): Promise<void> {
    await this.fs.mkdir(DIR);
    await writeJsonFile(this.fs, this.path(db.id), db);
  }

  private async uniqueId(): Promise<string> {
    for (;;) {
      const id = shortId('db-');
      try {
        await this.fs.stat(this.path(id));
      } catch (e) {
        if (isNotFound(e)) return id;
        throw e;
      }
    }
  }
}

function isProperty(p: DbProperty): boolean {
  return !!p && typeof p.id === 'string' && /^[\w-]{1,40}$/.test(p.id) && p.id !== 'title' && typeof p.name === 'string' && p.name.length <= 60 && DB_PROPERTY_TYPES.includes(p.type) && (p.options === undefined || (Array.isArray(p.options) && p.options.every((o) => o && typeof o.id === 'string' && typeof o.name === 'string' && typeof o.tint === 'string')));
}

function isRow(r: DbRow): boolean {
  if (!r || typeof r.id !== 'string' || typeof r.title !== 'string' || r.title.length > DB_LIMITS.cell || typeof r.notes !== 'string' || r.notes.length > DB_LIMITS.notes) return false;
  if (!r.values || typeof r.values !== 'object') return false;
  return Object.values(r.values).every((v) => v === null || typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v.length <= DB_LIMITS.cell) || (Array.isArray(v) && v.every((x) => typeof x === 'string')));
}

function isView(v: DbView): boolean {
  return !!v && typeof v.id === 'string' && typeof v.name === 'string' && DB_VIEW_TYPES.includes(v.type);
}

function validate(db: Database): string | null {
  if (!db || typeof db !== 'object') return 'That is not a database';
  if (!ID_RE.test(db.id)) return 'That database does not exist';
  if (typeof db.title !== 'string' || db.title.length > DB_LIMITS.title) return `Keep the name under ${DB_LIMITS.title} characters`;
  if (!Array.isArray(db.properties) || db.properties.length > DB_LIMITS.properties || !db.properties.every(isProperty)) return 'A property is not in a shape Paroh knows';
  if (new Set(db.properties.map((p) => p.id)).size !== db.properties.length) return 'Two properties share an id';
  if (!Array.isArray(db.rows) || db.rows.length > DB_LIMITS.rows || !db.rows.every(isRow)) return 'A row is not in a shape Paroh knows';
  if (!Array.isArray(db.views) || !db.views.length || db.views.length > DB_LIMITS.views || !db.views.every(isView)) return 'A view is not in a shape Paroh knows';
  return null;
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}
