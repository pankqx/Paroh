import { useSyncExternalStore, type CSSProperties } from 'react';

/*
 * How notes and pages look on this computer: the text size, the paper (plain, lines, dots or a grid),
 * the writing font, and the sheet (one long page, or A5 sheets like a notebook). One setting for both, so
 * a quick note and a long page read the same. Kept with the window, never inside a note.
 */

export type WritingPaper = 'plain' | 'lined' | 'dots' | 'grid';
export type WritingSheet = 'long' | 'a5';
export type WritingFont = 'sans' | 'serif' | 'mono' | 'hand';

export interface WritingStyle {
  /** Text size in px. */
  size: number;
  paper: WritingPaper;
  sheet: WritingSheet;
  font: WritingFont;
}

export const WRITING_PAPERS: { id: WritingPaper; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'lined', label: 'Lines' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
];
export const WRITING_SHEETS: { id: WritingSheet; label: string; tip: string }[] = [
  { id: 'long', label: 'Long', tip: 'One long page that grows as you write' },
  { id: 'a5', label: 'A5', tip: 'A5 sheets, like a notebook, with a break at each page' },
];
export const WRITING_FONTS: { id: WritingFont; label: string; family: string }[] = [
  { id: 'sans', label: 'Sans', family: "'Inter Variable', system-ui, sans-serif" },
  { id: 'serif', label: 'Serif', family: "'Newsreader Variable', 'Fraunces Variable', Georgia, serif" },
  { id: 'mono', label: 'Mono', family: "'Geist Mono Variable', ui-monospace, monospace" },
  { id: 'hand', label: 'Hand', family: "'Caveat Variable', 'Segoe Print', cursive" },
];
export const WRITING_SIZE = { min: 12, max: 32 } as const;
export const DEFAULT_WRITING: WritingStyle = { size: 18, paper: 'plain', sheet: 'long', font: 'sans' };

export const WRITING_KEY = 'paroh.notes.style';

const listeners = new Set<() => void>();
let cache: { raw: string | null; style: WritingStyle } | null = null;

const pick = <T extends string>(v: unknown, list: readonly { id: T }[], fallback: T): T => (list.some((x) => x.id === v) ? (v as T) : fallback);

/** Reads a saved style, mending anything missing or out of range. Exported for tests. */
export function parseWritingStyle(raw: string | null): WritingStyle {
  let v: Partial<Record<keyof WritingStyle, unknown>> = {};
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (parsed && typeof parsed === 'object') v = parsed as typeof v;
  } catch {
    v = {};
  }
  const size = typeof v.size === 'number' && Number.isFinite(v.size) ? Math.round(Math.min(WRITING_SIZE.max, Math.max(WRITING_SIZE.min, v.size))) : DEFAULT_WRITING.size;
  return {
    size,
    paper: pick(v.paper, WRITING_PAPERS, DEFAULT_WRITING.paper),
    sheet: pick(v.sheet, WRITING_SHEETS, DEFAULT_WRITING.sheet),
    font: pick(v.font, WRITING_FONTS, DEFAULT_WRITING.font),
  };
}

export function readWritingStyle(): WritingStyle {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(WRITING_KEY);
  } catch {
    // Private mode: the defaults.
  }
  if (!cache || cache.raw !== raw) cache = { raw, style: parseWritingStyle(raw) };
  return cache.style;
}

export function setWritingStyle(patch: Partial<WritingStyle>): void {
  const next = parseWritingStyle(JSON.stringify({ ...readWritingStyle(), ...patch }));
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(WRITING_KEY, raw);
  } catch {
    // Kept until Paroh closes.
  }
  cache = { raw, style: next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useWritingStyle(): WritingStyle {
  return useSyncExternalStore(subscribe, readWritingStyle, readWritingStyle);
}

/** The classes and CSS variables that put the style on Notes (and on a page open in Notes). */
export function writingStyleProps(style: WritingStyle): { className: string; style: CSSProperties } {
  const family = WRITING_FONTS.find((f) => f.id === style.font)!.family;
  // The hand font is small for its size, so it is set a little larger to read the same.
  const size = style.font === 'hand' ? style.size * 1.25 : style.size;
  return {
    className: `ws paper-${style.paper} sheet-${style.sheet} wfont-${style.font}`,
    style: { '--ws-size': `${size}px`, '--ws-font': family } as CSSProperties,
  };
}
