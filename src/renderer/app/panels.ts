import { useCallback, useSyncExternalStore } from 'react';
import type { View } from './App';
import { readFlag, setFlag, useFlag } from './devicePrefs';
import { shortcutFor, shortcutLabel } from './keymap';
import type { Keymap, ShortcutId } from '../domain/shortcuts';

/*
 * Every side panel in Paroh can be hidden, like the sidebars in a code editor. Each screen says which
 * panels it has; whether each one is open is remembered per screen on this computer. Focus mode hides
 * all of them at once, along with the menu and the top bar, and is not remembered: Paroh always opens
 * with its frame showing.
 */

export type PanelSide = 'left' | 'right' | 'bottom';
export type PanelScreen = 'notes' | 'pages' | 'calendar';

interface PanelInfo {
  /** Named in the toggle's tooltip: "Hide the notes list". */
  label: string;
  /** The key it is saved under. Notes and pages share the list on the left. */
  key: string;
  /** Open on a fresh install. */
  fallback: boolean;
}

export const PANELS: Record<PanelScreen, Partial<Record<PanelSide, PanelInfo>>> = {
  notes: {
    left: { label: 'notes list', key: 'paroh.panel.notes.left', fallback: true },
    right: { label: 'AI tools and Read aloud', key: 'paroh.panel.notes.right', fallback: true },
    // Folded, the dictation bar is one slim line with the mic; it opens again while you dictate.
    bottom: { label: 'dictation bar', key: 'paroh.panel.notes.bottom', fallback: true },
  },
  pages: {
    left: { label: 'notes list', key: 'paroh.panel.notes.left', fallback: true },
    right: { label: 'page details', key: 'paroh.panel.pages.right', fallback: true },
  },
  calendar: {
    left: { label: 'year and months', key: 'paroh.panel.calendar.left', fallback: true },
    right: { label: 'day panel', key: 'paroh.panel.calendar.right', fallback: true },
  },
};

/** Which screen's panels the view shows, if it has any. */
export function screenOf(view: View): PanelScreen | null {
  if (view.name === 'notepad') return 'notes';
  if (view.name === 'pages') return 'pages';
  if (view.name === 'planner') return 'calendar';
  return null;
}

export function panelOpen(screen: PanelScreen, side: PanelSide): boolean {
  const p = PANELS[screen][side];
  return p ? readFlag(p.key, p.fallback) : false;
}

export function setPanel(screen: PanelScreen, side: PanelSide, open: boolean): void {
  const p = PANELS[screen][side];
  if (p) setFlag(p.key, open);
}

export function togglePanel(screen: PanelScreen, side: PanelSide): void {
  setPanel(screen, side, !panelOpen(screen, side));
}

/** Whether one panel is open, live: flipping it anywhere (a button, a shortcut) updates every reader. */
export function usePanel(screen: PanelScreen, side: PanelSide): [boolean, (open: boolean) => void] {
  const p = PANELS[screen][side];
  const open = useFlag(p?.key ?? 'paroh.panel.none', p?.fallback ?? false);
  const set = useCallback((on: boolean) => setPanel(screen, side, on), [screen, side]);
  return [open, set];
}

/** The menu itself, the sidebar or the floating menu along the bottom, hidden for a wider page. */
export const NAV_HIDDEN_KEY = 'paroh.panel.nav.hidden';
export const useNavHidden = () => useFlag(NAV_HIDDEN_KEY, false);
export const toggleNav = () => setFlag(NAV_HIDDEN_KEY, !readFlag(NAV_HIDDEN_KEY, false));

/* Focus mode: for this run of Paroh only. */
let focus = false;
const focusListeners = new Set<() => void>();
export function setFocusMode(on: boolean): void {
  if (focus === on) return;
  focus = on;
  focusListeners.forEach((l) => l());
}
export const toggleFocusMode = () => setFocusMode(!focus);
export function useFocusMode(): boolean {
  return useSyncExternalStore(
    (l) => {
      focusListeners.add(l);
      return () => focusListeners.delete(l);
    },
    () => focus,
  );
}

/**
 * Ctrl+\ (left panel), Ctrl+Shift+\ (right panel), Ctrl+J (bottom bar), Ctrl+Alt+\ (the menu), Ctrl+. (focus
 * mode) on a fresh install; Settings → Keyboard shortcuts can change any of them (`keymap.ts`).
 */
export type PanelShortcut = 'left' | 'right' | 'bottom' | 'nav' | 'focus';
const PANEL_ACTIONS: Record<PanelShortcut, ShortcutId> = { left: 'panelLeft', right: 'panelRight', bottom: 'panelBottom', nav: 'nav', focus: 'focus' };

export function panelShortcut(e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'code' | 'key'>): PanelShortcut | null {
  const id = shortcutFor(e);
  if (!id) return null;
  return (Object.keys(PANEL_ACTIONS) as PanelShortcut[]).find((p) => PANEL_ACTIONS[p] === id) ?? null;
}

/** The keys for each panel toggle as they are set now, for tooltips. */
export function panelKeys(map?: Keymap): Record<PanelShortcut, string> {
  return {
    left: shortcutLabel('panelLeft', map),
    right: shortcutLabel('panelRight', map),
    bottom: shortcutLabel('panelBottom', map),
    nav: shortcutLabel('nav', map),
    focus: shortcutLabel('focus', map),
  };
}
