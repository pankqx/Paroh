import type { BoardItem, BoardItemType, BoardTone, ChartKind, ConnectorEnd, ConnectorStyle, ShapeKind, StickerKind } from '../../../shared/types/Board';

export interface Camera {
  x: number;
  y: number;
  z: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
const READABLE_ZOOM = 0.5;

/** Paper colours for notes and shape fills; light enough to read dark ink on in either theme. */
export const PAPERS = [
  { name: 'Butter', color: '#fde68a' },
  { name: 'Peach', color: '#fdd5b8' },
  { name: 'Rose', color: '#fbcfe0' },
  { name: 'Mint', color: '#c9ecd3' },
  { name: 'Sky', color: '#cfe4f7' },
  { name: 'Lilac', color: '#e3d7f6' },
  { name: 'Paper', color: '#fffdf7' },
];
/** Inks for text, pen, arrows and outlines. `ink` follows the theme (dark on Ivory, light on Midnight). */
export const INKS = [
  { name: 'Ink', color: 'ink' },
  { name: 'Ember', color: '#d9692f' },
  { name: 'Gold', color: '#b98a2c' },
  { name: 'Sage', color: '#4f9160' },
  { name: 'Ocean', color: '#357fae' },
  { name: 'Plum', color: '#8b5cb0' },
  { name: 'Rose', color: '#c94d6d' },
];

export function inkCss(color: string): string {
  return color === 'ink' ? 'var(--text)' : color;
}

let counter = 0;
export function newId(): string {
  counter = (counter + 1) % 1e6;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

type Creatable = Exclude<BoardItemType, 'draw' | 'arrow' | 'image' | 'connector'>;

/** A fresh item of a kind, centred on `at`. */
export function createItem(type: Creatable, at: Point, opts: { today?: string; variant?: string } = {}): BoardItem {
  const id = newId();
  const centred = (w: number, h: number) => ({ id, x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w, h });
  switch (type) {
    case 'sticky':
      return { ...centred(200, 200), type, color: opts.variant ?? PAPERS[0].color, text: '', rotate: Math.round((Math.random() - 0.5) * 4 * 10) / 10 };
    case 'text':
      if (opts.variant === 'heading') return { ...centred(420, 64), type, color: 'ink', text: 'A heading', size: 44, serif: true };
      if (opts.variant === 'date') return { ...centred(360, 52), type, color: '#d9692f', text: opts.today ?? '', size: 30, serif: true };
      return { ...centred(260, 40), type, color: 'ink', text: '', size: 20 };
    case 'shape': {
      const shape = (opts.variant as ShapeKind) ?? 'rect';
      const size: Record<ShapeKind, [number, number]> = { rect: [200, 130], ellipse: [180, 160], diamond: [180, 160], triangle: [180, 160], hexagon: [190, 160], star: [170, 160], pill: [200, 64], bubble: [220, 150] };
      const [w, h] = size[shape];
      return { ...centred(w, h), type, shape, fill: PAPERS[4].color, stroke: 'ink', text: '' };
    }
    case 'checklist':
      return { ...centred(260, 200), type, title: 'Checklist', color: PAPERS[3].color, entries: [{ text: 'First thing', done: false }, { text: 'Second thing', done: false }] };
    case 'frame':
      return { ...centred(640, 420), type, title: 'Section', color: PAPERS[5].color };
    case 'sticker':
      return { ...centred(72, 72), type, icon: (opts.variant as StickerKind) ?? 'spark', color: 'ink' };
    case 'chart': {
      const kind = (opts.variant as ChartKind) ?? 'bar';
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      if (kind === 'progress') return { ...centred(300, 96), type, kind, title: 'Progress', values: [60, 100], labels: [], color: 'accent' };
      if (kind === 'donut') return { ...centred(240, 240), type, kind, title: 'Split', values: [50, 30, 20], labels: ['Mind', 'Make', 'Rest'], color: 'accent' };
      return { ...centred(320, 220), type, kind, title: kind === 'line' ? 'Trend' : 'This week', values: [3, 5, 4, 7, 9, 6, 10], labels: days, color: 'accent' };
    }
    case 'table':
      return { ...centred(360, 150), type, cells: [['Task', 'Owner', 'Due'], ['', '', ''], ['', '', '']] };
    case 'comment':
      return { ...centred(30, 30), type, text: '' };
    case 'timer':
      return { ...centred(210, 72), type, seconds: 5 * 60 };
  }
}

/** A pen stroke from world points, stored relative to its own box so it moves as one piece. */
export function strokeItem(points: Point[], color: string, width: number): BoardItem | null {
  if (points.length < 2) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = width;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  const w = Math.max(...xs) - x + pad;
  const h = Math.max(...ys) - y + pad;
  return { id: newId(), type: 'draw', x, y, w, h, color, width, points: simplify(points).flatMap((p) => [Math.round((p.x - x) * 10) / 10, Math.round((p.y - y) * 10) / 10]) };
}

export function arrowItem(from: Point, to: Point, color: string): BoardItem | null {
  if (Math.hypot(to.x - from.x, to.y - from.y) < 12) return null;
  return { id: newId(), type: 'arrow', x: from.x, y: from.y, w: Math.abs(to.x - from.x), h: Math.abs(to.y - from.y), color, dx: to.x - from.x, dy: to.y - from.y };
}

/** Drops points closer than ~1.5 units so long strokes stay small on disk. */
export function simplify(points: Point[]): Point[] {
  const out: Point[] = [points[0]];
  for (const p of points.slice(1)) {
    const last = out[out.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) >= 1.5) out.push(p);
  }
  if (out.length === 1) out.push(points[points.length - 1]);
  return out;
}

/** The box an item covers on the board. Arrows can point any way, so theirs is normalised. */
export function itemBounds(item: BoardItem): Rect {
  if (item.type === 'arrow') return { x: Math.min(item.x, item.x + item.dx), y: Math.min(item.y, item.y + item.dy), w: Math.abs(item.dx), h: Math.abs(item.dy) };
  return { x: item.x, y: item.y, w: item.w, h: item.h };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function normalizeRect(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

export function unionBounds(items: BoardItem[]): Rect | null {
  if (!items.length) return null;
  const boxes = items.map(itemBounds);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

export function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

/** Zooms by `factor` keeping the board point under `screen` still, like a map. */
export function zoomAt(cam: Camera, screen: Point, factor: number): Camera {
  const z = clampZoom(cam.z * factor);
  const k = z / cam.z;
  return { z, x: screen.x - (screen.x - cam.x) * k, y: screen.y - (screen.y - cam.y) * k };
}

/** The camera that shows `rect` inside a viewport of `size`, with some margin, never zooming past 100%. */
export function fitCamera(rect: Rect | null, size: { w: number; h: number }): Camera {
  if (!rect || rect.w === 0 || rect.h === 0) return { x: size.w / 2, y: size.h / 2, z: 1 };
  const margin = Math.min(80, size.w * 0.08);
  const z = clampZoom(Math.min(1, (size.w - margin * 2) / rect.w, (size.h - margin * 2) / rect.h));
  // On a small screen, a whole big board would be too small to read; show its top-left corner legibly instead.
  if (z < READABLE_ZOOM) return { z: READABLE_ZOOM, x: margin - rect.x * READABLE_ZOOM, y: margin + 40 - rect.y * READABLE_ZOOM };
  return { z, x: size.w / 2 - (rect.x + rect.w / 2) * z, y: size.h / 2 - (rect.y + rect.h / 2) * z };
}

export function toWorld(cam: Camera, screen: Point): Point {
  return { x: (screen.x - cam.x) / cam.z, y: (screen.y - cam.y) / cam.z };
}

/** Copies with fresh ids, nudged so the copy is visibly a copy. */
export function duplicate(items: BoardItem[], offset = 24): BoardItem[] {
  return items.map((i) => ({ ...structuredClone(i), id: newId(), x: i.x + offset, y: i.y + offset }));
}

/** Moves the chosen items to the top (or bottom) of the stack, keeping their order among themselves. */
export function restack(items: BoardItem[], ids: Set<string>, to: 'front' | 'back'): BoardItem[] {
  const picked = items.filter((i) => ids.has(i.id));
  const rest = items.filter((i) => !ids.has(i.id));
  return to === 'front' ? [...rest, ...picked] : [...picked, ...rest];
}

/** Undo history of whole item lists; boards are small enough that snapshots are simpler than diffs. */
export class History {
  private past: BoardItem[][] = [];
  private future: BoardItem[][] = [];

  constructor(private limit = 100) {}

  push(snapshot: BoardItem[]) {
    this.past.push(snapshot);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: BoardItem[]): BoardItem[] | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(current);
    return prev;
  }

  redo(current: BoardItem[]): BoardItem[] | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(current);
    return next;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }
}

// ----- Paper tones -----

export const TONES: { id: BoardTone; label: string }[] = [
  { id: 'theme', label: 'Theme' },
  { id: 'bw', label: 'B&W' },
  { id: 'night', label: 'Night' },
];

export interface Palette {
  paper: string;
  ink: string;
  /** B&W and Night draw everything in one ink on plain paper. */
  mono: boolean;
}

export function paletteFor(tone: BoardTone = 'theme'): Palette {
  if (tone === 'bw') return { paper: '#ffffff', ink: '#0b0b0b', mono: true };
  if (tone === 'night') return { paper: '#050505', ink: '#f2f2f0', mono: true };
  return { paper: 'var(--surface-2)', ink: 'var(--text)', mono: false };
}

/** A fill: paper colours stay in Theme; on B&W and Night every fill is the paper itself, and `ink` is solid ink. */
export function fillOf(color: string, pal: Palette): string {
  if (color === 'none') return 'transparent';
  if (color === 'ink') return pal.ink;
  if (color === 'accent') return pal.mono ? pal.ink : 'var(--accent)';
  return pal.mono ? pal.paper : color;
}

/** A line or text colour: kept in Theme, one ink otherwise. */
export function strokeOf(color: string, pal: Palette): string {
  if (pal.mono || color === 'ink') return pal.ink;
  if (color === 'accent') return 'var(--accent)';
  return color;
}

/** Text that reads on a fill: dark on the pale paper colours, paper-coloured on solid ink. */
export function textOn(fill: string, pal: Palette): string {
  if (fill === 'ink') return pal.mono ? pal.paper : 'var(--bg)';
  if (pal.mono || fill === 'none') return pal.ink;
  return '#1f1d18';
}

// ----- Shapes -----

/** The outline of a shape in a w×h box, as an SVG path, shared by the board and the exporter. */
export function shapePath(shape: ShapeKind, w: number, h: number, i = 1.5): string {
  const r = (x: number) => Math.round(x * 10) / 10;
  const poly = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${r(x)},${r(y)}`).join(' L')} Z`;
  const rounded = (rad: number, bottom = h - i) => {
    const k = Math.min(rad, (w - 2 * i) / 2, (bottom - i) / 2);
    return `M${r(i + k)},${r(i)} H${r(w - i - k)} A${r(k)},${r(k)} 0 0 1 ${r(w - i)},${r(i + k)} V${r(bottom - k)} A${r(k)},${r(k)} 0 0 1 ${r(w - i - k)},${r(bottom)} H${r(i + k)} A${r(k)},${r(k)} 0 0 1 ${r(i)},${r(bottom - k)} V${r(i + k)} A${r(k)},${r(k)} 0 0 1 ${r(i + k)},${r(i)} Z`;
  };
  switch (shape) {
    case 'rect':
      return rounded(12);
    case 'pill':
      return rounded(Math.min(w, h) / 2);
    case 'ellipse':
      return `M${r(i)},${r(h / 2)} A${r(w / 2 - i)},${r(h / 2 - i)} 0 1 1 ${r(w - i)},${r(h / 2)} A${r(w / 2 - i)},${r(h / 2 - i)} 0 1 1 ${r(i)},${r(h / 2)} Z`;
    case 'diamond':
      return poly([[w / 2, i], [w - i, h / 2], [w / 2, h - i], [i, h / 2]]);
    case 'triangle':
      return poly([[w / 2, i], [w - i, h - i], [i, h - i]]);
    case 'hexagon':
      return poly([[w * 0.25, i], [w * 0.75, i], [w - i, h / 2], [w * 0.75, h - i], [w * 0.25, h - i], [i, h / 2]]);
    case 'star': {
      const pts: [number, number][] = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 ? 0.42 : 1;
        pts.push([w / 2 + Math.cos(a) * (w / 2 - i) * rad, h * 0.53 + Math.sin(a) * (h * 0.53 - i) * rad]);
      }
      return poly(pts);
    }
    case 'bubble': {
      const body = h * 0.8;
      const k = Math.min(16, w / 4, body / 3);
      return `M${r(i + k)},${r(i)} H${r(w - i - k)} A${r(k)},${r(k)} 0 0 1 ${r(w - i)},${r(i + k)} V${r(body - k)} A${r(k)},${r(k)} 0 0 1 ${r(w - i - k)},${r(body)} H${r(w * 0.34)} L${r(w * 0.16)},${r(h - i)} L${r(w * 0.2)},${r(body)} H${r(i + k)} A${r(k)},${r(k)} 0 0 1 ${r(i)},${r(body - k)} V${r(i + k)} A${r(k)},${r(k)} 0 0 1 ${r(i + k)},${r(i)} Z`;
    }
  }
}

/** Where a shape's label sits inside its box, so text stays inside triangles and bubbles. */
export function shapeTextBox(shape: ShapeKind, w: number, h: number): Rect {
  if (shape === 'triangle') return { x: w * 0.22, y: h * 0.42, w: w * 0.56, h: h * 0.52 };
  if (shape === 'bubble') return { x: 10, y: 6, w: w - 20, h: h * 0.8 - 12 };
  if (shape === 'diamond' || shape === 'star') return { x: w * 0.2, y: h * 0.25, w: w * 0.6, h: h * 0.5 };
  if (shape === 'hexagon' || shape === 'ellipse') return { x: w * 0.14, y: 8, w: w * 0.72, h: h - 16 };
  return { x: 10, y: 6, w: w - 20, h: h - 12 };
}

// ----- Connectors -----

export type Side = 'top' | 'right' | 'bottom' | 'left';
export interface Anchor extends Point {
  side?: Side;
}

const centre = (b: Rect): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export function sidePoint(b: Rect, side: Side): Point {
  if (side === 'top') return { x: b.x + b.w / 2, y: b.y };
  if (side === 'bottom') return { x: b.x + b.w / 2, y: b.y + b.h };
  if (side === 'left') return { x: b.x, y: b.y + b.h / 2 };
  return { x: b.x + b.w, y: b.y + b.h / 2 };
}

/** The side of a box that faces a point, measured relative to the box's shape so wide boxes prefer their ends. */
export function facingSide(b: Rect, toward: Point): Side {
  const c = centre(b);
  const dx = (toward.x - c.x) / Math.max(b.w, 1);
  const dy = (toward.y - c.y) / Math.max(b.h, 1);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

type ConnectorItem = Extract<BoardItem, { type: 'connector' }>;

/** Where a connector's two ends are now: on the facing sides of the items it is stuck to, or at its free points. */
export function connectorEnds(c: ConnectorItem, byId: Map<string, BoardItem>): { a: Anchor; b: Anchor } {
  const itemA = c.from.id ? byId.get(c.from.id) : undefined;
  const itemB = c.to.id ? byId.get(c.to.id) : undefined;
  const boxA = itemA && itemA.type !== 'connector' ? itemBounds(itemA) : null;
  const boxB = itemB && itemB.type !== 'connector' ? itemBounds(itemB) : null;
  const towardB = boxB ? centre(boxB) : { x: c.to.x, y: c.to.y };
  const towardA = boxA ? centre(boxA) : { x: c.from.x, y: c.from.y };
  const end = (box: Rect | null, toward: Point, free: ConnectorEnd): Anchor => {
    if (!box) return { x: free.x, y: free.y };
    const side = facingSide(box, toward);
    return { ...sidePoint(box, side), side };
  };
  return { a: end(boxA, towardB, c.from), b: end(boxB, towardA, c.to) };
}

const NORMAL: Record<Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/** The path between two anchors in a style, with the angles at each end (for arrowheads) and a midpoint for a label. */
export function connectorPath(style: ConnectorStyle, a: Anchor, b: Anchor): { d: string; startAngle: number; endAngle: number; mid: Point } {
  const r = (n: number) => Math.round(n * 10) / 10;
  const angle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
  if (style === 'curve') {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const k = Math.min(160, Math.max(30, dist * 0.4));
    const dirA = a.side ? NORMAL[a.side] : unit(b.x - a.x, b.y - a.y);
    const dirB = b.side ? NORMAL[b.side] : unit(a.x - b.x, a.y - b.y);
    const c1 = { x: a.x + dirA.x * k, y: a.y + dirA.y * k };
    const c2 = { x: b.x + dirB.x * k, y: b.y + dirB.y * k };
    const mid = { x: 0.125 * a.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * b.x, y: 0.125 * a.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * b.y };
    return { d: `M${r(a.x)},${r(a.y)} C${r(c1.x)},${r(c1.y)} ${r(c2.x)},${r(c2.y)} ${r(b.x)},${r(b.y)}`, startAngle: angle(c1, a), endAngle: angle(c2, b), mid };
  }
  if (style === 'elbow') {
    const flat = (an: Anchor, other: Point) => (an.side ? an.side === 'left' || an.side === 'right' : Math.abs(other.x - an.x) >= Math.abs(other.y - an.y));
    const hA = flat(a, b);
    const hB = flat(b, a);
    let pts: Point[];
    if (hA && hB) {
      const mx = (a.x + b.x) / 2;
      pts = [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
    } else if (!hA && !hB) {
      const my = (a.y + b.y) / 2;
      pts = [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
    } else if (hA) pts = [a, { x: b.x, y: a.y }, b];
    else pts = [a, { x: a.x, y: b.y }, b];
    const m = Math.floor((pts.length - 1) / 2);
    const mid = { x: (pts[m].x + pts[m + 1].x) / 2, y: (pts[m].y + pts[m + 1].y) / 2 };
    return { d: `M${pts.map((p) => `${r(p.x)},${r(p.y)}`).join(' L')}`, startAngle: angle(pts[1], pts[0]), endAngle: angle(pts[pts.length - 2], pts[pts.length - 1]), mid };
  }
  return { d: `M${r(a.x)},${r(a.y)} L${r(b.x)},${r(b.y)}`, startAngle: angle(b, a), endAngle: angle(a, b), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

function unit(x: number, y: number): Point {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

/** An arrowhead at `tip`, pointing along `angle`, as SVG polygon points. */
export function arrowHead(tip: Point, angle: number, size = 12): string {
  const p = (a: number) => `${Math.round((tip.x - size * Math.cos(a)) * 10) / 10},${Math.round((tip.y - size * Math.sin(a)) * 10) / 10}`;
  return `${Math.round(tip.x * 10) / 10},${Math.round(tip.y * 10) / 10} ${p(angle - 0.42)} ${p(angle + 0.42)}`;
}

export function createConnector(from: ConnectorEnd, to: ConnectorEnd, style: ConnectorStyle = 'straight', head: 'none' | 'end' | 'both' = 'end', color = 'ink'): BoardItem {
  const c: BoardItem = { id: newId(), type: 'connector', from, to, style, head, color, x: 0, y: 0, w: 0, h: 0 };
  return settleConnectors([c])[0];
}

/**
 * Moves connector ends to follow the items they are stuck to, and refreshes each connector's box. Returns
 * the same array when nothing moved, so it is cheap to run on every render.
 */
export function settleConnectors(items: BoardItem[]): BoardItem[] {
  if (!items.some((i) => i.type === 'connector')) return items;
  const byId = new Map(items.filter((i) => i.type !== 'connector').map((i) => [i.id, i]));
  let changed = false;
  const out = items.map((i) => {
    if (i.type !== 'connector') return i;
    const { a, b } = connectorEnds(i, byId);
    const r = (n: number) => Math.round(n);
    const box = { x: r(Math.min(a.x, b.x)), y: r(Math.min(a.y, b.y)), w: r(Math.abs(b.x - a.x)), h: r(Math.abs(b.y - a.y)) };
    if (i.from.x === r(a.x) && i.from.y === r(a.y) && i.to.x === r(b.x) && i.to.y === r(b.y) && i.x === box.x && i.y === box.y && i.w === box.w && i.h === box.h) return i;
    changed = true;
    return { ...i, ...box, from: { ...i.from, x: r(a.x), y: r(a.y) }, to: { ...i.to, x: r(b.x), y: r(b.y) } };
  });
  return changed ? out : items;
}

/** The topmost item under a board point, leaving out lines and pins; frames only when nothing else is there. */
export function itemAt(items: BoardItem[], p: Point, skip?: string): BoardItem | null {
  let frame: BoardItem | null = null;
  for (let k = items.length - 1; k >= 0; k--) {
    const i = items[k];
    if (i.id === skip || i.type === 'connector' || i.type === 'arrow' || i.type === 'comment' || i.type === 'draw') continue;
    const b = itemBounds(i);
    if (p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4) {
      if (i.type !== 'frame') return i;
      frame ??= i;
    }
  }
  return frame;
}

// ----- Selection helpers -----

/** Removes items (never locked ones) and any connector stuck to them. */
export function removeItems(items: BoardItem[], ids: Set<string>): BoardItem[] {
  const gone = new Set(items.filter((i) => ids.has(i.id) && !i.locked).map((i) => i.id));
  return items.filter((i) => !gone.has(i.id) && !(i.type === 'connector' && ((i.from.id && gone.has(i.from.id)) || (i.to.id && gone.has(i.to.id)))));
}

/** Widens a selection to whole groups. */
export function withGroups(items: BoardItem[], ids: Set<string>): Set<string> {
  const groups = new Set(items.filter((i) => ids.has(i.id) && i.group).map((i) => i.group));
  if (!groups.size) return ids;
  return new Set(items.filter((i) => ids.has(i.id) || (i.group && groups.has(i.group))).map((i) => i.id));
}

export function groupItems(items: BoardItem[], ids: Set<string>): BoardItem[] {
  const group = `g-${newId()}`;
  return items.map((i) => (ids.has(i.id) ? { ...i, group } : i));
}

export function ungroupItems(items: BoardItem[], ids: Set<string>): BoardItem[] {
  return items.map((i) => {
    if (!ids.has(i.id) || !i.group) return i;
    const next = { ...i };
    delete next.group;
    return next;
  });
}

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'spread-x' | 'spread-y';

/** Lines up the chosen items (not lines, not locked ones) on one edge or centre, or spaces them evenly. */
export function alignItems(items: BoardItem[], ids: Set<string>, how: Alignment): BoardItem[] {
  const moving = items.filter((i) => ids.has(i.id) && !i.locked && i.type !== 'connector');
  const all = unionBounds(moving);
  if (!all || moving.length < 2) return items;
  const target = new Map<string, Point>();
  if (how === 'spread-x' || how === 'spread-y') {
    const x = how === 'spread-x';
    const sorted = [...moving].sort((p, q) => (x ? p.x - q.x : p.y - q.y));
    const total = sorted.reduce((n, i) => n + (x ? i.w : i.h), 0);
    const gap = ((x ? all.w : all.h) - total) / (sorted.length - 1);
    let at = x ? all.x : all.y;
    for (const i of sorted) {
      target.set(i.id, x ? { x: Math.round(at), y: i.y } : { x: i.x, y: Math.round(at) });
      at += (x ? i.w : i.h) + gap;
    }
  } else {
    for (const i of moving) {
      const x = how === 'left' ? all.x : how === 'right' ? all.x + all.w - i.w : how === 'center' ? all.x + (all.w - i.w) / 2 : i.x;
      const y = how === 'top' ? all.y : how === 'bottom' ? all.y + all.h - i.h : how === 'middle' ? all.y + (all.h - i.h) / 2 : i.y;
      target.set(i.id, { x: Math.round(x), y: Math.round(y) });
    }
  }
  return settleConnectors(items.map((i) => (target.has(i.id) ? { ...i, ...target.get(i.id)! } : i)));
}

/** Adds (or with a negative step, removes) dot votes on a note or shape. */
export function vote(items: BoardItem[], id: string, step: 1 | -1): BoardItem[] {
  return items.map((i) => ((i.type === 'sticky' || i.type === 'shape') && i.id === id && !i.locked ? { ...i, votes: Math.max(0, (i.votes ?? 0) + step) || undefined } : i));
}

/** Frames in reading order (rows top to bottom, then left to right), for presenting. */
export function slideOrder(items: BoardItem[]): BoardItem[] {
  return items.filter((i) => i.type === 'frame').sort((p, q) => Math.round(p.y / 160) - Math.round(q.y / 160) || p.x - q.x);
}

// ----- Mind maps -----

type ShapeItem = Extract<BoardItem, { type: 'shape' }>;

function mindNode(at: Point, text: string, root = false): ShapeItem {
  // Wide enough for its label on one line, within reason.
  const w = root ? Math.min(300, Math.max(170, Math.round(text.length * 10 + 60))) : Math.min(240, Math.max(130, Math.round(text.length * 7.8 + 44)));
  const h = root ? 58 : 46;
  return { id: newId(), type: 'shape', shape: 'pill', x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w, h, fill: root ? 'ink' : 'none', stroke: 'ink', text, mind: true, bold: root || undefined };
}

export function mindParent(items: BoardItem[], id: string): string | undefined {
  const c = items.find((i) => i.type === 'connector' && i.to.id === id && i.from.id);
  return c?.type === 'connector' ? c.from.id : undefined;
}

function mindChildren(items: BoardItem[], id: string): BoardItem[] {
  const ids = new Set(items.flatMap((i) => (i.type === 'connector' && i.from.id === id && i.to.id ? [i.to.id] : [])));
  return items.filter((i) => ids.has(i.id));
}

/** Adds a branch to a mind-map node: away from its own parent, or on whichever side of the root has fewer. */
export function addMindChild(items: BoardItem[], parentId: string, text = ''): { items: BoardItem[]; id: string } | null {
  const parent = items.find((i) => i.id === parentId);
  if (!parent || parent.type !== 'shape') return null;
  const pc = centre(parent);
  const grand = mindParent(items, parentId);
  const gp = grand ? items.find((i) => i.id === grand) : undefined;
  const kids = mindChildren(items, parentId);
  let side: 1 | -1;
  if (gp) side = centre(gp).x <= pc.x ? 1 : -1;
  else side = kids.filter((k) => centre(k).x >= pc.x).length <= kids.filter((k) => centre(k).x < pc.x).length ? 1 : -1;
  const sameSide = kids.filter((k) => (centre(k).x >= pc.x ? 1 : -1) === side);
  const node = mindNode({ x: 0, y: 0 }, text);
  node.x = side > 0 ? parent.x + parent.w + 90 : parent.x - 90 - node.w;
  node.y = sameSide.length ? Math.max(...sameSide.map((k) => k.y + k.h)) + 22 : Math.round(pc.y - node.h / 2);
  // Never drop a new node on top of another one (a sub-node's branch can reach a neighbour's leaves): step down until it is clear.
  const solid = items.filter((i) => i.type !== 'connector' && i.type !== 'frame');
  const hits = () => solid.some((i) => node.x < i.x + i.w + 8 && node.x + node.w + 8 > i.x && node.y < i.y + i.h + 8 && node.y + node.h + 8 > i.y);
  for (let n = 0; n < 60 && hits(); n++) node.y += 24;
  const link = createConnector({ id: parentId, x: pc.x, y: pc.y }, { id: node.id, x: node.x, y: node.y }, 'curve', 'none');
  return { items: settleConnectors([...items, node, link]), id: node.id };
}

/** Adds a sibling beside a mind-map node, or a first branch when the node is the root. */
export function addMindSibling(items: BoardItem[], id: string): { items: BoardItem[]; id: string } | null {
  const parent = mindParent(items, id);
  return addMindChild(items, parent ?? id);
}

/**
 * Lays a whole mind map out again as a tidy tree around its main idea, which stays where it is.
 * Each node sits centred beside its own branches, so a branch grown from any node never lands on another.
 * Branches of the main idea keep the side they are on.
 */
export function tidyMind(items: BoardItem[], anyId: string): BoardItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  let rootId = anyId;
  const climbed = new Set<string>([anyId]);
  for (let p = mindParent(items, rootId); p && !climbed.has(p); p = mindParent(items, rootId)) {
    climbed.add(p);
    rootId = p;
  }
  const root = byId.get(rootId);
  if (!root || root.type !== 'shape' || !root.mind) return items;
  const seen = new Set<string>([rootId]);
  const kids = new Map<string, BoardItem[]>();
  const kidsOf = (id: string): BoardItem[] => {
    if (!kids.has(id)) {
      const list = mindChildren(items, id).filter((k) => k.type === 'shape' && !seen.has(k.id));
      list.forEach((k) => seen.add(k.id));
      kids.set(id, list.sort((a, b) => a.y - b.y));
    }
    return kids.get(id)!;
  };
  const GAP_Y = 18;
  const heights = new Map<string, number>();
  const height = (id: string): number => {
    if (!heights.has(id)) {
      const ks = kidsOf(id);
      const stack = ks.reduce((n, k) => n + height(k.id), 0) + GAP_Y * Math.max(0, ks.length - 1);
      heights.set(id, Math.max(byId.get(id)!.h, stack));
    }
    return heights.get(id)!;
  };
  const moved = new Map<string, { x: number; y: number }>();
  const place = (id: string, side: 1 | -1, edge: number, top: number) => {
    const n = byId.get(id)!;
    const x = side > 0 ? edge : edge - n.w;
    moved.set(id, { x: Math.round(x), y: Math.round(top + (height(id) - n.h) / 2) });
    const ks = kidsOf(id);
    const stack = ks.reduce((t, k) => t + height(k.id), 0) + GAP_Y * Math.max(0, ks.length - 1);
    let y = top + (height(id) - stack) / 2;
    for (const k of ks) {
      place(k.id, side, side > 0 ? x + n.w + 70 : x - 70, y);
      y += height(k.id) + GAP_Y;
    }
  };
  const rc = centre(root);
  const first = kidsOf(rootId);
  for (const side of [1, -1] as const) {
    const branch = first.filter((k) => (centre(k).x >= rc.x ? 1 : -1) === side);
    const total = branch.reduce((t, k) => t + height(k.id), 0) + GAP_Y * 1.5 * Math.max(0, branch.length - 1);
    let y = rc.y - total / 2;
    for (const k of branch) {
      place(k.id, side, side > 0 ? root.x + root.w + 90 : root.x - 90, y);
      y += height(k.id) + GAP_Y * 1.5;
    }
  }
  return settleConnectors(items.map((i) => (moved.has(i.id) && !i.locked ? { ...i, ...moved.get(i.id)! } : i)));
}

/** A starter mind map around `at`: a root and four branches. */
export function mindMap(at: Point, title = 'Main idea', branches = ['Why', 'What', 'How', 'When']): BoardItem[] {
  const root = mindNode(at, title, true);
  let items: BoardItem[] = [root];
  for (const b of branches) items = addMindChild(items, root.id, b)!.items;
  return items;
}

/** How many of `dates` (ISO times) fall on each of the seven days ending `today`, with short day names. */
export function perDay(dates: string[], today: Date): { values: number[]; labels: string[] } {
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const days = Array.from({ length: 7 }, (_, k) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + k));
  const counts = new Map(days.map((d) => [key(d), 0]));
  for (const iso of dates) {
    const k = key(new Date(iso));
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1);
  }
  return { values: days.map((d) => counts.get(key(d))!), labels: days.map((d) => d.toLocaleDateString(undefined, { weekday: 'short' })) };
}

/** The camera that shows a frame as a slide: as big as fits, up to twice its size. */
export function slideCamera(rect: Rect, size: { w: number; h: number }): Camera {
  const margin = Math.min(64, size.w * 0.06);
  const z = Math.min(2, Math.max(MIN_ZOOM, Math.min((size.w - margin * 2) / Math.max(rect.w, 1), (size.h - margin * 2 - 60) / Math.max(rect.h, 1))));
  return { z, x: size.w / 2 - (rect.x + rect.w / 2) * z, y: (size.h - 60) / 2 - (rect.y + rect.h / 2) * z };
}

/**
 * A mind map from a model's tree: branches shared between the right and left of the main idea, each
 * given room for its own sub-branches so nothing overlaps, joined by curved lines.
 */
export function mindMapFromTree(at: Point, tree: { title: string; children: { title: string; children?: { title: string }[] }[] }): BoardItem[] {
  const root = mindNode(at, tree.title, true);
  const items: BoardItem[] = [root];
  const ROW = 64;
  const GAP = 26;
  const sides: [typeof tree.children, 1 | -1][] = [
    [tree.children.filter((_, i) => i % 2 === 0), 1],
    [tree.children.filter((_, i) => i % 2 === 1), -1],
  ];
  for (const [branches, side] of sides) {
    const heights = branches.map((b) => Math.max(1, b.children?.length ?? 0) * ROW - (ROW - 46));
    const total = heights.reduce((n, h) => n + h, 0) + GAP * Math.max(0, branches.length - 1);
    let y = Math.round(at.y - total / 2);
    branches.forEach((b, k) => {
      const node = mindNode({ x: 0, y: 0 }, b.title);
      node.x = side > 0 ? root.x + root.w + 90 : root.x - 90 - node.w;
      node.y = Math.round(y + (heights[k] - node.h) / 2);
      items.push(node, createConnector({ id: root.id, x: 0, y: 0 }, { id: node.id, x: 0, y: 0 }, 'curve', 'none'));
      (b.children ?? []).forEach((g, j) => {
        const leaf = mindNode({ x: 0, y: 0 }, g.title);
        leaf.h = 40;
        leaf.x = side > 0 ? node.x + node.w + 70 : node.x - 70 - leaf.w;
        leaf.y = Math.round(y + j * ROW + 3);
        items.push(leaf, createConnector({ id: node.id, x: 0, y: 0 }, { id: leaf.id, x: 0, y: 0 }, 'curve', 'none'));
      });
      y += heights[k] + GAP;
    });
  }
  return settleConnectors(items);
}
