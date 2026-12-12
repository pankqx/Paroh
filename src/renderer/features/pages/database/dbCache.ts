import { useCallback, useSyncExternalStore } from 'react';
import type { Database } from '../../../../shared/types/Database';

/**
 * One copy of each open database for the whole window, so the same database shown on two pages (or
 * in split view) never fights itself. Edits show at once and save a moment later.
 */
interface Snapshot {
  db: Database | null;
  error: string | null;
  saving: boolean;
}

interface Entry {
  snap: Snapshot;
  listeners: Set<() => void>;
  timer?: number;
  chain: Promise<void>;
  loaded: boolean;
}

const SAVE_DELAY_MS = 450;
const entries = new Map<string, Entry>();
const savedListeners = new Set<(db: Database) => void>();

/** Hears about every database saved from this window, so lists can keep names and counts current. */
export function onDatabaseSaved(listener: (db: Database) => void): () => void {
  savedListeners.add(listener);
  return () => savedListeners.delete(listener);
}
const EMPTY: Snapshot = { db: null, error: null, saving: false };

function entry(id: string): Entry {
  let e = entries.get(id);
  if (!e) {
    e = { snap: EMPTY, listeners: new Set(), chain: Promise.resolve(), loaded: false };
    entries.set(id, e);
  }
  return e;
}

function set(id: string, patch: Partial<Snapshot>): void {
  const e = entry(id);
  e.snap = { ...e.snap, ...patch };
  for (const l of e.listeners) l();
}

function load(id: string): void {
  const e = entry(id);
  if (e.loaded) return;
  e.loaded = true;
  void window.paroh.databases.load(id).then((r) => set(id, r.ok ? { db: r.value, error: null } : { error: r.error }));
}

function save(id: string): void {
  const e = entry(id);
  window.clearTimeout(e.timer);
  e.chain = e.chain.then(async () => {
    const db = e.snap.db;
    if (!db) return;
    set(id, { saving: true });
    const r = await window.paroh.databases.save(db);
    set(id, r.ok ? { saving: false, error: null } : { saving: false, error: r.error });
    if (r.ok) for (const l of savedListeners) l(r.value);
  });
}

/** Writes any pending change now (before the window closes, say). */
export function flushDatabases(): void {
  for (const [id, e] of entries) if (e.timer !== undefined) save(id);
}

/** Adds a database made elsewhere (a new one from the slash menu) without reading it back. */
export function primeDatabase(db: Database): void {
  const e = entry(db.id);
  e.loaded = true;
  set(db.id, { db, error: null });
}

export function useDatabase(id: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      const e = entry(id);
      e.listeners.add(listener);
      load(id);
      return () => {
        e.listeners.delete(listener);
      };
    },
    [id],
  );
  const snap = useSyncExternalStore(subscribe, () => entry(id).snap, () => EMPTY);

  const update = useCallback(
    (change: (db: Database) => Database) => {
      const e = entry(id);
      if (!e.snap.db) return;
      set(id, { db: change(e.snap.db) });
      window.clearTimeout(e.timer);
      e.timer = window.setTimeout(() => {
        e.timer = undefined;
        save(id);
      }, SAVE_DELAY_MS);
    },
    [id],
  );

  return { ...snap, update };
}
