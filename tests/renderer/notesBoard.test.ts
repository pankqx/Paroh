import { describe, expect, it } from 'vitest';
import { boardCards, boardColumns } from '../../src/renderer/features/notepad/NoteBoard';
import { blocksToMarkdown, markdownToBlocks } from '../../src/shared/noteMarkdown';
import { marginCss } from '../../src/renderer/features/notepad/notePrefs';
import type { NoteListItem } from '../../src/shared/types/Note';

const note = (id: string, over: Partial<NoteListItem> = {}): NoteListItem => ({
  id,
  title: `Note ${id}`,
  text: '',
  tags: [],
  pinned: false,
  archived: false,
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-01T09:00:00Z',
  spokenSeconds: 0,
  words: 0,
  ...over,
});

const notes = [
  note('a', { folder: 'Uni', updatedAt: '2026-12-10T09:00:00Z' }),
  note('b', { folder: 'Uni/Semester 3/Physics', updatedAt: '2026-12-12T09:00:00Z' }),
  note('c', { folder: 'Uni/Semester 3', pinned: true }),
  note('d'),
  note('e', { folder: 'Home', archived: true }),
];
const folders = ['Home', 'Uni', 'Uni/Semester 3', 'Uni/Semester 3/Physics'];

describe('the notes board', () => {
  it('shows one column per top folder, holding the notes in every folder under it', () => {
    const cols = boardColumns(boardCards(notes, []), folders, null);
    expect(cols.map((c) => c.name)).toEqual(['Pinned', 'Recent', 'Home', 'Uni', 'Not in a folder']);
    const uni = cols.find((c) => c.name === 'Uni')!;
    // Pinned first, then newest; the deep Physics note is still here, not lost three folders down.
    expect(uni.cards.map((c) => c.id)).toEqual(['c', 'b', 'a']);
    expect(uni.deeper).toBe(true);
    // Archived notes stay off the board.
    expect(cols.find((c) => c.name === 'Home')!.cards).toEqual([]);
    expect(cols.at(-1)!.cards.map((c) => c.id)).toEqual(['d']);
  });

  it('opens a folder as a board of its own folders', () => {
    const cols = boardColumns(boardCards(notes, []), folders, 'Uni');
    expect(cols.map((c) => c.name)).toEqual(['In Uni', 'Semester 3']);
    expect(cols[0].cards.map((c) => c.id)).toEqual(['a']);
    expect(cols[1].cards.map((c) => c.id)).toEqual(['c', 'b']);
    expect(cols[1].folder).toBe('Uni/Semester 3');
  });

  it('filters every column by words, and drops Recent while filtering', () => {
    const cols = boardColumns(boardCards([note('x', { title: 'Photosynthesis', folder: 'Uni' }), note('y', { title: 'Groceries' })], []), ['Uni'], null, 'photo');
    expect(cols.map((c) => [c.name, c.cards.length])).toEqual([
      ['Uni', 1],
      ['Not in a folder', 0],
    ]);
  });
});

describe('Source view', () => {
  it('reads typed Markdown back into the same note', () => {
    const md = '## Key ideas\n\n- one\n- two\n\n- [x] done\n- [ ] next\n\n> a tip';
    const blocks = markdownToBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual(['h', 'ul', 'ul', 'todo', 'todo', 'quote']);
    expect(markdownToBlocks(blocksToMarkdown(blocks)).map((b) => [b.type, b.text, b.checked])).toEqual(blocks.map((b) => [b.type, b.text, b.checked]));
  });
});

describe('the margin line', () => {
  it('takes a named ink, the theme colour or any picked colour', () => {
    expect(marginCss('red')).toBe('#d1495b');
    expect(marginCss('theme')).toBe('var(--accent)');
    expect(marginCss('#123abc')).toBe('#123abc');
    // Anything else falls back to notebook red.
    expect(marginCss('url(x)')).toBe('#d1495b');
  });
});
