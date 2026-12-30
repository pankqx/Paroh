import { useSyncExternalStore } from 'react';

/*
 * Small on/off choices kept on this device (like the colour theme), shared live between every part of the
 * window that reads them, so flipping one in Settings changes the rail at once.
 */

const listeners = new Set<() => void>();

export function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === 'on';
  } catch {
    return fallback;
  }
}

export function setFlag(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // Not saved, but the change still holds until Paroh closes.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useFlag(key: string, fallback: boolean): boolean {
  return useSyncExternalStore(subscribe, () => readFlag(key, fallback));
}

/** Labs: tools that work but aren't finished enough for everyone yet. Off until switched on in Settings. */
export const LABS_KEY = 'paroh.labs';
export const useLabs = () => useFlag(LABS_KEY, false);

/* Choices with more than two values, kept the same way. */

export function readChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setChoice(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not saved, but the change still holds until Paroh closes.
  }
  listeners.forEach((l) => l());
}

export function useChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  return useSyncExternalStore(subscribe, () => readChoice(key, allowed, fallback));
}

/**
 * How you get around: a labelled sidebar on the left (the default), or the floating menu along the
 * bottom of the window, like Paroh 2's dock. Settings → Layout.
 */
export type NavStyle = 'sidebar' | 'dock';
export const NAV_STYLES: readonly NavStyle[] = ['sidebar', 'dock'];
export const NAV_KEY = 'paroh.nav';
export const useNavStyle = () => useChoice<NavStyle>(NAV_KEY, NAV_STYLES, 'sidebar');
export const setNavStyle = (style: NavStyle) => setChoice(NAV_KEY, style);

/** The sidebar folded down to icons only, for a wider page. */
export const SIDEBAR_SLIM_KEY = 'paroh.sidebar.slim';
export const useSidebarSlim = () => useFlag(SIDEBAR_SLIM_KEY, false);

/** The Daily English card on Home (a word and a Gen Z word each day). On until switched off in Settings. */
export const HOME_WORDS_KEY = 'paroh.home.words';
export const useHomeWords = () => useFlag(HOME_WORDS_KEY, true);

/** Where the window's own buttons sit: on the right like Ubuntu (the default), or on the left as Mac lights. */
export type WindowButtonsSide = 'right' | 'left';
export const WINDOW_BUTTONS: readonly WindowButtonsSide[] = ['right', 'left'];
export const WINDOW_BUTTONS_KEY = 'paroh.window.buttons';
export const useWindowButtonsSide = () => useChoice<WindowButtonsSide>(WINDOW_BUTTONS_KEY, WINDOW_BUTTONS, 'right');
export const setWindowButtonsSide = (side: WindowButtonsSide) => setChoice(WINDOW_BUTTONS_KEY, side);

/** Page frames: Open (panels meet on thin lines, the default) or Framed (each panel a closed box with rounded
    corners and a small gap between them, like a code editor). */
export type FrameStyle = 'open' | 'framed';
export const FRAME_STYLES: readonly FrameStyle[] = ['open', 'framed'];
export const FRAME_KEY = 'paroh.layout.frames';
export const useFrameStyle = () => useChoice<FrameStyle>(FRAME_KEY, FRAME_STYLES, 'open');
export const setFrameStyle = (style: FrameStyle) => setChoice(FRAME_KEY, style);

/** The opening animation: Full (about 2.5 seconds, the default), Short, or Off. Any key or click skips it. */
export type SplashStyle = 'full' | 'short' | 'off';
export const SPLASH_STYLES: readonly SplashStyle[] = ['full', 'short', 'off'];
export const SPLASH_KEY = 'paroh.splash';
export const readSplashStyle = () => readChoice<SplashStyle>(SPLASH_KEY, SPLASH_STYLES, 'full');
export const useSplashStyle = () => useChoice<SplashStyle>(SPLASH_KEY, SPLASH_STYLES, 'full');
export const setSplashStyle = (style: SplashStyle) => setChoice(SPLASH_KEY, style);
