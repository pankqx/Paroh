import type { BoardItem, ChartKind, ConnectorStyle, ShapeKind, StickerKind } from '../../../shared/types/Board';
import { createConnector, createItem, mindMap, newId, PAPERS, settleConnectors, unionBounds, type Point } from './boardModel';

/**
 * What the library panel offers: elements to drop on the board, ready-made templates and text styles.
 * Every entry builds plain board items, so a template is just a head start you can change freely.
 */

export type LibraryGroup = 'Shapes' | 'Lines & arrows' | 'Stickers' | 'Charts & widgets';

export interface LibraryElement {
  id: string;
  name: string;
  group: LibraryGroup;
  /** A 24×24 icon path for the panel. */
  icon: string;
  filled?: boolean;
  make: (at: Point, today: string) => BoardItem[];
}

const shape = (kind: ShapeKind) => (at: Point) => [createItem('shape', at, { variant: kind })];
const line = (style: ConnectorStyle, head: 'none' | 'end') => (at: Point) => [createConnector({ x: at.x - 90, y: at.y + (style === 'straight' ? 0 : 40) }, { x: at.x + 90, y: at.y - (style === 'straight' ? 0 : 40) }, style, head)];
const sticker = (icon: StickerKind) => (at: Point) => [createItem('sticker', at, { variant: icon })];
const chart = (kind: ChartKind) => (at: Point) => [createItem('chart', at, { variant: kind })];

