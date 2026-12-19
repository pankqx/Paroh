/**
 * Flow diagrams from a few lines of text, drawn offline as SVG. Used by notes and pages.
 *
 *   Idea -> Plan -> Build
 *   Plan -> {Ready?}
 *   {Ready?} -yes-> (Ship)
 *   {Ready?} -no-> Plan
 *
 * Each line (or each part between `;`) is a chain of boxes joined by `->`. A label goes inside the arrow
 * (`-yes->`). `[Box]` is a box (also the default), `(Round)` a rounded step, `{Question?}` a diamond.
 * A first line of `right` draws it left to right instead of top to bottom.
 */

export type FlowShape = 'box' | 'round' | 'diamond';

export interface FlowNode {
  id: string;
  label: string;
  shape: FlowShape;
}

export interface FlowEdge {
  from: string;
  to: string;
  label: string;
}

export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
  direction: 'down' | 'right';
}

export interface PlacedNode extends FlowNode {
  x: number;
  y: number;
  w: number;
  h: number;
  rank: number;
}

export interface FlowLayout {
  nodes: PlacedNode[];
  edges: (FlowEdge & { points: { x: number; y: number }[]; back: boolean })[];
  width: number;
  height: number;
  direction: 'down' | 'right';
}

export const FLOW_EXAMPLE = 'Idea -> Plan -> Build\nPlan -> {Ready?}\n{Ready?} -yes-> (Ship it)\n{Ready?} -no-> Plan';

const MAX_NODES = 60;
// `->`, or a labelled `-yes->` with a space before it, so a word like "follow-up" stays one box.
const ARROW = /\s+-([^>\s-][^>]*?)->\s*|\s*->\s*/;

function readNode(raw: string): { label: string; shape: FlowShape } | null {
  const t = raw.trim();
  if (!t) return null;
  const m = /^([[({])(.*)([\])}])$/.exec(t);
  if (m) {
    const pair = m[1] + m[3];
    const shape: FlowShape | null = pair === '[]' ? 'box' : pair === '()' ? 'round' : pair === '{}' ? 'diamond' : null;
    if (shape && m[2].trim()) return { label: m[2].trim(), shape };
  }
  return { label: t, shape: 'box' };
}

/** Reads the text into boxes and arrows. A box named twice is one box; its first shape wins. */
export function parseFlow(source: string): FlowGraph {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const byLabel = new Map<string, FlowNode>();
  let direction: 'down' | 'right' = 'down';
  const node = (raw: string): FlowNode | null => {
    const n = readNode(raw);
    if (!n) return null;
    const key = n.label.toLowerCase();
    const known = byLabel.get(key);
    if (known) {
      if (known.shape === 'box' && n.shape !== 'box' && raw.trim() !== n.label) known.shape = n.shape;
      return known;
    }
    if (nodes.length >= MAX_NODES) return null;
    const made = { id: `n${nodes.length}`, label: n.label.slice(0, 60), shape: n.shape };
    nodes.push(made);
    byLabel.set(key, made);
    return made;
  };
  const statements = source.replace(/\r\n?/g, '\n').split(/\n|;/);
  statements.forEach((line, i) => {
    const s = line.trim();
    if (!s || s.startsWith('#') || s.startsWith('//')) return;
    if (i === 0 && /^(right|lr|left to right|across)$/i.test(s)) {
      direction = 'right';
      return;
    }
    if (i === 0 && /^(down|td|top down)$/i.test(s)) return;
    // Split into boxes and the arrows between them, keeping each arrow's label.
    const parts: string[] = [];
    const labels: string[] = [];
    let rest = s;
    let m: RegExpExecArray | null;
    while ((m = ARROW.exec(rest))) {
      parts.push(rest.slice(0, m.index));
      labels.push((m[1] ?? '').trim());
      rest = rest.slice(m.index + m[0].length);
    }
    parts.push(rest);
    const chain = parts.map(node);
    for (let k = 0; k < chain.length - 1; k++) {
      const a = chain[k];
      const b = chain[k + 1];
      if (a && b && !edges.some((e) => e.from === a.id && e.to === b.id && e.label === labels[k])) edges.push({ from: a.id, to: b.id, label: labels[k] });
    }
  });
  return { nodes, edges, direction };
}

