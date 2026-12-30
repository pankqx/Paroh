import { useSyncExternalStore } from 'react';
import { actionForCombo, comboFromEvent, displayCombo, resolveKeymap, SHORTCUT_ACTIONS, type KeyLike, type Keymap, type ShortcutId } from '../domain/shortcuts';

/*
 * The keyboard shortcuts in use on this device: the defaults from `domain/shortcuts.ts` with the person's
 * changes from Settings → Keyboard shortcuts on top. Saved in localStorage like the other looks and
 * layout choices, and shared live, so a change in Settings works at once and every tooltip shows it.
 */

export const KEYMAP_KEY = 'paroh.keymap';

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: Keymap = resolveKeymap({});

function readOverrides(): Record<string, string | null> {
  try {
    const raw = localStorage.getItem(KEYMAP_KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Record<string, string | null> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) if (val === null || typeof val === 'string') out[k] = val;
    return out;
  } catch {
    return {};
  }
}

/** The keymap now. Cheap to call on every key press: it re-reads only when the saved value changed. */
export function currentKeymap(): Keymap {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEYMAP_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = resolveKeymap(readOverrides());
  }
  return cached;
}

function save(overrides: Record<string, string | null>): void {
  try {
    if (Object.keys(overrides).length) localStorage.setItem(KEYMAP_KEY, JSON.stringify(overrides));
    else localStorage.removeItem(KEYMAP_KEY);
  } catch {
    // Not saved, but nothing else breaks.
  }
  listeners.forEach((l) => l());
}

/** Gives an action new keys, or none (null). Matching the default stores nothing. */
export function setShortcut(id: ShortcutId, combo: string | null): void {
  const o = readOverrides();
  const fallback = SHORTCUT_ACTIONS.find((a) => a.id === id)?.fallback ?? null;
  if (combo === fallback) delete o[id];
  else o[id] = combo;
  save(o);
}

/** Puts one action back to its default keys. */
export function resetShortcut(id: ShortcutId): void {
  const o = readOverrides();
  delete o[id];
  save(o);
}

/** Every shortcut back to how Paroh came. */
export function resetAllShortcuts(): void {
  save({});
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => (e.key === KEYMAP_KEY || e.key === null) && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useKeymap(): Keymap {
  return useSyncExternalStore(subscribe, currentKeymap);
}

/** Whether this key press is the shortcut for one action. */
export function isShortcut(e: KeyLike, id: ShortcutId): boolean {
  const combo = currentKeymap()[id];
  return !!combo && comboFromEvent(e) === combo;
}

/** The action this key press starts, if any. */
export function shortcutFor(e: KeyLike): ShortcutId | null {
  return actionForCombo(currentKeymap(), comboFromEvent(e));
}

export const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/** The keys of one action for a tooltip, such as "Ctrl+J", or '' when it has none. */
export function shortcutLabel(id: ShortcutId, map: Keymap = currentKeymap()): string {
  const c = map[id];
  return c ? displayCombo(c, isMac) : '';
}

/** The keys of one action for `aria-keyshortcuts`: "Control+K" (or "Meta+K" on a Mac). */
export function ariaKeys(id: ShortcutId, map: Keymap = currentKeymap()): string | undefined {
  const c = map[id];
  return c ? c.replace(/^Ctrl(?=\+)/, isMac ? 'Meta' : 'Control') : undefined;
}

/** "Focus mode (Ctrl+.)", or just "Focus mode" when it has no keys. */
export function withKeys(text: string, id: ShortcutId, map?: Keymap): string {
  const k = shortcutLabel(id, map);
  return k ? `${text} (${k})` : text;
}

/** Ask the shell to open the cheat sheet (Settings has a button for it too). */
export const OPEN_SHORTCUTS = 'paroh:open-shortcuts';
export const openShortcutSheet = () => window.dispatchEvent(new Event(OPEN_SHORTCUTS));
