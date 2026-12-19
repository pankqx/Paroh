import { useSyncExternalStore, type CSSProperties } from 'react';

/**
 * How the journal page looks on this device: how wide it is, what the paper is like, the writing font,
 * its size and spacing, and two calm modes (focus and typewriter). Saved in localStorage, never in the
 * entry, so the same words read well on a laptop and a phone.
 */
export type PageWidth = 'a5' | 'column' | 'wide' | 'full';
export type PagePaper = 'plain' | 'lined' | 'dots' | 'grid';
export type PageFont = 'serif' | 'sans' | 'mono' | 'hand';

export interface PageStyle {
  width: PageWidth;
  paper: PagePaper;
  font: PageFont;
  /** Text size in px. */
  size: number;
  /** Line height. */
  leading: number;
  /** Dims every paragraph but the one you are writing. */
  focus: boolean;
  /** Keeps the line you are writing in the middle of the window. */
  typewriter: boolean;
}

export const PAGE_WIDTHS: { id: PageWidth; label: string; px: number | null }[] = [
  // A sheet of A5 paper (148 × 210 mm), with a fold line at each page.
  { id: 'a5', label: 'A5', px: 560 },
  { id: 'column', label: 'Column', px: 700 },
  { id: 'wide', label: 'Wide', px: 980 },
  { id: 'full', label: 'Full', px: null },
];
export const PAGE_PAPERS: { id: PagePaper; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'lined', label: 'Lined' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
];
export const PAGE_FONTS: { id: PageFont; label: string; family: string }[] = [
  { id: 'serif', label: 'Serif', family: "'Newsreader Variable', 'Fraunces Variable', Georgia, serif" },
  { id: 'sans', label: 'Sans', family: "'Inter Variable', system-ui, sans-serif" },
  { id: 'mono', label: 'Mono', family: "'Geist Mono Variable', ui-monospace, monospace" },
  { id: 'hand', label: 'Hand', family: "'Caveat Variable', 'Segoe Print', cursive" },
];
export const SIZE_RANGE = { min: 12, max: 32 } as const;
export const LEADING_RANGE = { min: 1.4, max: 2.2 } as const;

export const DEFAULT_PAGE: PageStyle = { width: 'wide', paper: 'plain', font: 'serif', size: 19, leading: 1.75, focus: false, typewriter: false };

export const PAGE_KEY = 'paroh.page';

const listeners = new Set<() => void>();
let cache: { raw: string | null; style: PageStyle } | null = null;

const pick = <T extends string>(v: unknown, list: readonly { id: T }[], fallback: T): T => (list.some((x) => x.id === v) ? (v as T) : fallback);
const clamp = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Reads the saved style, mending anything missing or out of range. Exported for tests. */
export function parsePageStyle(raw: string | null): PageStyle {
  let v: Partial<Record<keyof PageStyle, unknown>> = {};
  try {
    v = raw ? (JSON.parse(raw) as typeof v) : {};
  } catch {
    v = {};
  }
  if (!v || typeof v !== 'object') v = {};
  return {
    width: pick(v.width, PAGE_WIDTHS, DEFAULT_PAGE.width),
    paper: pick(v.paper, PAGE_PAPERS, DEFAULT_PAGE.paper),
    font: pick(v.font, PAGE_FONTS, DEFAULT_PAGE.font),
    size: Math.round(clamp(v.size, SIZE_RANGE.min, SIZE_RANGE.max, DEFAULT_PAGE.size)),
    leading: Math.round(clamp(v.leading, LEADING_RANGE.min, LEADING_RANGE.max, DEFAULT_PAGE.leading) * 100) / 100,
    focus: v.focus === true,
    typewriter: v.typewriter === true,
  };
}

export function readPageStyle(): PageStyle {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PAGE_KEY);
  } catch {
    // Private mode: defaults.
  }
  if (!cache || cache.raw !== raw) cache = { raw, style: parsePageStyle(raw) };
  return cache.style;
}

export function setPageStyle(patch: Partial<PageStyle>): void {
  const next = parsePageStyle(JSON.stringify({ ...readPageStyle(), ...patch }));
  try {
    localStorage.setItem(PAGE_KEY, JSON.stringify(next));
  } catch {
    cache = { raw: null, style: next };
  }
  listeners.forEach((l) => l());
}

export function resetPageStyle(): void {
  try {
    localStorage.removeItem(PAGE_KEY);
  } catch {
    // Nothing saved.
  }
  cache = null;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePageStyle(): PageStyle {
  return useSyncExternalStore(subscribe, readPageStyle, readPageStyle);
}

/** The CSS variables and classes that put a style on the page. */
export function pageStyleProps(style: PageStyle): { className: string; style: CSSProperties } {
  const width = PAGE_WIDTHS.find((w) => w.id === style.width)!.px;
  const family = PAGE_FONTS.find((f) => f.id === style.font)!.family;
  // The hand font is small for its size, so it is set a little larger to read the same.
  const size = style.font === 'hand' ? style.size * 1.25 : style.size;
  return {
    className: `page-${style.width} paper-${style.paper} font-${style.font} ${style.focus ? 'focus-mode' : ''} ${style.typewriter ? 'typewriter' : ''}`.trim(),
    style: {
      '--page-width': width ? `${width}px` : '100%',
      '--page-font': family,
      '--page-size': `${size}px`,
      '--page-leading': String(style.leading),
    } as CSSProperties,
  };
}
