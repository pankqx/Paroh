import { parentFolder } from '../../../shared/noteBlocks';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { noteLabel } from './format';

/*
 * The graph of Notes, like Obsidian's but drawn as boxes: folders, notes, pages and (if you like) tags,
 * joined by what holds them (a folder holds its notes) and by what they link to ([[a title]]).
 * Laid out by a small spring simulation: links pull, boxes push apart, and everything drifts to the middle.
 */

export type GraphKind = 'folder' | 'note' | 'page' | 'tag';
export interface GraphNode {
  id: string;
  kind: GraphKind;
  label: string;
  /** The note, page or folder it opens. */
  ref: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** How many lines touch it, for its size. */
  degree: number;
}
export type EdgeKind = 'holds' | 'link' | 'tag';
export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
}
export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphOptions {
  folders: boolean;
  tags: boolean;
}

const LINK_RE = /\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]/g;
const boxWidth = (label: string, kind: GraphKind) => Math.min(kind === 'folder' ? 200 : 180, Math.max(kind === 'tag' ? 56 : 84, 22 + label.length * 7));

/** The nodes and lines, before any layout. */
export function buildGraph(items: readonly NoteListItem[], pages: readonly PageSummary[], folderList: readonly string[], opts: GraphOptions): Graph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const add = (id: string, kind: GraphKind, label: string, ref: string) => nodes.push({ id, kind, label, ref, x: 0, y: 0, w: boxWidth(label, kind), h: kind === 'folder' ? 38 : kind === 'tag' ? 26 : 32, degree: 0 });
  const notes = items.filter((n) => !n.archived);
  const livePages = pages.filter((p) => !p.trashedAt && !p.template);

  if (opts.folders) {
    const all = new Set<string>();
    for (const f of [...folderList, ...notes.map((n) => n.folder ?? ''), ...livePages.map((p) => p.folder ?? '')]) {
      // Every folder on the way down, so a deep one still hangs off its parents.
      let cur = f;
      while (cur) {
        all.add(cur);
        cur = parentFolder(cur);
      }
    }
    for (const f of [...all].sort()) {
      add(`f:${f}`, 'folder', f.slice(f.lastIndexOf('/') + 1), f);
      const up = parentFolder(f);
      if (up) edges.push({ from: `f:${up}`, to: `f:${f}`, kind: 'holds' });
    }
  }
  for (const n of notes) {
    add(`n:${n.id}`, 'note', noteLabel(n.title, n.text), n.id);
    if (opts.folders && n.folder) edges.push({ from: `f:${n.folder}`, to: `n:${n.id}`, kind: 'holds' });
  }
  for (const p of livePages) {
    add(`p:${p.id}`, 'page', p.title.trim() || 'Untitled page', p.id);
    if (opts.folders && p.folder) edges.push({ from: `f:${p.folder}`, to: `p:${p.id}`, kind: 'holds' });
  }

  // [[Links]] go to the page or note with that title.
  const byTitle = new Map<string, string>();
  for (const n of notes) if (n.title.trim()) byTitle.set(n.title.trim().toLowerCase(), `n:${n.id}`);
  for (const p of livePages) if (p.title.trim()) byTitle.set(p.title.trim().toLowerCase(), `p:${p.id}`);
  const seen = new Set<string>();
  const link = (from: string, title: string) => {
    const to = byTitle.get(title.trim().toLowerCase());
    if (!to || to === from) return;
    const key = [from, to].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, kind: 'link' });
  };
  for (const p of livePages) for (const t of p.links) link(`p:${p.id}`, t);
  for (const n of notes) for (const m of n.text.matchAll(LINK_RE)) link(`n:${n.id}`, m[1]);

  if (opts.tags) {
    const tags = new Set(notes.flatMap((n) => n.tags));
    for (const t of [...tags].sort()) add(`t:${t}`, 'tag', `#${t}`, t);
    for (const n of notes) for (const t of n.tags) edges.push({ from: `t:${t}`, to: `n:${n.id}`, kind: 'tag' });
  }

  const index = new Map(nodes.map((n) => [n.id, n]));
  for (const e of edges) {
    index.get(e.from)!.degree++;
    index.get(e.to)!.degree++;
  }
  return { nodes, edges };
}

/** Starting places on a spiral, the same every time, so the picture doesn't jump between visits. */
export function seed(graph: Graph): void {
  graph.nodes.forEach((n, i) => {
    const a = i * 2.399963; // the golden angle
    const r = 40 * Math.sqrt(i + 1);
    n.x = Math.cos(a) * r;
    n.y = Math.sin(a) * r;
  });
}

const REST: Record<EdgeKind, number> = { holds: 120, link: 170, tag: 110 };

/**
 * One step of the springs. Returns how far things moved, so the caller can stop once it settles.
 * `pinned` holds nodes being dragged, which stay where the pointer puts them.
 */
export function step(graph: Graph, pinned: ReadonlySet<string> = new Set(), heat = 1): number {
  const { nodes, edges } = graph;
  const force = new Map<string, { x: number; y: number }>(nodes.map((n) => [n.id, { x: 0, y: 0 }]));
  const index = new Map(nodes.map((n) => [n.id, n]));
  // Boxes push each other apart, harder when they overlap.
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      if (dx === 0 && dy === 0) {
        dx = 0.5 + (i % 3);
        dy = 0.5 + (j % 3);
      }
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      const room = (a.w + b.w) / 2 + 24;
      let push = 9000 / d2;
      if (d < room) push += (room - d) * 0.5;
      const fx = (dx / d) * push;
      const fy = (dy / d) * push;
      force.get(a.id)!.x -= fx;
      force.get(a.id)!.y -= fy;
      force.get(b.id)!.x += fx;
      force.get(b.id)!.y += fy;
    }
  }
  // Lines pull toward their resting length.
  for (const e of edges) {
    const a = index.get(e.from)!;
    const b = index.get(e.to)!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const pull = (d - REST[e.kind]) * 0.04;
    force.get(a.id)!.x += (dx / d) * pull;
    force.get(a.id)!.y += (dy / d) * pull;
    force.get(b.id)!.x -= (dx / d) * pull;
    force.get(b.id)!.y -= (dy / d) * pull;
  }
  let moved = 0;
  for (const n of nodes) {
    if (pinned.has(n.id)) continue;
    const f = force.get(n.id)!;
    // A gentle pull to the middle keeps islands from drifting away.
    f.x -= n.x * 0.008;
    f.y -= n.y * 0.008;
    const dx = Math.max(-30, Math.min(30, f.x * heat));
    const dy = Math.max(-30, Math.min(30, f.y * heat));
    n.x += dx;
    n.y += dy;
    moved += Math.abs(dx) + Math.abs(dy);
  }
  return moved / Math.max(1, nodes.length);
}

/** Runs the springs until the picture settles, for a still layout (tests, reduced motion). */
export function settle(graph: Graph, steps = 300): void {
  for (let i = 0; i < steps; i++) if (step(graph, undefined, 1 - (i / steps) * 0.8) < 0.05) break;
}

/** The box around every node, for zoom to fit. */
export function bounds(graph: Graph): { x: number; y: number; w: number; h: number } {
  if (!graph.nodes.length) return { x: -200, y: -150, w: 400, h: 300 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of graph.nodes) {
    x0 = Math.min(x0, n.x - n.w / 2);
    y0 = Math.min(y0, n.y - n.h / 2);
    x1 = Math.max(x1, n.x + n.w / 2);
    y1 = Math.max(y1, n.y + n.h / 2);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
