import { describe, expect, it } from 'vitest';
import { bounds, buildGraph, seed, settle } from '../../src/renderer/features/notepad/graph';
import type { NoteListItem } from '../../src/shared/types/Note';
import type { PageSummary } from '../../src/shared/types/Page';

const note = (id: string, over: Partial<NoteListItem> = {}): NoteListItem => ({ id, title: `Note ${id}`, text: '', tags: [], pinned: false, archived: false, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', spokenSeconds: 0, words: 0, ...over });
const page = (id: string, over: Partial<PageSummary> = {}): PageSummary => ({ id, title: `Page ${id}`, parent: null, order: 0, favourite: false, tint: 'pages', template: false, trashedAt: null, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', links: [], databases: [], text: '', ...over });

describe('the notes graph', () => {
  const items = [note('a', { title: 'Photosynthesis', folder: 'Uni/Biology', text: 'See [[Cell walls]] and [[Nowhere]]', tags: ['bio'] }), note('b', { title: 'Groceries' }), note('z', { archived: true, folder: 'Old' })];
  const pages = [page('p', { title: 'Cell walls', folder: 'Uni', links: ['photosynthesis'] })];

  it('joins folders to what they hold, and notes and pages to what they link', () => {
    const g = buildGraph(items, pages, ['Uni'], { folders: true, tags: false });
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['f:Uni', 'f:Uni/Biology', 'n:a', 'n:b', 'p:p']);
    expect(g.edges).toEqual(
      expect.arrayContaining([
        { from: 'f:Uni', to: 'f:Uni/Biology', kind: 'holds' },
        { from: 'f:Uni/Biology', to: 'n:a', kind: 'holds' },
        { from: 'f:Uni', to: 'p:p', kind: 'holds' },
      ]),
    );
    // A link both ways is drawn once, and a link to nothing is left out.
    expect(g.edges.filter((e) => e.kind === 'link')).toHaveLength(1);
  });

  it('adds tags only when asked, and can leave folders out', () => {
    const g = buildGraph(items, pages, [], { folders: false, tags: true });
    expect(g.nodes.some((n) => n.kind === 'folder')).toBe(false);
    expect(g.edges.filter((e) => e.kind === 'tag')).toEqual([{ from: 't:bio', to: 'n:a', kind: 'tag' }]);
  });

  it('settles into a picture where no two boxes sit on top of each other', () => {
    const g = buildGraph(items, pages, ['Uni'], { folders: true, tags: true });
    seed(g);
    settle(g);
    for (const a of g.nodes)
      for (const b of g.nodes) {
        if (a === b) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40);
      }
    const box = bounds(g);
    expect(box.w).toBeLessThan(2000);
  });
});