export const ELEMENTS: LibraryElement[] = [
  { id: 'rect', name: 'Square', group: 'Shapes', icon: 'M4 4h16v16H4z', make: shape('rect') },
  { id: 'ellipse', name: 'Circle', group: 'Shapes', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', make: shape('ellipse') },
  { id: 'triangle', name: 'Triangle', group: 'Shapes', icon: 'M12 3l10 18H2z', make: shape('triangle') },
  { id: 'diamond', name: 'Diamond', group: 'Shapes', icon: 'M12 2l10 10-10 10L2 12z', make: shape('diamond') },
  { id: 'hexagon', name: 'Hexagon', group: 'Shapes', icon: 'M7 3h10l5 9-5 9H7l-5-9z', make: shape('hexagon') },
  { id: 'star', name: 'Star', group: 'Shapes', icon: 'M12 3l2.6 5.6 6 .7-4.5 4 1.3 6L12 16.5 6.6 19.3l1.3-6L3.4 9.3l6-.7z', make: shape('star') },
  { id: 'pill', name: 'Pill', group: 'Shapes', icon: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z', make: shape('pill') },
  { id: 'bubble', name: 'Speech bubble', group: 'Shapes', icon: 'M4 5h16v11H9l-5 4z', make: shape('bubble') },
  { id: 'line', name: 'Line', group: 'Lines & arrows', icon: 'M4 20L20 4', make: line('straight', 'none') },
  { id: 'arrow', name: 'Arrow', group: 'Lines & arrows', icon: 'M4 12h15M14 7l5 5-5 5', make: line('straight', 'end') },
  { id: 'curve', name: 'Curve', group: 'Lines & arrows', icon: 'M4 18C8 4 16 20 20 6', make: line('curve', 'end') },
  { id: 'elbow', name: 'Elbow', group: 'Lines & arrows', icon: 'M4 6h8v12h8', make: line('elbow', 'end') },
  { id: 'spark', name: 'Spark', group: 'Stickers', filled: true, icon: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', make: sticker('spark') },
  { id: 'check', name: 'Check', group: 'Stickers', icon: 'M5 12l5 5 9-11', make: sticker('check') },
  { id: 'heart', name: 'Heart', group: 'Stickers', filled: true, icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', make: sticker('heart') },
  { id: 'flag', name: 'Flag', group: 'Stickers', icon: 'M5 21V4h12l-2 4 2 4H5', make: sticker('flag') },
  { id: 'bar', name: 'Bar chart', group: 'Charts & widgets', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2', make: chart('bar') },
  { id: 'linechart', name: 'Line chart', group: 'Charts & widgets', icon: 'M3 17l6-6 4 4 8-8', make: chart('line') },
  { id: 'donut', name: 'Donut', group: 'Charts & widgets', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', make: chart('donut') },
  { id: 'progress', name: 'Progress', group: 'Charts & widgets', icon: 'M3 10h18v4H3zM3 10h11v4H3z', make: chart('progress') },
  { id: 'table', name: 'Table', group: 'Charts & widgets', icon: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14', make: (at) => [createItem('table', at)] },
  { id: 'timer', name: 'Timer', group: 'Charts & widgets', icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6', make: (at) => [createItem('timer', at)] },
  { id: 'checklist', name: 'Checklist', group: 'Charts & widgets', icon: 'M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M4 20h16', make: (at) => [createItem('checklist', at)] },
  { id: 'date', name: 'Date stamp', group: 'Charts & widgets', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', make: (at, today) => [createItem('text', at, { variant: 'date', today })] },
];

export const LIBRARY_GROUPS: LibraryGroup[] = ['Shapes', 'Lines & arrows', 'Stickers', 'Charts & widgets'];

// ----- Text styles -----

export interface TextStyle {
  id: string;
  name: string;
  make: (at: Point) => BoardItem[];
}

const text = (t: string, size: number, extra: { serif?: boolean; mono?: boolean; bold?: boolean } = {}) => (at: Point): BoardItem[] => {
  const w = Math.max(220, Math.round(t.length * size * 0.56));
  const h = Math.round(size * 1.5);
  return [{ id: newId(), type: 'text', x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w, h, color: 'ink', text: t, size, ...extra }];
};

export const TEXT_STYLES: TextStyle[] = [
  { id: 'display', name: 'Display title', make: text('Display title', 48, { serif: true }) },
  { id: 'heading', name: 'Big heading', make: text('Big heading', 34, { bold: true }) },
  { id: 'sub', name: 'Subheading', make: text('Subheading', 22, { bold: true }) },
  { id: 'body', name: 'Body text for notes', make: text('Body text for notes', 18) },
  { id: 'mono', name: 'Mono label', make: text('MONO LABEL 01', 14, { mono: true }) },
];

// ----- Templates -----

export interface Template {
  id: string;
  name: string;
  hint: string;
  make: (at: Point, today: string) => BoardItem[];
}

const [BUTTER, PEACH, ROSE, MINT, SKY, LILAC] = PAPERS.map((p) => p.color);

function frame(x: number, y: number, w: number, h: number, title: string, color: string): BoardItem {
  return { id: newId(), type: 'frame', x, y, w, h, title, color };
}
function note(x: number, y: number, t: string, color: string, w = 180, h = 150): BoardItem {
  return { id: newId(), type: 'sticky', x, y, w, h, color, text: t };
}
function box(kind: ShapeKind, x: number, y: number, w: number, h: number, t: string, extra: { fill?: string; dash?: boolean; bold?: boolean } = {}): BoardItem {
  return { id: newId(), type: 'shape', shape: kind, x, y, w, h, fill: extra.fill ?? 'none', stroke: 'ink', text: t, dash: extra.dash, bold: extra.bold };
}
function heading(x: number, y: number, t: string, size = 40): BoardItem {
  return { id: newId(), type: 'text', x, y, w: Math.max(300, t.length * size * 0.5), h: Math.round(size * 1.4), color: 'ink', text: t, size, serif: true };
}
function link(a: BoardItem, b: BoardItem, style: ConnectorStyle = 'straight', label?: string): BoardItem {
  const c = createConnector({ id: a.id, x: a.x, y: a.y }, { id: b.id, x: b.x, y: b.y }, style, 'end');
  return label && c.type === 'connector' ? { ...c, label } : c;
}

/** Moves a set of items so their middle sits on `at`, then lets connectors find their ends. */
function centredOn(items: BoardItem[], at: Point): BoardItem[] {
  const b = unionBounds(items);
  if (!b) return items;
  const dx = Math.round(at.x - (b.x + b.w / 2));
  const dy = Math.round(at.y - (b.y + b.h / 2));
  return settleConnectors(items.map((i) => (i.type === 'connector' ? { ...i, from: { ...i.from, x: i.from.x + dx, y: i.from.y + dy }, to: { ...i.to, x: i.to.x + dx, y: i.to.y + dy } } : { ...i, x: i.x + dx, y: i.y + dy })));
}

/** Frames first, so everything else sits on top of them. */
function framesFirst(items: BoardItem[]): BoardItem[] {
  return [...items.filter((i) => i.type === 'frame'), ...items.filter((i) => i.type !== 'frame')];
}

export const TEMPLATES: Template[] = [
  {
    id: 'kanban',
    name: 'Kanban',
    hint: 'To do, doing, done',
    make: (at) =>
      centredOn(
        framesFirst([
          frame(0, 0, 320, 520, 'To do', SKY),
          frame(360, 0, 320, 520, 'Doing', BUTTER),
          frame(720, 0, 320, 520, 'Done', MINT),
          note(30, 40, 'First task', SKY, 260, 120),
          note(30, 180, 'Second task', SKY, 260, 120),
          note(390, 40, 'Started', BUTTER, 260, 120),
        ]),
        at,
      ),
  },
  {
    id: 'flowchart',
    name: 'Flowchart',
    hint: 'Steps and a decision',
    make: (at) => {
      const start = box('pill', 0, 12, 140, 56, 'Start', { fill: 'ink', bold: true });
      const step = box('rect', 210, 0, 180, 80, 'Do the work');
      const ask = box('diamond', 470, -25, 170, 130, 'Done?');
      const ship = box('pill', 720, 12, 150, 56, 'Ship it', { fill: 'ink', bold: true });
      const help = box('rect', 465, 180, 180, 80, 'Ask for help', { dash: true });
      return centredOn([start, step, ask, ship, help, link(start, step), link(step, ask), link(ask, ship, 'straight', 'Yes'), link(ask, help, 'straight', 'No')], at);
    },
  },
  {
    id: 'mindmap',
    name: 'Mind map',
    hint: 'One idea, branching out',
    make: (at) => mindMap(at, 'Main idea', ['Why', 'What', 'How', 'When', 'Who']),
  },
  {
    id: 'retro',
    name: 'Retro',
    hint: 'Went well, improve, try',
    make: (at) =>
      centredOn(
        framesFirst([
          heading(0, -110, 'Retro'),
          frame(0, 0, 300, 420, 'Went well', MINT),
          frame(340, 0, 300, 420, 'To improve', ROSE),
          frame(680, 0, 300, 420, 'Try next', SKY),
          note(30, 40, '', MINT, 240, 140),
          note(370, 40, '', ROSE, 240, 140),
          note(710, 40, '', SKY, 240, 140),
        ]),
        at,
      ),
  },
  {
    id: 'swot',
    name: 'SWOT',
    hint: 'Strengths to threats',
    make: (at) =>
      centredOn(
        [frame(0, 0, 340, 260, 'Strengths', MINT), frame(370, 0, 340, 260, 'Weaknesses', ROSE), frame(0, 300, 340, 260, 'Opportunities', SKY), frame(370, 300, 340, 260, 'Threats', BUTTER)],
        at,
      ),
  },
  {
    id: 'journey',
    name: 'User journey',
    hint: 'Stages, doing and feeling',
    make: (at) => {
      const stages = ['Discover', 'Try', 'Use', 'Love', 'Share'];
      const rows: [string, string][] = [
        ['Doing', SKY],
        ['Thinking', BUTTER],
        ['Feeling', ROSE],
      ];
      const items: BoardItem[] = stages.map((s, k) => frame(140 + k * 230, 0, 210, 470, s, LILAC));
      rows.forEach(([label, color], r) => {
        items.push({ id: newId(), type: 'text', x: 0, y: 70 + r * 140, w: 120, h: 30, color: 'ink', text: label, size: 18, bold: true });
        stages.forEach((_, k) => items.push(note(155 + k * 230, 30 + r * 140, '', color, 180, 120)));
      });
      return centredOn(framesFirst(items), at);
    },
  },
  {
    id: 'week',
    name: 'Weekly plan',
    hint: 'Seven days and a top three',
    make: (at, today) => {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const items: BoardItem[] = [heading(0, -110, today ? `Week of ${today}` : 'This week', 36)];
      items.push({ id: newId(), type: 'checklist', x: 0, y: 0, w: 240, h: 200, title: 'Top 3', color: PEACH, entries: [1, 2, 3].map(() => ({ text: '', done: false })) });
      days.forEach((d, k) => items.push(frame(280 + k * 210, 0, 190, 360, d, k > 4 ? LILAC : SKY)));
      return centredOn(framesFirst(items), at);
    },
  },
  {
    id: 'brainstorm',
    name: 'Brainstorm',
    hint: 'A question and notes around it',
    make: (at) => {
      const items: BoardItem[] = [box('ellipse', -150, -75, 300, 150, 'What should we explore?', { fill: 'ink', bold: true })];
      const colours = [BUTTER, ROSE, SKY, MINT, PEACH, LILAC, BUTTER, SKY];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
        items.push(note(Math.round(Math.cos(a) * 380) - 80, Math.round(Math.sin(a) * 260) - 70, '', colours[k], 160, 140));
      }
      return centredOn(items, at);
    },
  },
];

/** Library search: elements, templates and text styles whose name holds every typed word. */
export function searchLibrary(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (name: string, extra = '') => words.every((w) => `${name} ${extra}`.toLowerCase().includes(w));
  return {
    elements: ELEMENTS.filter((e) => hit(e.name, e.group)),
    templates: TEMPLATES.filter((t) => hit(t.name, t.hint)),
    text: TEXT_STYLES.filter((t) => hit(t.name, 'text')),
  };
}
