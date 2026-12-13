import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BoardStore } from '../../../src/main/stores/BoardStore';
import { NodeVaultFs } from '../../../src/main/vault/NodeVaultFs';
import type { Board, BoardItem } from '../../../src/shared/types/Board';
import type { Result } from '../../../src/shared/types/Result';

let root: string;
let store: BoardStore;
const value = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const sticky: BoardItem = { id: 'a', type: 'sticky', x: 10, y: 20, w: 200, h: 200, color: '#fde68a', text: 'Idea' };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'paroh-boards-'));
  store = new BoardStore(new NodeVaultFs(root), () => new Date('2026-10-03T09:00:00Z'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('BoardStore', () => {
  it('lists nothing before the first board', async () => {
    expect(value(await store.list())).toEqual([]);
  });

  it('creates boards with readable, unique ids as JSON in boards/', async () => {
    const a = value(await store.create('Trip to the hills'));
    const b = value(await store.create('Trip to the hills'));
    expect(a.id).toBe('trip-to-the-hills');
    expect(b.id).toBe('trip-to-the-hills-2');
    const file = JSON.parse(await readFile(join(root, 'boards', 'trip-to-the-hills.json'), 'utf8')) as Board;
    expect(file).toMatchObject({ schema_version: 1, title: 'Trip to the hills', items: [] });
  });

  it('saves items and summarises boards for the list, newest first', async () => {
    const a = value(await store.create('One'));
    value(await store.create('Two'));
    store = new BoardStore(new NodeVaultFs(root), () => new Date('2026-10-04T09:00:00Z'));
    value(await store.save({ ...a, items: [sticky] }));
    const list = value(await store.list());
    expect(list.map((b) => b.id)).toEqual(['one', 'two']);
    expect(list[0]).toMatchObject({ itemCount: 1, preview: [{ type: 'sticky', x: 10, y: 20, w: 200, h: 200, color: '#fde68a' }] });
    expect(value(await store.load('one')).items).toEqual([sticky]);
  });

  it('refuses unknown items, pictures from outside the journal and odd ids', async () => {
    const b = value(await store.create('Safe'));
    expect((await store.save({ ...b, items: [{ ...sticky, type: 'script' } as unknown as BoardItem] })).ok).toBe(false);
    expect((await store.save({ ...b, items: [{ id: 'i', type: 'image', x: 0, y: 0, w: 1, h: 1, src: '/etc/passwd' }] })).ok).toBe(false);
    expect((await store.save({ ...b, items: [{ ...sticky, x: Number.NaN }] })).ok).toBe(false);
    expect((await store.load('../secrets')).ok).toBe(false);
    expect((await store.save({ ...b, id: '../x' })).ok).toBe(false);
  });

  it('removes a board', async () => {
    const b = value(await store.create('Gone'));
    value(await store.remove(b.id));
    expect(value(await store.list())).toEqual([]);
  });

  it('keeps the new kinds of items and refuses ones it cannot trust', async () => {
    const board = value(await store.create('Plan'));
    const items: BoardItem[] = [
      sticky,
      { id: 'b', type: 'shape', shape: 'hexagon', x: 300, y: 0, w: 190, h: 160, fill: 'none', stroke: 'ink', text: 'Build', dash: true, mind: true },
      { id: 'c', type: 'connector', from: { id: 'a', x: 210, y: 120 }, to: { id: 'b', x: 300, y: 80 }, style: 'elbow', head: 'end', color: 'ink', x: 210, y: 80, w: 90, h: 40, label: 'next' },
      { id: 'd', type: 'chart', kind: 'bar', title: 'Week', values: [1, 2, 3], labels: ['M', 'T', 'W'], color: 'accent', x: 0, y: 300, w: 320, h: 220 },
      { id: 'e', type: 'table', cells: [['a', 'b'], ['c', 'd']], x: 400, y: 300, w: 300, h: 120 },
      { id: 'f', type: 'timer', seconds: 300, x: 0, y: 600, w: 150, h: 64, locked: true, group: 'g1' },
      { id: 'g', type: 'comment', text: 'Check this', x: 50, y: 50, w: 30, h: 30 },
      { id: 'h', type: 'sticker', icon: 'heart', color: 'ink', x: 500, y: 600, w: 72, h: 72 },
    ];
    const saved = value(await store.save({ ...board, tone: 'bw', items }));
    expect(saved.tone).toBe('bw');
    expect(value(await store.load(board.id)).items).toEqual(items);
    const summary = value(await store.list())[0];
    expect(summary.preview.map((p) => p.type)).not.toContain('connector');

    const bad = async (item: BoardItem, why: RegExp) => {
      const r = await store.save({ ...board, items: [item] });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(why);
    };
    await bad({ id: 'x', type: 'image', src: 'media/../../etc/passwd', x: 0, y: 0, w: 1, h: 1 }, /journal folder/);
    await bad({ id: 'x', type: 'image', src: 'https://example.com/a.png', x: 0, y: 0, w: 1, h: 1 }, /journal folder/);
    await bad({ id: 'x', type: 'connector', from: { x: Number.NaN, y: 0 }, to: { x: 1, y: 1 }, style: 'straight', head: 'end', color: 'ink', x: 0, y: 0, w: 1, h: 1 }, /no ends/);
    await bad({ id: 'x', type: 'table', cells: Array.from({ length: 41 }, () => ['']), x: 0, y: 0, w: 1, h: 1 }, /40 rows/);
    await bad({ id: 'x', type: 'chart', kind: 'bar', title: '', values: [1, Number.POSITIVE_INFINITY], labels: [], color: 'ink', x: 0, y: 0, w: 1, h: 1 }, /cannot draw/);
    await bad({ id: 'x', type: 'timer', seconds: 0, x: 0, y: 0, w: 1, h: 1 }, /up to a day/);
    await bad({ id: 'x', type: 'shape', shape: 'cloud' as 'rect', fill: 'none', stroke: 'ink', text: '', x: 0, y: 0, w: 1, h: 1 }, /shape/);
    const r = await store.save({ ...board, tone: 'neon' as 'bw', items: [] });
    expect(r.ok).toBe(false);
  });
});

