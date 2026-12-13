import { describe, expect, it } from 'vitest';
import { ELEMENTS, searchLibrary, TEMPLATES, TEXT_STYLES } from '../../../src/renderer/features/boards/boardLibrary';
import {
  addMindChild,
  addMindSibling,
  alignItems,
  connectorPath,
  createConnector,
  facingSide,
  fillOf,
  groupItems,
  itemAt,
  mindMap,
  mindMapFromTree,
  paletteFor,
  removeItems,
  settleConnectors,
  shapePath,
  slideOrder,
  ungroupItems,
  unionBounds,
  vote,
  withGroups,
} from '../../../src/renderer/features/boards/boardModel';
import type { BoardItem, ShapeKind } from '../../../src/shared/types/Board';

const box = (id: string, x: number, y: number, w = 100, h = 60): BoardItem => ({ id, type: 'shape', shape: 'rect', x, y, w, h, fill: 'none', stroke: 'ink', text: '' });
const ofType = <T extends BoardItem['type']>(items: BoardItem[], type: T) => items.filter((i): i is Extract<BoardItem, { type: T }> => i.type === type);

describe('connectors', () => {
  it('stick to the facing sides of their items and follow them when they move', () => {
    const a = box('a', 0, 0);
    const b = box('b', 300, 0);
    const c = createConnector({ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 0 });
    let items = settleConnectors([a, b, c]);
    let link = ofType(items, 'connector')[0];
    expect([link.from.x, link.from.y, link.to.x, link.to.y]).toEqual([100, 30, 300, 30]);
    items = settleConnectors(items.map((i) => (i.id === 'b' ? { ...i, x: 0, y: 300 } : i)));
    link = ofType(items, 'connector')[0];
    expect([link.from.x, link.from.y, link.to.x, link.to.y]).toEqual([50, 60, 50, 300]);
    expect(settleConnectors(items)).toBe(items);
  });

  it('route elbows at right angles and curves out of the sides', () => {
    expect(facingSide({ x: 0, y: 0, w: 400, h: 50 }, { x: 150, y: 120 })).toBe('bottom');
    const elbow = connectorPath('elbow', { x: 0, y: 0, side: 'right' }, { x: 200, y: 100, side: 'left' });
    expect(elbow.d).toBe('M0,0 L100,0 L100,100 L200,100');
    expect(elbow.endAngle).toBeCloseTo(0);
    const curve = connectorPath('curve', { x: 0, y: 0, side: 'bottom' }, { x: 0, y: 300, side: 'top' });
    expect(curve.d.startsWith('M0,0 C0,')).toBe(true);
    expect(curve.endAngle).toBeCloseTo(Math.PI / 2);
  });

  it('go when the item they hang on is deleted, while locked items stay', () => {
    const items = settleConnectors([box('a', 0, 0), { ...box('b', 300, 0), locked: true }, createConnector({ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 0 })]);
    const left = removeItems(items, new Set(['a', 'b']));
    expect(left.map((i) => i.id)).toEqual(['b']);
  });
});

