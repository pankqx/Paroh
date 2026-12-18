import { describe, expect, it } from 'vitest';
import { hasTag, libraryList, tagTree } from '../../src/renderer/features/notepad/library';
import type { NoteListItem } from '../../src/shared/types/Note';
import type { PageSummary } from '../../src/shared/types/Page';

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

const page = (id: string, over: Partial<PageSummary> = {}): PageSummary => ({
  id,
  title: `Page ${id}`,
  parent: null,
  order: 0,
  favourite: false,
  tint: 'pages',
  template: false,
  trashedAt: null,
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-01T09:00:00Z',
  links: [],
  databases: [],
  text: '',
  ...over,
});

describe('tagTree', () => {
  it('nests tags by slash and counts each note once per tag', () => {
    const tree = tagTree([note('a', { tags: ['uni/sem 3', 'uni/maths'] }), note('b', { tags: ['uni'] }), note('c', { tags: ['home'] }), note('d', { tags: ['uni'], archived: true })]);
    expect(tree.map((t) => [t.name, t.count])).toEqual([
      ['home', 1],
      ['uni', 2],
    ]);
    expect(tree[1].children.map((t) => t.path)).toEqual(['uni/maths', 'uni/sem 3']);
  });

  it('matches a tag and every tag under it, but not a tag that only starts the same', () => {
    expect(hasTag(['uni/sem 3'], 'uni')).toBe(true);
    expect(hasTag(['university'], 'uni')).toBe(false);
  });
});

describe('libraryList', () => {
  const notes = [note('n1', { updatedAt: '2026-12-03T00:00:00Z', folder: 'Uni', tags: ['uni'] }), note('n2', { updatedAt: '2026-12-01T00:00:00Z', pinned: true })];
  const pages = [page('p1', { updatedAt: '2026-12-02T00:00:00Z', text: 'reading list' }), page('t', { template: true }), page('x', { trashedAt: '2026-12-02T00:00:00Z' }), page('s', { favourite: true })];

  it('mixes notes and pages, pinned and starred first, then the newest', () => {
    expect(libraryList(notes, pages, 'all', '', null, null).map((i) => i.id)).toEqual(['s', 'n2', 'n1', 'p1']);
  });

  it('shows the notes and pages filed in an open folder, and notes only for a tag', () => {
    expect(libraryList(notes, pages, 'all', '', 'Uni', null).map((i) => i.id)).toEqual(['n1']);
    const filed = [...pages, page('p2', { folder: 'Uni/Sem 3', updatedAt: '2026-12-04T00:00:00Z' })];
    expect(libraryList(notes, filed, 'all', '', 'Uni', null).map((i) => i.id)).toEqual(['p2', 'n1']);
    expect(libraryList(notes, filed, 'pages', '', 'Uni', null).map((i) => i.id)).toEqual(['p2']);
    expect(libraryList(notes, filed, 'all', '', null, 'uni').map((i) => i.id)).toEqual(['n1']);
  });

  it('searches pages as well as notes, and the Pages filter shows pages only', () => {
    expect(libraryList(notes, pages, 'all', 'reading', null, null).map((i) => i.id)).toEqual(['p1']);
    expect(libraryList(notes, pages, 'pages', '', null, null).map((i) => i.kind)).toEqual(['page', 'page']);
    expect(libraryList(notes, pages, 'voice', '', null, null)).toEqual([]);
  });
});
