import { readChoice, setChoice, setFlag, useChoice, useFlag } from '../../app/devicePrefs';

/*
 * How the Notes editor looks on this computer: which view, how wide the page is, and the margin line.
 * Reading preferences, kept with the window like the theme, never inside a note.
 */

/** Live: written as it will look (Bear). Source: plain Markdown with line numbers. Split: both side by side (Joplin). */
export type EditorMode = 'live' | 'source' | 'split';
export const EDITOR_MODES: readonly EditorMode[] = ['live', 'source', 'split'];
const MODE_KEY = 'paroh.notes.mode';
export const useEditorMode = () => useChoice<EditorMode>(MODE_KEY, EDITOR_MODES, 'live');
export const setEditorMode = (mode: EditorMode) => setChoice(MODE_KEY, mode);
export const readEditorMode = () => readChoice<EditorMode>(MODE_KEY, EDITOR_MODES, 'live');

/** Readable keeps a comfortable line length; full uses the whole width. */
const WIDE_KEY = 'paroh.notes.wide';
export const useWidePage = () => useFlag(WIDE_KEY, false);
export const setWidePage = (on: boolean) => setFlag(WIDE_KEY, on);

/** Line numbers beside the note (they were the Notepad's, kept under the same key). */
export const LINES_KEY = 'paroh.notepad.lineNumbers';
export const useLineNumbers = () => useFlag(LINES_KEY, false);
export const setLineNumbers = (on: boolean) => setFlag(LINES_KEY, on);

/** The margin line down the left of the page, like a ruled notebook. */
const MARGIN_KEY = 'paroh.notes.margin';
export const useMarginLine = () => useFlag(MARGIN_KEY, true);
export const setMarginLine = (on: boolean) => setFlag(MARGIN_KEY, on);

/**
 * The margin line's colour: one of the named inks, `theme` to match the colour theme's accent, or any
 * `#rrggbb` picked by hand.
 */
export const MARGIN_INKS = [
  { id: 'red', label: 'Notebook red', css: '#d1495b' },
  { id: 'theme', label: 'Match the theme', css: 'var(--accent)' },
  { id: 'blue', label: 'Ink blue', css: '#4a6fa5' },
  { id: 'green', label: 'Sage', css: '#6a994e' },
  { id: 'grey', label: 'Pencil grey', css: '#9b9b97' },
] as const;
const COLOR_KEY = 'paroh.notes.marginColor';
const HEX = /^#[0-9a-f]{6}$/i;
export function useMarginColor(): string {
  const named = MARGIN_INKS.map((i) => i.id as string);
  // Any saved hex is allowed too, so read it as a free choice and check it here.
  const raw = useChoice<string>(COLOR_KEY, [...named, ...readHex()], 'red');
  return raw;
}
function readHex(): string[] {
  try {
    const v = localStorage.getItem(COLOR_KEY);
    return v && HEX.test(v) ? [v] : [];
  } catch {
    return [];
  }
}
export function setMarginColor(value: string): void {
  if (MARGIN_INKS.some((i) => i.id === value) || HEX.test(value)) setChoice(COLOR_KEY, value);
}
/** The CSS colour for a saved choice. */
export function marginCss(value: string): string {
  return MARGIN_INKS.find((i) => i.id === value)?.css ?? (HEX.test(value) ? value : MARGIN_INKS[0].css);
}