describe('selection helpers', () => {
  it('groups, ungroups and widens a click to the whole group', () => {
    const items = groupItems([box('a', 0, 0), box('b', 200, 0), box('c', 400, 0)], new Set(['a', 'b']));
    expect([...withGroups(items, new Set(['a']))].sort()).toEqual(['a', 'b']);
    expect(ungroupItems(items, new Set(['a', 'b'])).every((i) => !i.group)).toBe(true);
  });

  it('aligns edges and spreads items evenly', () => {
    const items = [box('a', 0, 0), box('b', 50, 100), box('c', 400, 30, 40)];
    const left = alignItems(items, new Set(['a', 'b', 'c']), 'left');
    expect(left.map((i) => i.x)).toEqual([0, 0, 0]);
    const spread = alignItems([box('a', 0, 0), box('b', 120, 0), box('c', 400, 0)], new Set(['a', 'b', 'c']), 'spread-x');
    expect(spread.map((i) => i.x)).toEqual([0, 200, 400]);
  });

  it('counts votes and picks the topmost item, frames last', () => {
    let items: BoardItem[] = [{ id: 'f', type: 'frame', x: -100, y: -100, w: 600, h: 400, title: 'S', color: '#fff' }, box('a', 0, 0)];
    items = vote(vote(items, 'a', 1), 'a', 1);
    expect((items[1] as { votes?: number }).votes).toBe(2);
    expect((vote(vote(items, 'a', -1), 'a', -1)[1] as { votes?: number }).votes).toBeUndefined();
    expect(itemAt(items, { x: 10, y: 10 })?.id).toBe('a');
    expect(itemAt(items, { x: 300, y: 200 })?.id).toBe('f');
    expect(itemAt(items, { x: 900, y: 900 })).toBeNull();
  });

  it('presents frames row by row', () => {
    const f = (id: string, x: number, y: number): BoardItem => ({ id, type: 'frame', x, y, w: 300, h: 200, title: id, color: '#fff' });
    expect(slideOrder([f('c', 0, 500), f('b', 400, 10), f('a', 0, 0)]).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('mind maps', () => {
  it('branch to alternating sides of the root, and onward from a branch', () => {
    const items = mindMap({ x: 0, y: 0 }, 'Paroh', ['A', 'B', 'C', 'D']);
    const nodes = ofType(items, 'shape');
    const root = nodes[0];
    const kids = nodes.slice(1);
    expect(kids.filter((k) => k.x > root.x).length).toBe(2);
    expect(kids.filter((k) => k.x < root.x).length).toBe(2);
    const right = kids.find((k) => k.x > root.x)!;
    const grown = addMindChild(items, right.id, 'deeper')!;
    const child = grown.items.find((i) => i.id === grown.id)!;
    expect(child.x).toBeGreaterThan(right.x + right.w);
    const sib = addMindSibling(grown.items, grown.id)!;
    const sibling = sib.items.find((i) => i.id === sib.id)!;
    expect(sibling.x).toBe(child.x);
    expect(sibling.y).toBeGreaterThan(child.y);
  });
});

describe('AI mind maps', () => {
  it('lays a two-level tree out on both sides with nothing overlapping', () => {
    const tree = { title: 'Launch', children: ['A', 'B', 'C', 'D', 'E'].map((t, i) => ({ title: t, children: Array.from({ length: i % 3 }, (_, j) => ({ title: `${t}${j}` })) })) };
    const items = mindMapFromTree({ x: 0, y: 0 }, tree);
    const nodes = ofType(items, 'shape');
    expect(nodes).toHaveLength(1 + 5 + 0 + 1 + 2 + 0 + 1);
    expect(ofType(items, 'connector')).toHaveLength(nodes.length - 1);
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const [a, b] = [nodes[i], nodes[j]];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.text} and ${b.text} overlap`).toBe(false);
      }
    const root = nodes[0];
    expect(nodes.filter((n) => n.x > root.x + root.w).length).toBeGreaterThan(0);
    expect(nodes.filter((n) => n.x + n.w < root.x).length).toBeGreaterThan(0);
  });
});

describe('library', () => {
  it('draws every shape outline without gaps in the numbers', () => {
    for (const s of ['rect', 'ellipse', 'diamond', 'triangle', 'hexagon', 'star', 'pill', 'bubble'] as ShapeKind[]) {
      const d = shapePath(s, 200, 140);
      expect(d.startsWith('M')).toBe(true);
      expect(d).not.toMatch(/NaN|Infinity/);
    }
  });

  it('builds every element, text style and template around the point asked for', () => {
    const at = { x: 1000, y: -500 };
    for (const e of [...ELEMENTS, ...TEXT_STYLES, ...TEMPLATES]) {
      const items = e.make(at, '12 December 2026');
      expect(items.length).toBeGreaterThan(0);
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
      expect(JSON.stringify(items)).not.toMatch(/NaN|null/);
      const ids = new Set(items.map((i) => i.id));
      for (const c of ofType(items, 'connector')) for (const end of [c.from, c.to]) if (end.id) expect(ids.has(end.id)).toBe(true);
      const b = unionBounds(items)!;
      expect(Math.abs(b.x + b.w / 2 - at.x)).toBeLessThan(260);
      expect(Math.abs(b.y + b.h / 2 - at.y)).toBeLessThan(260);
    }
    expect(TEMPLATES.map((t) => t.name)).toEqual(['Kanban', 'Flowchart', 'Mind map', 'Retro', 'SWOT', 'User journey', 'Weekly plan', 'Brainstorm']);
  });

  it('searches by every word', () => {
    expect(searchLibrary('bar chart').elements.map((e) => e.name)).toEqual(['Bar chart']);
    expect(searchLibrary('plan').templates.map((t) => t.name)).toEqual(['Weekly plan']);
    expect(searchLibrary('mono').text.map((t) => t.name)).toEqual(['Mono label']);
  });

  it('paints B&W paper in one ink', () => {
    const bw = paletteFor('bw');
    expect(fillOf('#fde68a', bw)).toBe('#ffffff');
    expect(fillOf('ink', bw)).toBe('#0b0b0b');
    expect(fillOf('#fde68a', paletteFor('theme'))).toBe('#fde68a');
  });
});
