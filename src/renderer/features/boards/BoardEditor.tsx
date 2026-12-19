import {
  ArrowLeft,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Download,
  Frame,
  Hand,
  Image as ImageIcon,
  Maximize,
  MessageSquare,
  Minus,
  MousePointer2,
  Network,
  PanelLeft,
  PenLine,
  Play,
  Plus,
  Redo2,
  Shapes,
  Sparkles,
  Spline,
  StickyNote,
  Table,
  Timer,
  Type,
  Undo2,
  Vote,
  X,
  type LucideIcon,
  Camera as CameraIcon,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { acceptFor } from '../../../shared/media';
import type { Board, BoardItem, BoardTone, ConnectorEnd, ConnectorStyle, ShapeKind } from '../../../shared/types/Board';
import { formatLongDate } from '../../domain/dates';
import { useAiFeature } from '../../hooks/useAiStatus';
import { openRoomSettings } from '../../app/roomSettingsMenu';
import { pickFiles, uploadMedia } from '../editor/mediaUpload';
import { CameraDialog } from '../../components/CameraDialog';
import { BoardItemView, pathFrom } from './BoardItemView';
import { BoardLibraryPanel, LIBRARY_MIME, libraryMaker, type LibraryMaker } from './BoardLibraryPanel';
import { BoardMinimap } from './BoardMinimap';
import { BoardSelectionBar } from './BoardSelectionBar';
import {
  addMindChild,
  addMindSibling,
  tidyMind,
  alignItems,
  connectorEnds,
  connectorPath,
  createConnector,
  createItem,
  duplicate,
  fitCamera,
  groupItems,
  History,
  INKS,
  inkCss,
  intersects,
  itemAt,
  itemBounds,
  mindMap,
  mindMapFromTree,
  newId,
  normalizeRect,
  paletteFor,
  PAPERS,
  perDay,
  removeItems,
  restack,
  settleConnectors,
  slideCamera,
  slideOrder,
  strokeItem,
  strokeOf,
  toWorld,
  TONES,
  ungroupItems,
  unionBounds,
  vote,
  withGroups,
  zoomAt,
  type Camera,
  type Point,
  type Rect,
} from './boardModel';

type Tool = 'select' | 'hand' | 'sticky' | 'shape' | 'pen' | 'connector' | 'text' | 'frame' | 'mind' | 'ai-mind' | 'image' | 'table' | 'chart' | 'comment' | 'vote' | 'timer';

const TOOLS: { id: Tool; label: string; key?: string; Icon: LucideIcon }[] = [
  { id: 'select', label: 'Select', key: 'V', Icon: MousePointer2 },
  { id: 'hand', label: 'Move the board', key: 'H', Icon: Hand },
  { id: 'sticky', label: 'Sticky note', key: 'S', Icon: StickyNote },
  { id: 'shape', label: 'Shapes', key: 'R', Icon: Shapes },
  { id: 'pen', label: 'Pen', key: 'P', Icon: PenLine },
  { id: 'connector', label: 'Connector', key: 'A', Icon: Spline },
  { id: 'text', label: 'Text', key: 'T', Icon: Type },
  { id: 'frame', label: 'Frame', key: 'F', Icon: Frame },
  { id: 'mind', label: 'Mind map', key: 'M', Icon: Network },
  { id: 'ai-mind', label: 'AI mind map', Icon: Sparkles },
  { id: 'image', label: 'Picture', key: 'I', Icon: ImageIcon },
  { id: 'table', label: 'Table', Icon: Table },
  { id: 'chart', label: 'Chart', Icon: ChartColumn },
  { id: 'comment', label: 'Comment', key: 'C', Icon: MessageSquare },
  { id: 'vote', label: 'Vote', Icon: Vote },
  { id: 'timer', label: 'Timer', Icon: Timer },
];
const SHAPE_OPTIONS: [ShapeKind, string, string][] = [
  ['rect', 'Square', 'M4 4h16v16H4z'],
  ['ellipse', 'Circle', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
  ['triangle', 'Triangle', 'M12 3l10 18H2z'],
  ['diamond', 'Diamond', 'M12 2l10 10-10 10L2 12z'],
  ['hexagon', 'Hexagon', 'M7 3h10l5 9-5 9H7l-5-9z'],
  ['star', 'Star', 'M12 3l2.6 5.6 6 .7-4.5 4 1.3 6L12 16.5 6.6 19.3l1.3-6L3.4 9.3l6-.7z'],
  ['pill', 'Pill', 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z'],
  ['bubble', 'Speech bubble', 'M4 5h16v11H9l-5 4z'],
];
const LINE_OPTIONS: [ConnectorStyle, string, string][] = [
  ['straight', 'Straight', 'M4 20L20 4'],
  ['curve', 'Curved', 'M4 18C8 4 16 20 20 6'],
  ['elbow', 'Elbow', 'M4 6h8v12h8'],
];
const PATTERNS = ['dots', 'grid', 'plain'] as const;
const EDITABLE = new Set<BoardItem['type']>(['sticky', 'text', 'shape', 'checklist', 'frame', 'connector', 'chart', 'table', 'comment', 'timer']);

type Drag =
  | { kind: 'pan'; start: Point; cam: Camera }
  | { kind: 'move'; start: Point; origin: Map<string, Point>; before: BoardItem[]; moved: boolean }
  | { kind: 'resize'; id: string; start: Point; origin: { w: number; h: number; dx?: number; dy?: number }; before: BoardItem[] }
  | { kind: 'marquee'; start: Point; now: Point; additive: Set<string> }
  | { kind: 'pen'; points: Point[] }
  | { kind: 'connector'; from: ConnectorEnd; to: Point };

interface Props {
  initial: Board;
  /** Today as YYYY-MM-DD. */
  today: string;
  onBack: () => void;
}

/**
 * A Miro- and Canva-style board: endless paper to pan and zoom, with notes, shapes, connectors, pen,
 * text, frames, mind maps, tables, charts, comments, votes, a timer and pictures, a library of elements
 * and templates, and Present and Export. Everything autosaves to `boards/<id>.json` in the vault.
 */
export function BoardEditor({ initial, today, onBack }: Props) {
  const [board, setBoard] = useState(initial);
  const [items, setItems] = useState<BoardItem[]>(initial.items);
  const [cam, setCam] = useState<Camera>({ x: 0, y: 0, z: 1 });
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [tool, setTool] = useState<Tool>('select');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('rect');
  const [lineStyle, setLineStyle] = useState<ConnectorStyle>('straight');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ink, setInk] = useState('ink');
  const [paper, setPaper] = useState(PAPERS[0].color);
  const [library, setLibrary] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1100);
  const [exportMenu, setExportMenu] = useState(false);
  const [present, setPresent] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // The AI mind map asks for an idea where the board was clicked.
  const [aiPrompt, setAiPrompt] = useState<{ at: Point; left: number; top: number; idea: string; busy: boolean; error?: string } | null>(null);
  const boardAi = useAiFeature('board-ai');
  const [live, setLive] = useState<{ values: number[]; labels: string[] } | null>(null);
  const [status, setStatus] = useState<'saved' | 'saving' | 'dirty' | { error: string }>('saved');
  const history = useRef(new History());
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const spaceDown = useRef(false);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number; mid: Point; cam: Camera } | null>(null);
  const itemsRef = useRef(items);
  const [canUndo, setCanUndo] = useState({ undo: false, redo: false });
  const syncHistory = () => setCanUndo({ undo: history.current.canUndo, redo: history.current.canRedo });
  useLayoutEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const tone: BoardTone = board.tone ?? 'theme';
  const pal = paletteFor(tone);
  // Connectors follow the items they are stuck to; this is what is drawn, hit-tested and saved.
  const shown = useMemo(() => settleConnectors(items), [items]);
  const byId = useMemo(() => new Map(shown.filter((i) => i.type !== 'connector').map((i) => [i.id, i])), [shown]);
  const commentNumbers = useMemo(() => new Map(shown.filter((i) => i.type === 'comment').map((i, k) => [i.id, k + 1])), [shown]);
  const slides = useMemo(() => {
    const frames = slideOrder(shown);
    if (frames.length) return frames.map((f) => ({ rect: itemBounds(f), title: f.type === 'frame' ? f.title : '' }));
    const all = unionBounds(shown);
    return all ? [{ rect: all, title: board.title }] : [];
  }, [shown, board.title]);

  // Start framed on whatever is on the board, and keep track of the stage's size.
  useLayoutEffect(() => {
    const el = stage.current;
    // Measuring the stage is only possible once it's laid out, so the first camera is set here.
    if (el) setCam(fitCamera(unionBounds(initial.items), { w: el.clientWidth, h: el.clientHeight }));
  }, [initial.items]);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Charts that count notes read them once, when the first such chart appears.
  const needsNotes = items.some((i) => i.type === 'chart' && i.source === 'notes');
  useEffect(() => {
    if (!needsNotes || live) return;
    let on = true;
    void window.paroh.notes.list().then((r) => on && r.ok && setLive(perDay(r.value.map((n) => n.createdAt), new Date())));
    return () => {
      on = false;
    };
  }, [needsNotes, live]);

  // Typing into a note is one undo step, taken as editing starts.
  useEffect(() => {
    if (editing) {
      history.current.push(itemsRef.current);
      syncHistory();
    }
  }, [editing]);

  // Autosave, a moment after the last change, and straight away when the board is closed.
  const firstRender = useRef(true);
  const unsaved = useRef<Board | null>(null);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setStatus('dirty');
    const next = { ...board, items: settleConnectors(items) };
    unsaved.current = next;
    const t = window.setTimeout(async () => {
      setStatus('saving');
      const r = await window.paroh.boards.save(next);
      if (r.ok) {
        if (unsaved.current === next) unsaved.current = null;
        setStatus('saved');
        setBoard((b) => ({ ...b, updatedAt: r.value.updatedAt }));
      } else setStatus({ error: r.error });
    }, 700);
    return () => window.clearTimeout(t);
    // `board` changes only through the title, paper and tone here; updatedAt is not a reason to save again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, board.title, board.paper, board.tone]);

  useEffect(
    () => () => {
      if (unsaved.current) void window.paroh.boards.save(unsaved.current);
    },
    [],
  );

  // Text, checklists and tables grow with what's written in them; keep their stored height true.
  useLayoutEffect(() => {
    const el = world.current;
    if (!el) return;
    let changed = false;
    const nodes = new Map([...el.querySelectorAll<HTMLElement>('[data-id]')].map((n) => [n.dataset.id, n]));
    const next = items.map((item) => {
      if (item.type !== 'text' && item.type !== 'checklist' && item.type !== 'table') return item;
      const h = nodes.get(item.id)?.offsetHeight;
      if (!h || Math.abs(h - item.h) < 2) return item;
      changed = true;
      return { ...item, h };
    });
    if (changed) setItems(next);
  }, [items, editing]);

  /** Commits a change with an undo step. */
  const commit = useCallback((next: BoardItem[], before = itemsRef.current) => {
    history.current.push(before);
    setItems(next);
    syncHistory();
  }, []);

  const screenPoint = (e: { clientX: number; clientY: number }): Point => {
    const r = stage.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const worldPoint = (e: { clientX: number; clientY: number }) => toWorld(cam, screenPoint(e));
  const viewCentre = (): Point => toWorld(cam, { x: size.w / 2, y: size.h / 2 });

  /** Adds items (frames behind everything), selects them and goes back to the select tool. */
  const addMany = useCallback(
    (added: BoardItem[], edit?: string) => {
      const frames = added.filter((i) => i.type === 'frame');
      const rest = added.filter((i) => i.type !== 'frame');
      commit([...frames, ...itemsRef.current, ...rest]);
      setSelected(new Set(added.filter((i) => i.type !== 'connector').map((i) => i.id)));
      if (edit) setEditing(edit);
      setTool('select');
    },
    [commit],
  );
  const add = useCallback((item: BoardItem, edit = false) => addMany([item], edit ? item.id : undefined), [addMany]);
  const fromLibrary = (make: LibraryMaker, at?: Point) => addMany(make(at ?? viewCentre(), formatLongDate(today)));

  const addImages = useCallback(
    async (files: File[], at?: Point) => {
      const centre = at ?? toWorld(cam, { x: size.w / 2, y: size.h / 2 });
      let offset = 0;
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        // Kept with this board: media/boards/<id>/.
        const saved = await uploadMedia(file, { kind: 'board', id: board.id });
        if (!saved.ok) {
          setStatus({ error: saved.error });
          continue;
        }
        const dims = await imageSize(file);
        const scale = Math.min(1, 480 / Math.max(dims.w, dims.h));
        const w = Math.round(dims.w * scale);
        const h = Math.round(dims.h * scale);
        add({ id: newId(), type: 'image', x: Math.round(centre.x - w / 2 + offset), y: Math.round(centre.y - h / 2 + offset), w, h, src: saved.value.path });
        offset += 28;
      }
    },
    [add, cam, size, board.id],
  );
  const pickPictures = () => void pickFiles(acceptFor('image'), true).then((f) => addImages(f));
  const [camera, setCamera] = useState(false);

  // ----- Present -----

  const goSlide = useCallback(
    (index: number) => {
      if (!slides.length) return;
      const k = Math.max(0, Math.min(slides.length - 1, index));
      setPresent(k);
      setSelected(new Set());
      setEditing(null);
      const el = stage.current;
      // Fullscreen hides the top bar, so measure after the layout settles.
      requestAnimationFrame(() => el && setCam(slideCamera(slides[k].rect, { w: el.clientWidth, h: el.clientHeight })));
    },
    [slides],
  );
  const startPresenting = () => {
    if (!slides.length) return setMessage('Add something to the board first. Frames become slides.');
    void root.current?.requestFullscreen?.().catch(() => {});
    goSlide(0);
  };
  const stopPresenting = useCallback(() => {
    setPresent(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    if (present === null) return;
    const onFs = () => !document.fullscreenElement && setPresent(null);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [present]);

  // ----- Export -----

  async function exportAs(kind: 'png' | 'svg', scope: 'board' | 'selection') {
    setExportMenu(false);
    setMessage('Drawing the board…');
    try {
      const [{ boardToSvg, svgToPng, pictureDataUrl }, { BOARD_FONT_CSS }] = await Promise.all([import('./boardSvg'), import('./boardFonts')]);
      const picked = withGroups(shown, selected);
      const chosen = scope === 'selection' ? shown.filter((i) => picked.has(i.id) || (i.type === 'connector' && i.from.id && i.to.id && picked.has(i.from.id) && picked.has(i.to.id))) : shown;
      const b = unionBounds(chosen);
      const area = scope === 'selection' && b ? { x: b.x - 32, y: b.y - 48, w: b.w + 64, h: b.h + 80 } : undefined;
      const { svg, w, h } = await boardToSvg({ items: chosen, tone, area, live, readPicture: pictureDataUrl, fontCss: BOARD_FONT_CSS });
      const data = kind === 'svg' ? svg : await svgToPng(svg, w, h, 2);
      const r = await window.paroh.boards.exportFile(board.title, kind, data);
      setMessage(r.ok ? (r.value ? `Saved to ${r.value.path}` : null) : r.error);
    } catch (e) {
      setMessage(`The board was not exported: ${(e as Error).message}`);
    }
  }

  // ----- Pointer handling -----

  function onStagePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (present !== null) {
      if (e.button === 0) goSlide(present + 1);
      return;
    }
    if (editing) stopEditing(editing);
    setExportMenu(false);
    pointers.current.set(e.pointerId, screenPoint(e));
    stage.current!.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam };
      setDrag(null);
      return;
    }
    const p = worldPoint(e);
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]');

    if (tool === 'hand' || spaceDown.current || e.button === 1) {
      setDrag({ kind: 'pan', start: screenPoint(e), cam });
      return;
    }
    if (handle) {
      const id = handle.dataset.handle!;
      const item = items.find((i) => i.id === id)!;
      setDrag({ kind: 'resize', id, start: p, origin: { w: item.w, h: item.h, ...(item.type === 'arrow' ? { dx: item.dx, dy: item.dy } : {}) }, before: items });
      return;
    }
    // A click that makes something keeps the browser from moving focus afterwards, so the new item's text box keeps it.
    if (tool !== 'select') e.preventDefault();
    switch (tool) {
      case 'pen':
        setDrag({ kind: 'pen', points: [p] });
        return;
      case 'connector': {
        const from = itemAt(shown, p);
        setDrag({ kind: 'connector', from: from ? { id: from.id, x: p.x, y: p.y } : { x: Math.round(p.x), y: Math.round(p.y) }, to: p });
        return;
      }
      case 'vote': {
        const hit = (target && items.find((i) => i.id === target.dataset.id)) || itemAt(shown, p);
        if (hit && (hit.type === 'sticky' || hit.type === 'shape')) commit(vote(items, hit.id, e.altKey || e.shiftKey ? -1 : 1));
        return;
      }
      case 'comment':
        add(createItem('comment', p), true);
        return;
      case 'ai-mind': {
        const s = screenPoint(e);
        setAiPrompt({ at: p, left: Math.min(Math.max(12, s.x - 160), size.w - 340), top: Math.min(Math.max(12, s.y - 20), size.h - 200), idea: '', busy: false });
        setTool('select');
        return;
      }
      case 'mind': {
        // Just the main idea: Tab grows branches from it.
        const [root] = mindMap(p, '', []);
        add(root, true);
        return;
      }
      case 'sticky':
        add(createItem('sticky', p, { variant: paper }), true);
        return;
      case 'text': {
        const item = createItem('text', p);
        add(item.type === 'text' ? { ...item, color: ink } : item, true);
        return;
      }
      case 'shape': {
        const item = createItem('shape', p, { variant: shapeKind });
        add(item.type === 'shape' ? { ...item, stroke: ink } : item, true);
        return;
      }
      case 'frame':
      case 'table':
      case 'chart':
      case 'timer':
        add(createItem(tool, p), tool === 'frame');
        return;
    }
    if (target) {
      const id = target.dataset.id!;
      let next = selected;
      if (e.shiftKey) {
        next = new Set(selected);
        for (const g of withGroups(items, new Set([id]))) {
          if (next.has(id)) next.delete(g);
          else next.add(g);
        }
      } else if (!selected.has(id)) next = withGroups(items, new Set([id]));
      setSelected(next);
      const origin = new Map(items.filter((i) => next.has(i.id) && !i.locked && i.type !== 'connector').map((i) => [i.id, { x: i.x, y: i.y }]));
      setDrag({ kind: 'move', start: p, origin, before: items, moved: false });
      return;
    }
    // A finger on empty paper moves the board, as on any map; a mouse draws a selection box.
    if (e.pointerType === 'touch') {
      setSelected(new Set());
      setDrag({ kind: 'pan', start: screenPoint(e), cam });
      return;
    }
    setDrag({ kind: 'marquee', start: p, now: p, additive: e.shiftKey ? new Set(selected) : new Set() });
    if (!e.shiftKey) setSelected(new Set());
  }

  function onStagePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, screenPoint(e));
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const start = pinch.current;
      const zoomed = zoomAt(start.cam, start.mid, dist / start.dist);
      setCam({ ...zoomed, x: zoomed.x + mid.x - start.mid.x, y: zoomed.y + mid.y - start.mid.y });
      return;
    }
    if (!drag) return;
    const p = worldPoint(e);
    switch (drag.kind) {
      case 'pan': {
        const s = screenPoint(e);
        setCam({ ...drag.cam, x: drag.cam.x + s.x - drag.start.x, y: drag.cam.y + s.y - drag.start.y });
        break;
      }
      case 'move': {
        const dx = p.x - drag.start.x;
        const dy = p.y - drag.start.y;
        if (!drag.moved && Math.hypot(dx, dy) * cam.z < 3) return;
        if (!drag.moved) setDrag({ ...drag, moved: true });
        setItems((cur) => cur.map((i) => (drag.origin.has(i.id) ? { ...i, x: Math.round(drag.origin.get(i.id)!.x + dx), y: Math.round(drag.origin.get(i.id)!.y + dy) } : i)));
        break;
      }
      case 'resize': {
        const dx = p.x - drag.start.x;
        const dy = p.y - drag.start.y;
        setItems((cur) =>
          cur.map((i) => {
            if (i.id !== drag.id) return i;
            if (i.type === 'arrow') return { ...i, dx: Math.round(drag.origin.dx! + dx), dy: Math.round(drag.origin.dy! + dy) };
            const keep = i.type === 'image' || i.type === 'sticker' || e.shiftKey;
            const w = Math.max(i.type === 'comment' ? 30 : 40, Math.round(drag.origin.w + dx));
            const h = keep ? Math.round((w * drag.origin.h) / drag.origin.w) : Math.max(30, Math.round(drag.origin.h + dy));
            if (i.type === 'draw') {
              const kx = w / drag.origin.w;
              const ky = h / drag.origin.h;
              const before = drag.before.find((b) => b.id === i.id) as typeof i;
              return { ...i, w, h, points: before.points.map((v, k) => Math.round((k % 2 ? v * ky : v * kx) * 10) / 10) };
            }
            return { ...i, w, h };
          }),
        );
        break;
      }
      case 'marquee':
        setDrag({ ...drag, now: p });
        break;
      case 'pen':
        setDrag({ kind: 'pen', points: [...drag.points, p] });
        break;
      case 'connector':
        setDrag({ ...drag, to: p });
        break;
    }
  }

  function onStagePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pinch.current) {
      if (pointers.current.size < 2) pinch.current = null;
      return;
    }
    if (!drag) return;
    switch (drag.kind) {
      case 'move':
        if (drag.moved) commit(itemsRef.current, drag.before);
        break;
      case 'resize':
        commit(itemsRef.current, drag.before);
        break;
      case 'marquee': {
        const rect = normalizeRect(drag.start, drag.now);
        if (rect.w > 2 || rect.h > 2) {
          const hit = shown.filter((i) => intersects(rect, itemBounds(i))).map((i) => i.id);
          setSelected(withGroups(items, new Set([...drag.additive, ...hit])));
        }
        break;
      }
      case 'pen': {
        const item = strokeItem(drag.points, ink, 3);
        if (item) commit([...items, item]);
        break;
      }
      case 'connector': {
        const end = itemAt(shown, drag.to, drag.from.id);
        const to: ConnectorEnd = end ? { id: end.id, x: drag.to.x, y: drag.to.y } : { x: Math.round(drag.to.x), y: Math.round(drag.to.y) };
        const far = Math.hypot(drag.to.x - drag.from.x, drag.to.y - drag.from.y) > 14;
        if ((end || far) && !(end && end.id === drag.from.id)) add(createConnector(drag.from, to, lineStyle, 'end', ink));
        break;
      }
    }
    setDrag(null);
  }

  function onDoubleClick(e: React.MouseEvent) {
    if (present !== null) return;
    // The stage captures the pointer while you press, so the event's own target is often the stage itself.
    // Ask what is really under the pointer, or a double-click on a note would read as one on empty paper.
    const under = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null) ?? (e.target as HTMLElement);
    // A double-click inside something being written in, or on a bar, selects words; it never adds things.
    if (under.closest('input, textarea, select, button, [contenteditable], [role="toolbar"], .board-text-edit, .widget-edit, .bt-edit, .comment-pop, .checklist-entries')) return;
    if (editing) return;
    const target = under.closest<HTMLElement>('[data-id]');
    if (target) {
      const item = items.find((i) => i.id === target.dataset.id);
      if (item && EDITABLE.has(item.type) && !item.locked) {
        setSelected(new Set([item.id]));
        setEditing(item.id);
      }
      return;
    }
    // Double-click on empty paper starts a line of text right there. Notes come from the toolbar (N).
    const text = createItem('text', worldPoint(e));
    add(text.type === 'text' ? { ...text, color: ink } : text, true);
  }

  // Wheel pans; pinch or Ctrl+wheel zooms around the pointer.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('.board-text-edit, .checklist-entries, .widget-edit, .bt-edit, .comment-pop')) return;
      e.preventDefault();
      if (el.classList.contains('presenting')) return;
      const r = el.getBoundingClientRect();
      const s = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (e.ctrlKey || e.metaKey) setCam((c) => zoomAt(c, s, Math.exp(-e.deltaY * 0.0022)));
      else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ----- Changes to the selection -----

  const selection = useMemo(() => shown.filter((i) => selected.has(i.id)), [shown, selected]);
  const removeSelected = useCallback(() => {
    if (!selected.size) return;
    const kept = new Set(itemsRef.current.filter((i) => selected.has(i.id) && i.locked).map((i) => i.id));
    if (kept.size < selected.size) commit(removeItems(itemsRef.current, selected));
    // Locked things stay, still selected, so the bar to unlock them is right there.
    setSelected(kept);
    if (kept.size) setMessage(kept.size === 1 ? 'That one is locked. Unlock it to delete it.' : 'Locked things were kept. Unlock them to delete them.');
  }, [selected, commit]);
  const duplicateSelected = useCallback(() => {
    const copies = duplicate(itemsRef.current.filter((i) => selected.has(i.id) && i.type !== 'connector')).map((c) => ({ ...c, locked: undefined }));
    if (!copies.length) return;
    commit([...itemsRef.current, ...copies]);
    setSelected(new Set(copies.map((c) => c.id)));
  }, [selected, commit]);
  const patchSelected = (change: (item: BoardItem) => BoardItem) => commit(itemsRef.current.map((i) => (selected.has(i.id) ? change(i) : i)));
  const setLocked = (on: boolean) => commit(itemsRef.current.map((i) => (selected.has(i.id) ? { ...i, locked: on || undefined } : i)));
  const setGrouped = useCallback((on: boolean) => commit(on ? groupItems(itemsRef.current, selected) : ungroupItems(itemsRef.current, selected)), [selected, commit]);
  // Leaving a text box empty takes it away again, so a stray double-click leaves nothing behind.
  const stopEditing = useCallback(
    (id: string) => {
      setEditing(null);
      const it = itemsRef.current.find((i) => i.id === id);
      if (it && it.type === 'text' && !it.text.trim()) {
        commit(itemsRef.current.filter((i) => i.id !== id));
        setSelected(new Set());
      }
    },
    [commit],
  );
  /** Grows a mind map from one node: a branch below it, or a sibling beside it. Used while typing in the node. */
  const growMindFrom = useCallback(
    (id: string, sibling: boolean) => {
      const r = sibling ? addMindSibling(itemsRef.current, id) : addMindChild(itemsRef.current, id);
      if (!r) return;
      commit(tidyMind(r.items, r.id));
      setSelected(new Set([r.id]));
      setEditing(r.id);
    },
    [commit],
  );
  const growMind = useCallback(
    (sibling: boolean) => {
      const one = selection.length === 1 ? selection[0] : null;
      if (!one || one.type !== 'shape' || !one.mind) return false;
      const r = sibling ? addMindSibling(itemsRef.current, one.id) : addMindChild(itemsRef.current, one.id);
      if (!r) return false;
      commit(tidyMind(r.items, r.id));
      setSelected(new Set([r.id]));
      setEditing(r.id);
      return true;
    },
    [selection, commit],
  );

  const undo = useCallback(() => {
    const prev = history.current.undo(itemsRef.current);
    if (prev) {
      setItems(prev);
      setSelected(new Set());
      syncHistory();
    }
  }, []);
  const redo = useCallback(() => {
    const next = history.current.redo(itemsRef.current);
    if (next) {
      setItems(next);
      syncHistory();
    }
  }, []);

  const zoomBy = (factor: number) => setCam((c) => zoomAt(c, { x: size.w / 2, y: size.h / 2 }, factor));
  const fit = () => setCam(fitCamera(unionBounds(shown), size));

  // ----- Keyboard -----

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (present !== null) {
        if (e.key === 'Escape') stopPresenting();
        else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) goSlide(present + 1);
        else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) goSlide(present - 1);
        else if (e.key === 'Home') goSlide(0);
        else if (e.key === 'End') goSlide(slides.length - 1);
        else return;
        e.preventDefault();
        return;
      }
      if (e.key === ' ') {
        spaceDown.current = true;
        e.preventDefault();
      } else if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && k === 'y') {
        e.preventDefault();
        redo();
      } else if (mod && k === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if (mod && k === 'g') {
        e.preventDefault();
        if (selected.size) setGrouped(!e.shiftKey);
      } else if (mod && k === 'a') {
        e.preventDefault();
        setSelected(new Set(itemsRef.current.map((i) => i.id)));
      } else if (mod && (k === '=' || k === '+')) {
        e.preventDefault();
        zoomBy(1.2);
      } else if (mod && k === '-') {
        e.preventDefault();
        zoomBy(1 / 1.2);
      } else if (mod && k === '0') {
        e.preventDefault();
        fit();
      } else if (e.key === 'Tab' && growMind(false)) {
        e.preventDefault();
      } else if (e.key === 'Enter' && e.shiftKey && growMind(true)) {
        e.preventDefault();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeSelected();
      } else if (e.key === 'Escape') {
        if (exportMenu) setExportMenu(false);
        else if (selected.size) setSelected(new Set());
        else if (tool !== 'select') setTool('select');
        else onBack();
      } else if (e.key === 'Enter' && selected.size === 1) {
        const item = itemsRef.current.find((i) => selected.has(i.id));
        if (item && EDITABLE.has(item.type) && !item.locked) {
          e.preventDefault();
          setEditing(item.id);
        }
      } else if (e.key.startsWith('Arrow') && selected.size) {
        e.preventDefault();
        const step = e.shiftKey ? 20 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        commit(itemsRef.current.map((i) => (selected.has(i.id) && !i.locked && i.type !== 'connector' ? { ...i, x: i.x + dx, y: i.y + dy } : i)));
      } else if (!mod && !e.altKey) {
        if (k === 'o' || k === 'd') {
          setShapeKind(k === 'o' ? 'ellipse' : 'diamond');
          setTool('shape');
          return;
        }
        const t = TOOLS.find((x) => x.key?.toLowerCase() === k);
        if (t?.id === 'image') pickPictures();
        else if (t) setTool(t.id);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => e.key === ' ' && (spaceDown.current = false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, tool, exportMenu, present, slides, undo, redo, duplicateSelected, removeSelected, setGrouped, growMind, goSlide, stopPresenting, onBack, items, size]);

  // Pasted pictures land on the board.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        void addImages(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addImages]);

  // ----- Drawing -----

  const selBounds = unionBounds(selection);
  const single = selection.length === 1 && !selection[0].locked && selection[0].type !== 'connector' ? selection[0] : null;
  const marquee = drag?.kind === 'marquee' ? normalizeRect(drag.start, drag.now) : null;
  const pattern = board.paper ?? 'dots';
  const dot = 24 * cam.z;
  const pictures = useMemo(() => {
    const seen = new Map<string, { src: string; w: number; h: number }>();
    for (const i of items) if (i.type === 'image' && !seen.has(i.src)) seen.set(i.src, { src: i.src, w: i.w, h: i.h });
    return [...seen.values()];
  }, [items]);
  const liveConnector = useMemo(() => {
    if (drag?.kind !== 'connector') return null;
    const end = itemAt(shown, drag.to, drag.from.id);
    const temp = createConnector(drag.from, end ? { id: end.id, x: drag.to.x, y: drag.to.y } : { x: drag.to.x, y: drag.to.y }, lineStyle);
    if (temp.type !== 'connector') return null;
    const { a, b } = connectorEnds(temp, byId);
    return { path: connectorPath(lineStyle, a, b), target: end };
  }, [drag, shown, byId, lineStyle]);
  const selbarPos = (() => {
    if (!selBounds || editing || drag || present !== null) return null;
    const left = Math.min(size.w - 16, Math.max(16, cam.x + (selBounds.x + selBounds.w / 2) * cam.z));
    const below = cam.y + (selBounds.y + selBounds.h) * cam.z + 18;
    const top = below + 56 > size.h ? Math.max(8, cam.y + selBounds.y * cam.z - 64) : below;
    return { left, top };
  })();
  const slide = present !== null ? slides[present] : null;

  return (
    <div ref={root} className={`board-editor ${present !== null ? 'is-presenting' : ''}`}>
      <div className="board-topbar">
        <button className="btn btn-ghost board-back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          Boards
        </button>
        <input className="board-title-input" aria-label="Board name" value={board.title} onChange={(e) => setBoard({ ...board, title: e.target.value })} />
        <span className={`board-status ${typeof status === 'object' ? 'error-text' : ''}`} role="status">
          {typeof status === 'object' ? `Not saved: ${status.error}` : status === 'saved' ? 'Saved' : 'Saving…'}
        </span>
        <div className="board-toolbar" role="toolbar" aria-label="Board tools">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              className={`board-tool ${tool === t.id ? 'on' : ''}`}
              aria-label={t.key ? `${t.label} (${t.key})` : t.label}
              aria-pressed={tool === t.id}
              title={t.key ? `${t.label} (${t.key})` : t.label}
              onClick={() => (t.id === 'image' ? pickPictures() : setTool(t.id))}
            >
              <t.Icon size={18} aria-hidden="true" />
            </button>
          ))}
          <button className="board-tool" aria-label="Camera" title="Take a photo with the camera" onClick={() => setCamera(true)}>
            <CameraIcon size={18} aria-hidden="true" />
          </button>
        </div>
        {camera && (
          <CameraDialog
            allowVideo={false}
            onClose={() => setCamera(false)}
            onCapture={(file) => {
              setCamera(false);
              void addImages([file]);
            }}
          />
        )}
        <span className="grow" />
        <div className="board-tones" role="group" aria-label="Paper colour">
          {TONES.map((t) => (
            <button key={t.id} className={tone === t.id ? 'on' : ''} aria-pressed={tone === t.id} onClick={() => setBoard({ ...board, tone: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
        <button className={`icon-btn board-lib-toggle ${library ? 'on' : ''}`} aria-label="Library" aria-pressed={library} title="Elements, templates, text and uploads" onClick={() => setLibrary((l) => !l)}>
          <PanelLeft size={17} aria-hidden="true" />
        </button>
        <span className="board-menu-wrap">
          <button className="btn btn-small board-export" aria-expanded={exportMenu} onClick={() => setExportMenu((m) => !m)}>
            <Download size={14} aria-hidden="true" />
            Export
          </button>
          {exportMenu && (
            <span className="board-menu" role="group" aria-label="Export">
              <button onClick={() => void exportAs('png', 'board')}>Whole board as PNG</button>
              <button onClick={() => void exportAs('svg', 'board')}>Whole board as SVG</button>
              {selection.length > 0 && <button onClick={() => void exportAs('png', 'selection')}>Selection as PNG</button>}
              {selection.length > 0 && <button onClick={() => void exportAs('svg', 'selection')}>Selection as SVG</button>}
            </span>
          )}
        </span>
        <button className="btn btn-small board-present" onClick={startPresenting}>
          <Play size={13} aria-hidden="true" />
          Present
        </button>
      </div>

      <div className="board-body">
        {library && present === null && <BoardLibraryPanel pictures={pictures} onAdd={(make) => fromLibrary(make)} onPickPictures={pickPictures} onDropFiles={(f) => void addImages(f)} />}

        <div className="board-stage-wrap">
          <div
            ref={stage}
            className={`board-stage paper-${pattern} tone-${tone} tool-${tool} ${drag?.kind === 'pan' ? 'panning' : ''} ${present !== null ? 'presenting' : ''}`}
            style={{ backgroundSize: `${dot}px ${dot}px`, backgroundPosition: `${cam.x}px ${cam.y}px` }}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onPointerCancel={onStagePointerUp}
            onDoubleClick={onDoubleClick}
            onContextMenu={(e) => {
              if (tool !== 'vote') return;
              e.preventDefault();
              const hit = itemAt(shown, worldPoint(e));
              if (hit) commit(vote(items, hit.id, -1));
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const make = libraryMaker(e.dataTransfer.getData(LIBRARY_MIME));
              if (make) fromLibrary(make, worldPoint(e));
              else void addImages(Array.from(e.dataTransfer.files), worldPoint(e));
            }}
            role="application"
            aria-label={`Board: ${board.title}. ${items.length} items. V selects, S adds a note, R a shape, A a connector, T text, F a frame, M a mind map. With a mind-map idea selected, Tab adds a branch and Shift+Enter a sibling.`}
          >
            <div ref={world} className="board-world" style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})` }}>
              {shown.map((item) => (
                <BoardItemView
                  key={item.id}
                  item={item}
                  pal={pal}
                  selected={selected.has(item.id)}
                  editing={editing === item.id}
                  ends={item.type === 'connector' ? connectorEnds(item, byId) : undefined}
                  number={commentNumbers.get(item.id)}
                  live={live}
                  onChange={(next) => {
                    // Typing is one undo step per edit session; ticking a box is its own step.
                    if (editing !== item.id) commit(items.map((i) => (i.id === item.id ? next : i)));
                    else setItems((cur) => cur.map((i) => (i.id === item.id ? next : i)));
                  }}
                  onStopEdit={() => stopEditing(item.id)}
                  onMindKey={item.type === 'shape' && item.mind ? (sibling) => growMindFrom(item.id, sibling) : undefined}
                />
              ))}
              {drag?.kind === 'pen' && (
                <svg className="board-live" aria-hidden="true">
                  <path d={pathFrom(drag.points.flatMap((p) => [p.x, p.y]))} stroke={strokeOf(ink, pal)} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {liveConnector && (
                <svg className="board-live" aria-hidden="true">
                  {liveConnector.target && <rect {...padRect(itemBounds(liveConnector.target), 6)} rx={10} className="board-live-target" />}
                  <path d={liveConnector.path.d} stroke={strokeOf(ink, pal)} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeDasharray="6 4" />
                </svg>
              )}
              {selBounds && !editing && present === null && (
                <div className="selection-box" style={{ left: selBounds.x - 6, top: selBounds.y - 6, width: selBounds.w + 12, height: selBounds.h + 12, borderWidth: 1.5 / cam.z }}>
                  {single && (
                    <span
                      className="resize-handle"
                      data-handle={single.id}
                      style={single.type === 'arrow' ? { left: single.dx < 0 ? 6 - 7 / cam.z : 'auto', right: single.dx < 0 ? 'auto' : 6 - 7 / cam.z, top: single.dy < 0 ? 6 - 7 / cam.z : 'auto', bottom: single.dy < 0 ? 'auto' : 6 - 7 / cam.z, width: 14 / cam.z, height: 14 / cam.z } : { width: 14 / cam.z, height: 14 / cam.z, right: -7 / cam.z, bottom: -7 / cam.z }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              )}
              {slide && present !== null && <div className="present-mask" aria-hidden="true" style={{ left: slide.rect.x - 12, top: slide.rect.y - 12, width: slide.rect.w + 24, height: slide.rect.h + 24 }} />}
              {marquee && <div className="marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h, borderWidth: 1 / cam.z }} />}
            </div>

            {items.length === 0 && (
              <div className="board-empty" aria-hidden="true">
                <div className="board-empty-title">An empty board</div>
                <p>Pick a tool above, drag something in from the library, or double-click for a note.</p>
              </div>
            )}
          </div>

          {present === null && (tool === 'shape' || tool === 'connector' || tool === 'sticky' || tool === 'pen' || tool === 'text' || tool === 'mind' || tool === 'ai-mind' || tool === 'vote') && (
            <div className="board-tool-options" role="group" aria-label={`${TOOLS.find((t) => t.id === tool)?.label} options`} onPointerDown={(e) => e.stopPropagation()}>
              {tool === 'shape' &&
                SHAPE_OPTIONS.map(([k, n, d]) => (
                  <button key={k} className={`board-opt ${shapeKind === k ? 'on' : ''}`} aria-label={n} aria-pressed={shapeKind === k} title={n} onClick={() => setShapeKind(k)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                      <path d={d} />
                    </svg>
                  </button>
                ))}
              {tool === 'connector' &&
                LINE_OPTIONS.map(([k, n, d]) => (
                  <button key={k} className={`board-opt ${lineStyle === k ? 'on' : ''}`} aria-label={n} aria-pressed={lineStyle === k} title={n} onClick={() => setLineStyle(k)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={d} />
                    </svg>
                  </button>
                ))}
              {tool === 'sticky' &&
                PAPERS.map((p) => <button key={p.color} className={`board-opt swatch ${paper === p.color ? 'on' : ''}`} style={{ background: p.color }} aria-label={p.name} aria-pressed={paper === p.color} title={p.name} onClick={() => setPaper(p.color)} />)}
              {(tool === 'pen' || tool === 'text' || tool === 'connector' || tool === 'shape') && <span className="board-opt-sep" aria-hidden="true" />}
              {(tool === 'pen' || tool === 'text' || tool === 'connector' || tool === 'shape') &&
                INKS.map((p) => (
                  <button key={p.color} className={`board-opt ink ${ink === p.color ? 'on' : ''}`} style={{ color: inkCss(p.color) }} aria-label={`Ink: ${p.name}`} aria-pressed={ink === p.color} title={p.name} onClick={() => setInk(p.color)}>
                    <span />
                  </button>
                ))}
              {tool === 'connector' && <span className="board-opt-hint">Drag from one thing to another</span>}
              {tool === 'ai-mind' && <span className="board-opt-hint">Click where the map should go, then type the idea. A local model suggests the branches.</span>}
              {tool === 'mind' && <span className="board-opt-hint">Click to place the main idea. While typing in a node, Tab adds a branch and Enter a sibling.</span>}
              {tool === 'vote' && <span className="board-opt-hint">Click a note or shape to vote. Shift-click or right-click takes a vote away.</span>}
            </div>
          )}

          {selbarPos && selection.length > 0 && (
            <BoardSelectionBar
              selection={selection}
              left={selbarPos.left}
              top={selbarPos.top}
              onPatch={patchSelected}
              onAlign={(how) => commit(alignItems(itemsRef.current, selected, how))}
              onLayer={(to) => commit(restack(itemsRef.current, selected, to))}
              onGroup={setGrouped}
              onLock={setLocked}
              onDuplicate={duplicateSelected}
              onDelete={removeSelected}
              onGrow={(sibling) => growMind(sibling)}
            />
          )}

          {present === null && (
            <>
              <div className="board-zoom" role="group" aria-label="Zoom and history" onPointerDown={(e) => e.stopPropagation()}>
                <button className="icon-btn small" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo.undo} onClick={undo}>
                  <Undo2 size={15} aria-hidden="true" />
                </button>
                <button className="icon-btn small" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canUndo.redo} onClick={redo}>
                  <Redo2 size={15} aria-hidden="true" />
                </button>
                <span className="board-zoom-sep" aria-hidden="true" />
                <button className="icon-btn small" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
                  <Minus size={15} aria-hidden="true" />
                </button>
                <button className="board-zoom-value" aria-label="Fit everything in view" title="Fit (Ctrl+0)" onClick={fit}>
                  {Math.round(cam.z * 100)}%
                </button>
                <button className="icon-btn small" aria-label="Zoom in" onClick={() => zoomBy(1.2)}>
                  <Plus size={15} aria-hidden="true" />
                </button>
                <button className="icon-btn small" aria-label="Fit everything in view" onClick={fit}>
                  <Maximize size={14} aria-hidden="true" />
                </button>
                <span className="board-zoom-sep" aria-hidden="true" />
                <button className="board-pattern" aria-label={`Paper pattern: ${pattern}. Change it.`} title="Dots, grid or plain paper" onClick={() => setBoard({ ...board, paper: PATTERNS[(PATTERNS.indexOf(pattern) + 1) % PATTERNS.length] })}>
                  {pattern === 'dots' ? 'Dots' : pattern === 'grid' ? 'Grid' : 'Plain'}
                </button>
              </div>
              {items.length > 0 && <BoardMinimap items={shown} cam={cam} size={size} onLook={(p) => setCam((c) => ({ ...c, x: size.w / 2 - p.x * c.z, y: size.h / 2 - p.y * c.z }))} />}
            </>
          )}

          {aiPrompt && present === null && (
            <form
              className="board-ai-pop"
              style={{ left: aiPrompt.left, top: aiPrompt.top }}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') setAiPrompt(null);
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const idea = aiPrompt.idea.trim();
                if (!idea || aiPrompt.busy) return;
                setAiPrompt({ ...aiPrompt, busy: true, error: undefined });
                void window.paroh.localAi.mindMap(idea).then((r) => {
                  if (!r.ok) return setAiPrompt((a) => a && { ...a, busy: false, error: r.error });
                  const map = mindMapFromTree(aiPrompt.at, r.value);
                  addMany(map);
                  setSelected(new Set([map[0].id]));
                  setAiPrompt(null);
                });
              }}
            >
              <span className="board-ai-head">
                <Sparkles size={15} aria-hidden="true" /> AI mind map
              </span>
              {boardAi === false ? (
                <>
                  <span className="board-ai-note">The local model on this computer turns an idea into branches you can change. Nothing leaves the laptop.</span>
                  <span className="board-ai-actions">
                    <button type="button" className="btn btn-small btn-primary" onClick={() => openRoomSettings({ focus: 'board-ai' })}>
                      Turn on in settings
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setAiPrompt(null)}>
                      Not now
                    </button>
                  </span>
                </>
              ) : (
                <>
                  <input autoFocus className="board-ai-input" aria-label="Your idea" placeholder="What’s the idea? e.g. Launch Paroh 2" maxLength={500} value={aiPrompt.idea} disabled={aiPrompt.busy} onChange={(e) => setAiPrompt({ ...aiPrompt, idea: e.target.value })} />
                  {aiPrompt.error && <span className="board-ai-note error-text">{aiPrompt.error}</span>}
                  <span className="board-ai-actions">
                    <button type="submit" className="btn btn-small btn-primary" disabled={!aiPrompt.idea.trim() || aiPrompt.busy}>
                      {aiPrompt.busy ? 'Thinking…' : 'Make the map'}
                    </button>
                    <button type="button" className="btn btn-small" onClick={() => setAiPrompt(null)}>
                      Cancel
                    </button>
                  </span>
                </>
              )}
            </form>
          )}

          {message && present === null && (
            <div className="board-message" role="status">
              <span>{message}</span>
              <button className="icon-btn small" aria-label="Dismiss" onClick={() => setMessage(null)}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {slide && present !== null && (
            <div className="board-present-bar" role="group" aria-label="Presenting" onPointerDown={(e) => e.stopPropagation()}>
              <button className="icon-btn small" aria-label="Previous slide" disabled={present === 0} onClick={() => goSlide(present - 1)}>
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <span className="present-count">
                {present + 1} / {slides.length}
                {slide.title && <span className="present-title"> · {slide.title}</span>}
              </span>
              <button className="icon-btn small" aria-label="Next slide" disabled={present === slides.length - 1} onClick={() => goSlide(present + 1)}>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
              <button className="btn btn-small" onClick={stopPresenting}>
                Stop
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function padRect(r: Rect, n: number): { x: number; y: number; width: number; height: number } {
  return { x: r.x - n, y: r.y - n, width: r.w + n * 2, height: r.h + n * 2 };
}

function imageSize(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300 });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ w: 400, h: 300 });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}
