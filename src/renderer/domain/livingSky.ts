/**
 * The living sky behind Home: which scene and colours a visit gets, how warm the sky grows as the
 * person writes, and the small sums the writing page and the feature reel need. Pure functions only:
 * the drawing itself lives in features/home/LivingSky.tsx.
 */

export type SkyScene = 'ribbons' | 'beams' | 'stars' | 'tide';

export const SKY_SCENES: readonly { id: SkyScene; name: string }[] = [
  { id: 'ribbons', name: 'Northern ribbons' },
  { id: 'beams', name: 'Light beams' },
  { id: 'stars', name: 'Your month in stars' },
  { id: 'tide', name: 'Mood tide' },
];

export interface SkyPalette {
  /** Top and bottom of the night. */
  top: string;
  bottom: string;
  /** Three lights: the scene's main colour, a second one and a sharp accent. */
  lights: [string, string, string];
}

/** Five night palettes, and five dawn ones for the light themes. */
const NIGHT: SkyPalette[] = [
  { top: '#050816', bottom: '#1a1036', lights: ['#5cffc8', '#7a7bff', '#ff6fd8'] },
  { top: '#0a0612', bottom: '#3a0f2a', lights: ['#ff8a5b', '#ff3d7f', '#ffd36e'] },
  { top: '#020c14', bottom: '#08324a', lights: ['#40e0ff', '#7cffb2', '#b18cff'] },
  { top: '#0d0718', bottom: '#2b1458', lights: ['#c18bff', '#ff9ad5', '#6ee7ff'] },
  { top: '#07100c', bottom: '#123a2c', lights: ['#9bffcf', '#ffe27a', '#59c3ff'] },
];
const DAWN: SkyPalette[] = [
  { top: '#1d2448', bottom: '#c97a8a', lights: ['#ffd1a8', '#9fb4ff', '#ffb3d1'] },
  { top: '#202a52', bottom: '#d4906f', lights: ['#ffe0a0', '#ff9a8a', '#b9a4ff'] },
  { top: '#16324a', bottom: '#8fb7c7', lights: ['#c8f2ff', '#ffd6e8', '#a8ffd8'] },
  { top: '#2a2350', bottom: '#b98fc4', lights: ['#ffd6f2', '#bfe8ff', '#ffe1b8'] },
  { top: '#1c3a35', bottom: '#a6c49a', lights: ['#fff1b8', '#c9ffe2', '#ffd0a8'] },
];

export interface SkyChoice {
  scene: SkyScene;
  palette: SkyPalette;
  /** Index into the palette list, so the next visit can avoid it. */
  paletteIndex: number;
}

/**
 * The sky for one visit. `roll` is a number in [0, 1) (Math.random in the app, fixed in tests);
 * the scene and the palette both come from it, and `avoid` (last visit's choice) is never repeated,
 * so every open looks different from the one before.
 */
export function pickSky(roll: number, light: boolean, avoid?: { scene: SkyScene; paletteIndex: number } | null): SkyChoice {
  const r = Math.min(Math.max(roll, 0), 0.999999);
  const n = SKY_SCENES.length;
  let s = Math.floor(r * n);
  if (avoid && SKY_SCENES[s]!.id === avoid.scene) s = (s + 1) % n;
  const list = light ? DAWN : NIGHT;
  let p = Math.floor(((r * 97) % 1) * list.length);
  if (avoid && p === avoid.paletteIndex) p = (p + 1) % list.length;
  return { scene: SKY_SCENES[s]!.id, palette: list[p]!, paletteIndex: p };
}

export function sceneName(scene: SkyScene): string {
  return SKY_SCENES.find((s) => s.id === scene)?.name ?? '';
}

/** Words in a piece of plain text: runs of non-space characters. */
export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

/** How warm the sky has grown, 0 (a quiet night) to 1 (lit up), from the words written this visit. */
export function skyWarmth(words: number): number {
  return Math.min(1, Math.max(0, words) / 120);
}

/** One line about what the sky is doing, shown above the page. */
export function skyLine(words: number): string {
  if (words <= 0) return 'A quiet sky, waiting for your first word';
  if (words < 40) return 'The sky is listening';
  if (words < 120) return 'Your words are warming the sky';
  return 'You lit up the whole sky tonight';
}

/** One star joins the sky for every this-many words. */
export const WORDS_PER_STAR = 5;

/**
 * Today's entry with what was written on Home added after it. Home never rewrites what was already
 * there: the earlier body stays as it was, a blank line apart from the new words.
 */
export function joinDraft(base: string, draft: string): string {
  const add = draft.replace(/\s+$/, '');
  if (!add.trim()) return base;
  const before = base.replace(/\s+$/, '');
  return before ? `${before}\n\n${add}\n` : `${add}\n`;
}

/** Short lines shown under the date, one a day. Sayings are attributed; the rest are Paroh's own. */
export const HOME_LINES: readonly { text: string; by: string }[] = [
  { text: 'Fill your paper with the breathings of your heart.', by: 'William Wordsworth' },
  { text: 'Write it down. It is lighter on the page than in your head.', by: 'Paroh' },
  { text: 'The wound is the place where the light enters you.', by: 'Rumi' },
  { text: 'You don’t have to write well. You only have to write true.', by: 'Paroh' },
  { text: 'Feelings come and go like clouds in a windy sky.', by: 'Thich Nhat Hanh' },
  { text: 'One honest line is enough for today.', by: 'Paroh' },
  { text: 'Nothing in life is to be feared, it is only to be understood.', by: 'Marie Curie' },
  { text: 'Be gentle with the person who is writing this.', by: 'Paroh' },
];

/** The line for a day, the same all day long. `date` is YYYY-MM-DD. */
export function lineFor(date: string): { text: string; by: string } {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HOME_LINES[h % HOME_LINES.length]!;
}

/**
 * Where a card sits in the feature reel: its signed distance from the card in the middle, taking the
 * shorter way round so the reel loops (with 9 cards, card 8 sits just left of card 0).
 */
export function reelOffset(index: number, active: number, count: number): number {
  if (count <= 0) return 0;
  let d = (((index - active) % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}