const CHAR = 7.4;
const PAD_X = 18;
const BOX_H = 40;
const GAP_RANK = 64;
const GAP_SIDE = 28;

function sizeOf(n: FlowNode): { w: number; h: number } {
  const text = Math.min(n.label.length, 30) * CHAR;
  if (n.shape === 'diamond') return { w: Math.max(96, text + 56), h: 64 };
  return { w: Math.max(72, text + PAD_X * 2), h: BOX_H };
}

/**
 * Places the boxes in rows (or columns, left to right): each box one row below the furthest box that
 * points to it, ignoring arrows that loop back. Rows are centred, and each row is ordered by where the
 * boxes above it sit, so arrows cross less.
 */
export function layoutFlow(graph: FlowGraph): FlowLayout {
  const { nodes, edges, direction } = graph;
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  // Arrows that loop back (found by a walk from each box in order) don't push boxes down.
  const state = new Array<number>(nodes.length).fill(0);
  const back = new Set<number>();
  const out = nodes.map((n) => edges.map((e, i) => [e, i] as const).filter(([e]) => e.from === n.id));
  const visit = (v: number) => {
    state[v] = 1;
    for (const [e, i] of out[v]) {
      const w = idx.get(e.to)!;
      if (state[w] === 1) back.add(i);
      else if (state[w] === 0) visit(w);
    }
    state[v] = 2;
  };
  nodes.forEach((_, v) => state[v] === 0 && visit(v));
  const rank = new Array<number>(nodes.length).fill(0);
  // Longest path; at most n rounds since back arrows are left out.
  for (let round = 0; round < nodes.length; round++) {
    let moved = false;
    edges.forEach((e, i) => {
      if (back.has(i)) return;
      const a = idx.get(e.from)!;
      const b = idx.get(e.to)!;
      if (rank[b] < rank[a] + 1) {
        rank[b] = rank[a] + 1;
        moved = true;
      }
    });
    if (!moved) break;
  }
  const rows: number[][] = [];
  nodes.forEach((_, i) => (rows[rank[i]] ??= []).push(i));
  const sizes = nodes.map(sizeOf);
  const across = new Array<number>(nodes.length).fill(0);
  const down = direction === 'down';
  // Order each row by the average place of the boxes pointing into it.
  rows.forEach((row, r) => {
    if (r > 0) {
      const place = (i: number) => {
        const ins = edges.filter((e, k) => !back.has(k) && idx.get(e.to) === i).map((e) => across[idx.get(e.from)!]);
        return ins.length ? ins.reduce((a, b) => a + b, 0) / ins.length : Infinity;
      };
      row.sort((a, b) => place(a) - place(b) || a - b);
    }
    let at = 0;
    row.forEach((i) => {
      const s = down ? sizes[i].w : sizes[i].h;
      across[i] = at + s / 2;
      at += s + GAP_SIDE;
    });
  });
  const rowSpan = rows.map((row) => row.reduce((m, i) => m + (down ? sizes[i].w : sizes[i].h), 0) + GAP_SIDE * Math.max(0, row.length - 1));
  const widest = Math.max(0, ...rowSpan);
  const rowDepth = rows.map((row) => Math.max(...row.map((i) => (down ? sizes[i].h : sizes[i].w))));
  const placed: PlacedNode[] = nodes.map((n, i) => ({ ...n, ...sizes[i], rank: rank[i], x: 0, y: 0 }));
  let depthAt = 0;
  const M = 12;
  rows.forEach((row, r) => {
    const shift = (widest - rowSpan[r]) / 2;
    const mid = depthAt + rowDepth[r] / 2;
    row.forEach((i) => {
      const a = across[i] + shift + M;
      if (down) {
        placed[i].x = a;
        placed[i].y = mid + M;
      } else {
        placed[i].x = mid + M;
        placed[i].y = a;
      }
    });
    depthAt += rowDepth[r] + GAP_RANK;
  });
  const depth = depthAt - GAP_RANK;
  const width = (down ? widest : depth) + M * 2;
  const height = (down ? depth : widest) + M * 2;
  const placedEdges = edges.map((e, i) => {
    const a = placed[idx.get(e.from)!];
    const b = placed[idx.get(e.to)!];
    const isBack = back.has(i) || a.id === b.id;
    let points: { x: number; y: number }[];
    if (down) {
      if (isBack) {
        // Loops back round the right side.
        const side = Math.max(a.x + a.w / 2, b.x + b.w / 2) + 22;
        points = [
          { x: a.x + a.w / 2, y: a.y },
          { x: side, y: a.y },
          { x: side, y: b.y },
          { x: b.x + b.w / 2, y: b.y },
        ];
      } else points = [{ x: a.x, y: a.y + a.h / 2 }, { x: b.x, y: b.y - b.h / 2 }];
    } else if (isBack) {
      const side = Math.max(a.y + a.h / 2, b.y + b.h / 2) + 22;
      points = [
        { x: a.x, y: a.y + a.h / 2 },
        { x: a.x, y: side },
        { x: b.x, y: side },
        { x: b.x, y: b.y + b.h / 2 },
      ];
    } else points = [{ x: a.x + a.w / 2, y: a.y }, { x: b.x - b.w / 2, y: b.y }];
    return { ...e, points, back: isBack };
  });
  // Back arrows reach out to the side, so make room for them.
  const extra = placedEdges.reduce((m, e) => Math.max(m, ...e.points.map((p) => (down ? p.x : p.y))), 0) + M;
  return { nodes: placed, edges: placedEdges, width: down ? Math.max(width, extra) : width, height: down ? height : Math.max(height, extra), direction };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const short = (s: string) => (s.length > 30 ? `${s.slice(0, 29)}…` : s);

/**
 * The diagram as an SVG string. Colours come from the theme's CSS variables, so it follows light and
 * dark. Every label is escaped: the text is the user's own, never markup.
 */
export function flowSvg(source: string, title = 'Flow diagram'): { svg: string; empty: boolean; nodes: number } {
  const graph = parseFlow(source);
  if (!graph.nodes.length) return { svg: '', empty: true, nodes: 0 };
  const L = layoutFlow(graph);
  const uid = `fa${Math.random().toString(36).slice(2, 8)}`;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" class="flow-svg" viewBox="0 0 ${Math.ceil(L.width)} ${Math.ceil(L.height)}" width="${Math.ceil(L.width)}" height="${Math.ceil(L.height)}" role="img" aria-label="${esc(title)}: ${esc(graph.nodes.map((n) => n.label).join(', '))}">`);
  parts.push(`<defs><marker id="${uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--flow-line, currentColor)"/></marker></defs>`);
  for (const e of L.edges) {
    const d = e.points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    parts.push(`<path d="${d}" fill="none" stroke="var(--flow-line, currentColor)" stroke-width="1.5" ${e.back ? 'stroke-dasharray="4 3"' : ''} marker-end="url(#${uid})"/>`);
    if (e.label) {
      const mid = e.points.length === 2 ? { x: (e.points[0].x + e.points[1].x) / 2, y: (e.points[0].y + e.points[1].y) / 2 } : { x: (e.points[1].x + e.points[2].x) / 2, y: (e.points[1].y + e.points[2].y) / 2 };
      const w = Math.min(e.label.length, 20) * 6.4 + 10;
      parts.push(`<rect x="${(mid.x - w / 2).toFixed(1)}" y="${(mid.y - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="9" fill="var(--flow-paper, #fff)"/>`);
      parts.push(`<text x="${mid.x.toFixed(1)}" y="${(mid.y + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="var(--flow-muted, currentColor)">${esc(short(e.label).slice(0, 20))}</text>`);
    }
  }
  for (const n of L.nodes) {
    const x = n.x - n.w / 2;
    const y = n.y - n.h / 2;
    if (n.shape === 'diamond') parts.push(`<polygon points="${n.x},${y} ${x + n.w},${n.y} ${n.x},${y + n.h} ${x},${n.y}" fill="var(--flow-fill, #fff)" stroke="var(--flow-edge, currentColor)" stroke-width="1.5"/>`);
    else parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h}" rx="${n.shape === 'round' ? n.h / 2 : 9}" fill="var(--flow-fill, #fff)" stroke="var(--flow-edge, currentColor)" stroke-width="1.5"/>`);
    parts.push(`<text x="${n.x.toFixed(1)}" y="${(n.y + 4.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="500" fill="var(--flow-ink, currentColor)">${esc(short(n.label))}</text>`);
  }
  parts.push('</svg>');
  return { svg: parts.join(''), empty: false, nodes: graph.nodes.length };
}
