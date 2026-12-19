/*
 * Where the floating notes on Home sit. Pure and seeded, so the same notes come back in the same places
 * every time Home opens (and in tests), instead of jumping about on each render.
 */

/** The tool tints the notes are made of (tokens.css), so the page wears the app's own colours. */
export const STICKY_TINTS = ['journal', 'notepad', 'boards', 'pages', 'planner', 'tasks', 'money', 'audio', 'lookback', 'habits', 'today'] as const;
export type StickyTint = (typeof STICKY_TINTS)[number];

/** What is written on a note: a short word, a few lines of "writing", a little drawing, or nothing. */
export type StickyMark = { kind: 'word'; text: string } | { kind: 'lines'; count: number } | { kind: 'doodle'; shape: DoodleShape } | { kind: 'blank' };
export const DOODLES = ['heart', 'star', 'check', 'squiggle', 'sun', 'arrow'] as const;
export type DoodleShape = (typeof DOODLES)[number];

/** 1-3 letter scribbles in the hand font. Kept friendly and wordless enough not to pull the eye. */
const WORDS = ['hi', 'ok', 'do', 'yay', 'joy', 'now', 'tea', 'me', 'a', 'go', 'zz', 'wow'];

export interface StickyNote {
  /** Left and top of the note, as a percentage of the field. */
  x: number;
  y: number;
  /** Side of the square in pixels. */
  size: number;
  /** 0 is far away (small, faint, soft), 2 is close (bigger, clearer, moves more with the pointer). */
  depth: 0 | 1 | 2;
  tint: StickyTint;
  /** Resting tilt in degrees. */
  rotate: number;
  /** How far it drifts (px) and turns (deg) while floating, and how long one drift takes (s). */
  dx: number;
  dy: number;
  dr: number;
  duration: number;
  /** A negative start, so the notes are already mid-drift when Home opens rather than moving in step. */
  delay: number;
  /** Some notes are taped down; some catch the light now and then. */
  tape: boolean;
  sheen: boolean;
  sheenDuration: number;
  sheenDelay: number;
  mark: StickyMark;
}

/** A small seeded random number generator (mulberry32): fast, and good enough for scattering paper. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `count` notes spread evenly over the field: one per cell of a loose grid, nudged about inside its cell
 * so it never looks like a grid. `columns` sets how many cells across.
 */
export function layoutStickies(count: number, columns: number, seed: number): StickyNote[] {
  const rand = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length];
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
  const cols = Math.max(1, Math.round(columns));
  const rows = Math.max(1, Math.ceil(count / cols));
  const notes: StickyNote[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    // Mostly far and middle notes; only a few come close, so the page stays calm.
    const roll = rand();
    const depth: 0 | 1 | 2 = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2;
    const size = Math.round(depth === 0 ? between(26, 36) : depth === 1 ? between(38, 50) : between(52, 64));
    const markRoll = rand();
    const mark: StickyMark =
      markRoll < 0.3
        ? { kind: 'word', text: pick(WORDS) }
        : markRoll < 0.55
          ? { kind: 'lines', count: 2 + Math.floor(rand() * 2) }
          : markRoll < 0.85
            ? { kind: 'doodle', shape: pick(DOODLES) }
            : { kind: 'blank' };
    const duration = between(16, 30);
    const sheenDuration = between(9, 17);
    notes.push({
      x: clamp(((col + between(0.12, 0.88)) / cols) * 100, 1, 97),
      y: clamp(((row + between(0.1, 0.9)) / rows) * 100, 1, 96),
      size,
      depth,
      tint: STICKY_TINTS[(i * 7 + Math.floor(rand() * 3)) % STICKY_TINTS.length],
      rotate: round(between(-14, 14)),
      dx: round(between(-1, 1) * (6 + depth * 5)),
      dy: round(between(-1, 1) * (8 + depth * 6)),
      dr: round(between(1.5, 4)),
      duration: round(duration),
      delay: round(-between(0, duration)),
      tape: rand() < 0.35,
      // Far notes are blurred, so a shine there would be lost; give it to about half of the others.
      sheen: depth > 0 && rand() < 0.5,
      sheenDuration: round(sheenDuration),
      sheenDelay: round(-between(0, sheenDuration)),
      mark,
    });
  }
  return notes;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
