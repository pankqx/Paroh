import { useSyncExternalStore } from 'react';

/**
 * Appearance: a colour palette and a type style. Both are per-device choices (like a reading lamp),
 * so they live in localStorage rather than the vault, and are applied to <html> before the first render
 * so there is never a flash of the wrong look.
 */
export type Palette = 'paper' | 'snow' | 'night' | 'forest' | 'sage' | 'ocean' | 'dusk' | 'filament' | 'pixels';
export type TypeStyle = 'book' | 'calm' | 'modern' | 'warm';
/** Light or dark, derived from the palette for the few rules that care (and the OS title bar). */
export type Theme = 'light' | 'dark';

export interface PaletteInfo {
  id: Palette;
  label: string;
  mode: Theme;
  description: string;
  /** Ground, text and accent: drawn as the little swatch in pickers. */
  swatch: [string, string, string];
}

export const PALETTES: PaletteInfo[] = [
  { id: 'paper', label: 'Paper', mode: 'light', description: 'Warm, soft paper and ink. Easy on the eyes all day.', swatch: ['#f6f4ee', '#1d1c1a', '#2f4b6e'] },
  { id: 'snow', label: 'Snow', mode: 'light', description: 'Clean white and black, like the Planzer planner.', swatch: ['#ffffff', '#111111', '#5b7c99'] },
  { id: 'night', label: 'Night', mode: 'dark', description: 'Soft graphite with a warm gold light, for late writing.', swatch: ['#18181b', '#ebe8e2', '#d4b06a'] },
  { id: 'forest', label: 'Forest', mode: 'dark', description: 'Deep green, mint text, a soft lime light.', swatch: ['#0f3b2d', '#e9f3ec', '#c6ec8c'] },
  { id: 'sage', label: 'Sage', mode: 'light', description: 'For daylight: pale sage paper, never pure white.', swatch: ['#dfe8de', '#16301f', '#2d6a4b'] },
  { id: 'ocean', label: 'Ocean', mode: 'dark', description: 'Deep teal with sea-glass green.', swatch: ['#0c2d34', '#e3f1f1', '#86dccd'] },
  { id: 'dusk', label: 'Dusk', mode: 'dark', description: 'Soft indigo night with lavender.', swatch: ['#1c1a30', '#eeedf8', '#bba9ff'] },
  { id: 'filament', label: 'Filament', mode: 'dark', description: 'Violet night with rays of light from below.', swatch: ['#08060d', '#f7f2ff', '#ff7fe3'] },
  { id: 'pixels', label: 'Pixels', mode: 'dark', description: 'Arcade black, a fine grid, pixel headings.', swatch: ['#060606', '#f4f4f4', '#ff7a52'] },
];

export interface TypeStyleInfo {
  id: TypeStyle;
  label: string;
  description: string;
  /** CSS font-family used to draw the "Aa" sample. */
  sample: string;
}

export const TYPE_STYLES: TypeStyleInfo[] = [
  { id: 'book', label: 'Book', description: 'Newsreader for writing and titles, Inter for the rest.', sample: "'Newsreader Variable', Georgia, serif" },
  { id: 'calm', label: 'Calm', description: 'Instrument Serif titles, Geist text.', sample: "'Instrument Serif', Georgia, serif" },
  { id: 'modern', label: 'Modern', description: 'Sora for everything, soft and geometric.', sample: "'Sora Variable', 'Sora', sans-serif" },
  { id: 'warm', label: 'Warm', description: 'Fraunces titles, Inter text.', sample: "'Fraunces Variable', Georgia, serif" },
];

export const DEFAULT_PALETTE: Palette = 'paper';
export const DEFAULT_TYPE: TypeStyle = 'book';

const PALETTE_KEY = 'paroh.palette';
const TYPE_KEY = 'paroh.type';
/** Paroh 1 stored 'light' or 'dark' here (Ivory and Midnight, now retired). */
const LEGACY_THEME_KEY = 'paroh.theme';
/** Set once Paroh 3's look has been applied, so the switch to Paper happens one time only. */
const LOOK_V3_KEY = 'paroh.look.v3';

const listeners = new Set<() => void>();

function isPalette(v: unknown): v is Palette {
  return PALETTES.some((p) => p.id === v);
}
function isTypeStyle(v: unknown): v is TypeStyle {
  return TYPE_STYLES.some((t) => t.id === v);
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage can be blocked (private window); the defaults are the safe answer.
    return null;
  }
}

/** The saved palette, or Paper. */
export function readPalette(): Palette {
  migrateToV3();
  const saved = read(PALETTE_KEY);
  return isPalette(saved) ? saved : DEFAULT_PALETTE;
}

export function readTypeStyle(): TypeStyle {
  migrateToV3();
  const saved = read(TYPE_KEY);
  return isTypeStyle(saved) ? saved : DEFAULT_TYPE;
}

/**
 * Paroh 3 opens in light: the first time it runs, Paper and the Book type replace whatever was picked
 * before. Every palette is still there, and a choice made after that is kept as usual.
 */
function migrateToV3(): void {
  try {
    if (localStorage.getItem(LOOK_V3_KEY)) return;
    localStorage.setItem(LOOK_V3_KEY, '1');
    localStorage.removeItem(PALETTE_KEY);
    localStorage.removeItem(TYPE_KEY);
    localStorage.removeItem(LEGACY_THEME_KEY);
  } catch {
    // Storage blocked: the defaults (Paper and Book) apply anyway.
  }
}

export function paletteMode(palette: Palette): Theme {
  return PALETTES.find((p) => p.id === palette)?.mode ?? 'dark';
}

/** Writes the three switches tokens.css reads. Called before the first render and on every change. */
export function applyAppearance(palette: Palette = readPalette(), type: TypeStyle = readTypeStyle()): void {
  const root = document.documentElement;
  root.dataset.palette = palette;
  root.dataset.theme = paletteMode(palette);
  root.dataset.type = type;
}

function save(key: string, value: string): void {
  // A choice made now is a new choice: the one-time move to Paper must never undo it.
  migrateToV3();
  try {
    localStorage.setItem(key, value);
    localStorage.removeItem(LEGACY_THEME_KEY);
  } catch {
    // Not persisted, but the look still changes for this session.
  }
}

export function setPalette(palette: Palette): void {
  save(PALETTE_KEY, palette);
  applyAppearance(palette, readTypeStyle());
  listeners.forEach((l) => l());
}

export function setTypeStyle(type: TypeStyle): void {
  save(TYPE_KEY, type);
  applyAppearance(readPalette(), type);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppearance(): { palette: Palette; type: TypeStyle; setPalette: (p: Palette) => void; setTypeStyle: (t: TypeStyle) => void } {
  const palette = useSyncExternalStore(subscribe, readPalette);
  const type = useSyncExternalStore(subscribe, readTypeStyle);
  return { palette, type, setPalette, setTypeStyle };
}
