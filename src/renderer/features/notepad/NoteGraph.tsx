import { LayoutGrid, Maximize, Minus, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react';
import type { NoteListItem } from '../../../shared/types/Note';
import type { PageSummary } from '../../../shared/types/Page';
import { setFlag, useFlag } from '../../app/devicePrefs';
import { bounds, buildGraph, seed, settle, step, type GraphNode } from './graph';

interface Props {
  items: NoteListItem[] | null;
  pages: PageSummary[] | null;
  folders: string[];
  onOpenNote: (id: string) => void;
  onOpenPage: (id: string) => void;
  /** Opens the board, inside this folder. */
  onOpenFolder: (folder: string) => void;
  onBoard: () => void;
}

const FOLDERS_KEY = 'paroh.notes.graph.folders';
const TAGS_KEY = 'paroh.notes.graph.tags';
// With reduced motion (or no animation frames at all) the picture is laid out at once, with no drifting.
const reduceMotion = () => typeof requestAnimationFrame !== 'function' || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Every folder, note and page as boxes joined by lines: a folder to what it holds, a note or page to
 * what it links with [[a title]], and, if you like, a tag to its notes. Drag the paper to move around,
 * scroll to zoom, drag a box to place it; point at one to see what it touches; click to open.
 */
export function NoteGraph({ items, pages, folders, onOpenNote, onOpenPage, onOpenFolder, onBoard }: Props) {
  const withFolders = useFlag(FOLDERS_KEY, true);
  const withTags = useFlag(TAGS_KEY, false);
  const [query, setQuery] = useState('');
  const [hover, setHover] = useState<string | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const graph = useMemo(() => {
    const g = buildGraph(items ?? [], pages ?? [], folders, { folders: withFolders, tags: withTags });
    seed(g);
    if (reduceMotion()) settle(g);
    return g;
  }, [items, pages, folders, withFolders, withTags]);

  const pinned = useRef(new Set<string>());
  const fitted = useRef<object | null>(null);
  // Fit the whole picture in the window.
  const fit = () => {
    const el = host.current;
    if (!el) return;
    const b = bounds(graph);
    const k = Math.min(1.4, Math.max(0.2, Math.min(el.clientWidth / (b.w + 120), el.clientHeight / (b.h + 120))));
    setView({ k, x: el.clientWidth / 2 - (b.x + b.w / 2) * k, y: el.clientHeight / 2 - (b.y + b.h / 2) * k });
  };

  // The springs run for a few seconds, then rest. Dragging a box wakes them for a moment.
  const heat = useRef(1);
  const raf = useRef(0);
  const run = () => {
    cancelAnimationFrame(raf.current);
    let frames = 0;
    const tick = () => {
      const moved = step(graph, pinned.current, heat.current);
      heat.current = Math.max(0.15, heat.current * 0.985);
      frames++;
      redraw();
      if (frames === 40 && fitted.current !== graph) {
        fitted.current = graph;
        fit();
      }
      if (moved > 0.08 && frames < 420) raf.current = requestAnimationFrame(tick);
      else if (fitted.current !== graph) {
        fitted.current = graph;
        fit();
      }
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => {
    if (reduceMotion()) {
      fitted.current = graph;
      fit();
      return;
    }
    heat.current = 1;
    run();
    return () => cancelAnimationFrame(raf.current);
    // run and fit read the graph, which is the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph]);

  // Neighbours of the box under the pointer, to light up its lines.
  const near = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    for (const e of graph.edges) {
      if (e.from === hover) s.add(e.to);
      if (e.to === hover) s.add(e.from);
    }
    return s;
  }, [hover, graph]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (n: GraphNode) => !words.length || words.every((w) => n.label.toLowerCase().includes(w));
  const index = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);

  // Moving around: drag the paper, or a box.
  const drag = useRef<{ kind: 'pan' | 'node'; id?: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const onDown = (e: ReactPointerEvent, node?: GraphNode) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = node ? { kind: 'node', id: node.id, sx: e.clientX, sy: e.clientY, ox: node.x, oy: node.y, moved: false } : { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    if (node) pinned.current.add(node.id);
    e.stopPropagation();
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.kind === 'pan') setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }));
    else if (d.id) {
      const n = index.get(d.id);
      if (!n) return;
      n.x = d.ox + dx / viewRef.current.k;
      n.y = d.oy + dy / viewRef.current.k;
      if (!reduceMotion()) {
        heat.current = 0.5;
        run();
      } else redraw();
    }
  };
  const onUp = (node?: GraphNode) => {
    const d = drag.current;
    drag.current = null;
    if (d?.id) pinned.current.delete(d.id);
    if (node && d && !d.moved) open(node);
  };
  const open = (n: GraphNode) => {
    if (n.kind === 'note') onOpenNote(n.ref);
    else if (n.kind === 'page') onOpenPage(n.ref);
    else if (n.kind === 'folder') onOpenFolder(n.ref);
  };
  const zoom = (by: number, cx?: number, cy?: number) =>
    setView((v) => {
      const el = host.current;
      const px = cx ?? (el ? el.clientWidth / 2 : 0);
      const py = cy ?? (el ? el.clientHeight / 2 : 0);
      const k = Math.min(3, Math.max(0.15, v.k * by));
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  const onWheel = (e: WheelEvent) => {
    const r = host.current?.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, r ? e.clientX - r.left : undefined, r ? e.clientY - r.top : undefined);
  };

  const empty = items !== null && graph.nodes.length === 0;
  return (
    <section className="ng" aria-label="Graph">
      <header className="nb-head">
        <span className="nb-crumb on">Graph</span>
        <span className="ng-legend small muted">
          <i className="ng-key folder" /> Folder <i className="ng-key note" /> Note <i className="ng-key page" /> Page <i className="ng-key link" /> Link
        </span>
        <span className="ng-tools">
          <label className="np-opt-row small">
            <input type="checkbox" checked={withFolders} onChange={(e) => setFlag(FOLDERS_KEY, e.target.checked)} />
            Folders
          </label>
          <label className="np-opt-row small">
            <input type="checkbox" checked={withTags} onChange={(e) => setFlag(TAGS_KEY, e.target.checked)} />
            Tags
          </label>
          <label className="nb-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" placeholder="Find in the graph…" aria-label="Find in the graph" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button className="btn btn-small" onClick={onBoard}>
            <LayoutGrid size={14} aria-hidden="true" /> Board
          </button>
        </span>
      </header>
      <div className="ng-paper" ref={host} onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={() => onUp()} onWheel={onWheel}>
        {empty ? (
          <p className="nb-empty muted ng-empty">Nothing to draw yet. Notes, pages and folders show up here as boxes, joined by what links them.</p>
        ) : (
          <svg className="ng-svg" width="100%" height="100%" role="group" aria-label={`Graph of ${graph.nodes.length} folders, notes and pages`}>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {graph.edges.map((e) => {
                const a = index.get(e.from)!;
                const b = index.get(e.to)!;
                const lit = near ? near.has(e.from) && near.has(e.to) : false;
                const dim = (near && !lit) || (words.length > 0 && !(matches(a) || matches(b)));
                // Links bend a little, so they read apart from the straight lines of a folder.
                const mx = (a.x + b.x) / 2 + (e.kind === 'link' ? (b.y - a.y) * 0.15 : 0);
                const my = (a.y + b.y) / 2 - (e.kind === 'link' ? (b.x - a.x) * 0.15 : 0);
                return <path key={`${e.from}>${e.to}`} className={`ng-edge ${e.kind} ${lit ? 'lit' : ''} ${dim ? 'dim' : ''}`} d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`} />;
              })}
              {graph.nodes.map((n) => {
                const dim = (near && !near.has(n.id)) || !matches(n);
                return (
                  <g
                    key={n.id}
                    className={`ng-node ${n.kind} ${hover === n.id ? 'hot' : ''} ${dim ? 'dim' : ''}`}
                    transform={`translate(${n.x - n.w / 2} ${n.y - n.h / 2})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.kind === 'folder' ? 'Folder' : n.kind === 'page' ? 'Page' : n.kind === 'tag' ? 'Tag' : 'Note'} ${n.label}`}
                    onPointerDown={(e) => onDown(e, n)}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onUp(n);
                    }}
                    onPointerEnter={() => setHover(n.id)}
                    onPointerLeave={() => setHover((h) => (h === n.id ? null : h))}
                    onFocus={() => setHover(n.id)}
                    onBlur={() => setHover((h) => (h === n.id ? null : h))}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(n))}
                  >
                    <rect width={n.w} height={n.h} rx={n.kind === 'tag' ? n.h / 2 : 9} />
                    <text x={n.w / 2} y={n.h / 2} dominantBaseline="central" textAnchor="middle">
                      {n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}
        <div className="ng-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button className="icon-btn small" onClick={() => zoom(1.2)} aria-label="Zoom in">
            <Plus size={15} aria-hidden="true" />
          </button>
          <button className="icon-btn small" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out">
            <Minus size={15} aria-hidden="true" />
          </button>
          <button className="icon-btn small" onClick={fit} aria-label="Fit the whole graph" title="Fit">
            <Maximize size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
