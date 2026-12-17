import { Lock } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { BoardItem, StickerKind } from '../../../shared/types/Board';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { arrowHead, connectorPath, fillOf, shapePath, shapeTextBox, strokeOf, textOn, type Anchor, type Palette } from './boardModel';
import { ChartView, CommentPin, TableView, TimerView } from './BoardWidgets';

interface Props {
  item: BoardItem;
  pal: Palette;
  selected: boolean;
  editing: boolean;
  /** Commits a change to this item (typing, ticking a box). */
  onChange: (next: BoardItem) => void;
  onStopEdit: () => void;
  /** For a connector: where its ends are now, with the sides they leave from. */
  ends?: { a: Anchor; b: Anchor };
  /** For a comment: its number on the board. */
  number?: number;
  /** For a chart that counts notes: the counts for the last seven days. */
  live?: { values: number[]; labels: string[] } | null;
  /** For a mind-map node: Tab adds a branch, Enter adds a sibling, straight from typing. */
  onMindKey?: (sibling: boolean) => void;
}

export const STICKER_PATHS: Record<StickerKind, { d: string; filled: boolean }> = {
  spark: { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', filled: true },
  check: { d: 'M5 12l5 5 9-11', filled: false },
  heart: { d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', filled: true },
  flag: { d: 'M5 21V4h12l-2 4 2 4H5', filled: false },
};

/** One thing on the board. Positioned in board units; the parent scales the whole world. */
export function BoardItemView({ item, pal, selected, editing, onChange, onStopEdit, ends, number, live, onMindKey }: Props) {
  const box: CSSProperties = { left: item.x, top: item.y, width: item.w, height: item.h, transform: item.rotate ? `rotate(${item.rotate}deg)` : undefined };
  const cls = `board-item item-${item.type} ${selected ? 'selected' : ''} ${editing ? 'editing' : ''} ${item.locked ? 'locked' : ''}`;
  const lock = item.locked ? (
    <span className="board-lock" aria-hidden="true">
      <Lock size={11} />
    </span>
  ) : null;
  const textArea = (value: string, set: (v: string) => void, style?: CSSProperties, placeholder = 'Write something') => (
    <textarea
      className="board-text-edit"
      autoFocus
      value={value}
      placeholder={placeholder}
      style={style}
      aria-label="Edit text"
      // Carry on writing at the end, rather than in front of what is there.
      onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
      onChange={(e) => set(e.target.value)}
      onBlur={onStopEdit}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (onMindKey && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey))) {
          // In a mind map, Tab grows a branch and Enter a sibling, like an outliner. Shift+Enter still breaks a line.
          e.preventDefault();
          onMindKey(e.key === 'Enter');
          return;
        }
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) onStopEdit();
      }}
    />
  );
  const votes = (n: number | undefined, color: string): ReactNode =>
    n ? (
      <span className="board-votes" style={{ color }} aria-label={`${n} ${n === 1 ? 'vote' : 'votes'}`}>
        ● {n}
      </span>
    ) : null;

  switch (item.type) {
    case 'sticky': {
      const ink = textOn(item.color, pal);
      const style: CSSProperties = { ...box, background: fillOf(item.color, pal), color: ink, fontWeight: item.bold ? 700 : undefined, border: pal.mono ? `1.5px solid ${pal.ink}` : undefined };
      return (
        <div className={`${cls} ${pal.mono ? 'mono' : ''}`} data-id={item.id} style={style}>
          {editing ? textArea(item.text, (text) => onChange({ ...item, text }), { color: ink, fontWeight: 'inherit' }) : <div className="sticky-text">{item.text || <span className="board-placeholder">Double-click to write</span>}</div>}
          {votes(item.votes, ink)}
          {lock}
        </div>
      );
    }
    case 'text': {
      const style: CSSProperties = {
        fontSize: item.size,
        color: strokeOf(item.color, pal),
        fontFamily: item.serif ? 'var(--font-serif)' : item.mono ? 'var(--font-mono)' : undefined,
        fontWeight: item.bold ? 700 : item.serif ? 400 : undefined,
        letterSpacing: item.mono ? '0.04em' : item.serif ? '-0.01em' : undefined,
      };
      return (
        <div className={cls} data-id={item.id} style={{ ...box, height: 'auto', minHeight: item.h }}>
          {editing ? textArea(item.text, (text) => onChange({ ...item, text }), style, 'Type here') : <div className="board-text" style={style}>{item.text || <span className="board-placeholder">Type here</span>}</div>}
          {lock}
        </div>
      );
    }
    case 'shape': {
      const t = shapeTextBox(item.shape, item.w, item.h);
      const ink = textOn(item.fill, pal);
      return (
        <div className={cls} data-id={item.id} style={box}>
          <svg className="shape-svg" viewBox={`0 0 ${item.w} ${item.h}`} aria-hidden="true">
            <path d={shapePath(item.shape, item.w, item.h)} fill={fillOf(item.fill, pal)} stroke={strokeOf(item.stroke, pal)} strokeWidth="1.8" strokeLinejoin="round" strokeDasharray={item.dash ? '7 5' : undefined} vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="shape-text" style={{ left: t.x, top: t.y, width: t.w, height: t.h, color: ink, fontWeight: item.bold ? 700 : 600 }}>
            {editing ? textArea(item.text, (text) => onChange({ ...item, text }), { textAlign: 'center', color: ink, fontWeight: 'inherit' }, item.mind ? 'An idea' : 'Label') : item.text}
          </div>
          {votes(item.votes, ink)}
          {lock}
        </div>
      );
    }
    case 'draw': {
      const d = pathFrom(item.points);
      return (
        <svg className={cls} data-id={item.id} style={{ ...box, overflow: 'visible' }} viewBox={`0 0 ${item.w} ${item.h}`} aria-hidden="true">
          <path d={d} fill="none" stroke={strokeOf(item.color, pal)} strokeWidth={item.width} strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(14, item.width + 10)} className="draw-hit" />
        </svg>
      );
    }
    case 'arrow': {
      const minX = Math.min(0, item.dx);
      const minY = Math.min(0, item.dy);
      const w = Math.abs(item.dx) || 1;
      const h = Math.abs(item.dy) || 1;
      const color = strokeOf(item.color, pal);
      const tip = { x: item.dx - minX, y: item.dy - minY };
      return (
        <svg className={cls} data-id={item.id} style={{ left: item.x + minX, top: item.y + minY, width: w, height: h, overflow: 'visible' }} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          <line x1={-minX} y1={-minY} x2={tip.x} y2={tip.y} stroke="transparent" strokeWidth="16" className="draw-hit" />
          <line x1={-minX} y1={-minY} x2={tip.x} y2={tip.y} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          <polygon points={arrowHead(tip, Math.atan2(item.dy, item.dx), 14)} fill={color} />
        </svg>
      );
    }
    case 'connector': {
      const a = ends?.a ?? item.from;
      const b = ends?.b ?? item.to;
      const path = connectorPath(item.style, a, b);
      const color = strokeOf(item.color, pal);
      return (
        <div className={cls} data-id={item.id} style={{ left: 0, top: 0, width: 0, height: 0 }}>
          <svg className="connector-svg" aria-hidden="true">
            <path d={path.d} fill="none" stroke="transparent" strokeWidth="16" className="draw-hit" />
            <path d={path.d} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={item.dash ? '7 5' : undefined} />
            {item.head !== 'none' && <polygon points={arrowHead(b, path.endAngle)} fill={color} />}
            {item.head === 'both' && <polygon points={arrowHead(a, path.startAngle)} fill={color} />}
          </svg>
          {(item.label || editing) && (
            <div className="connector-label" style={{ left: path.mid.x, top: path.mid.y, color, background: pal.paper }}>
              {editing ? (
                <input
                  className="connector-label-edit"
                  autoFocus
                  aria-label="Connector label"
                  value={item.label ?? ''}
                  onChange={(e) => onChange({ ...item, label: e.target.value })}
                  onBlur={onStopEdit}
                  onPointerDown={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' || e.key === 'Escape') onStopEdit();
                  }}
                />
              ) : (
                item.label
              )}
            </div>
          )}
        </div>
      );
    }
    case 'image':
      return <BoardImage item={item} cls={`${cls} ${pal.mono ? 'mono' : ''}`} box={box} lock={lock} />;
    case 'checklist': {
      const done = item.entries.filter((e) => e.done).length;
      return (
        <div className={`${cls} ${pal.mono ? 'mono' : ''}`} data-id={item.id} style={{ ...box, height: 'auto', minHeight: item.h, ['--paper' as string]: fillOf(item.color, pal), ['--ink' as string]: textOn(item.color, pal), border: pal.mono ? `1.5px solid ${pal.ink}` : undefined }}>
          <div className="checklist-head">
            <span className="checklist-title">{item.title}</span>
            <span className="checklist-count">
              {done}/{item.entries.length}
            </span>
          </div>
          {editing ? (
            textArea(
              [item.title, ...item.entries.map((e) => e.text)].join('\n'),
              (v) => {
                const [title, ...lines] = v.split('\n');
                onChange({ ...item, title, entries: lines.map((text, i) => ({ text, done: item.entries[i]?.text === text ? item.entries[i].done : false })) });
              },
              undefined,
              'Title, then one item per line',
            )
          ) : (
            <ul className="checklist-entries">
              {item.entries.map((e, i) => (
                <li key={i} className={e.done ? 'done' : ''}>
                  <input
                    type="checkbox"
                    checked={e.done}
                    aria-label={e.text || 'Item'}
                    disabled={item.locked}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    onChange={() => onChange({ ...item, entries: item.entries.map((x, k) => (k === i ? { ...x, done: !x.done } : x)) })}
                  />
                  <span>{e.text}</span>
                </li>
              ))}
            </ul>
          )}
          {lock}
        </div>
      );
    }
    case 'frame':
      return (
        <div className={`${cls} ${pal.mono ? 'mono' : ''}`} data-id={item.id} style={{ ...box, ['--paper' as string]: item.color, ['--frame-ink' as string]: pal.ink }}>
          <div className="frame-title">
            {editing ? (
              <input
                className="frame-title-edit"
                autoFocus
                aria-label="Frame title"
                value={item.title}
                onChange={(e) => onChange({ ...item, title: e.target.value })}
                onBlur={onStopEdit}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter' || e.key === 'Escape') onStopEdit();
                }}
              />
            ) : (
              item.title || 'Frame'
            )}
          </div>
          {lock}
        </div>
      );
    case 'sticker': {
      const p = STICKER_PATHS[item.icon];
      const color = strokeOf(item.color, pal);
      return (
        <div className={cls} data-id={item.id} style={box}>
          <svg className="sticker-svg" viewBox="0 0 24 24" aria-hidden="true">
            <path d={p.d} fill={p.filled ? color : 'none'} stroke={color} strokeWidth={p.filled ? 1.2 : 2.2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {lock}
        </div>
      );
    }
    case 'chart':
      return (
        <div className={cls} data-id={item.id} style={{ ...box, color: pal.ink, background: pal.paper, borderColor: pal.mono ? pal.ink : undefined }}>
          <ChartView item={item} pal={pal} editing={editing} live={live} onChange={onChange} onStopEdit={onStopEdit} />
          {lock}
        </div>
      );
    case 'table':
      return (
        // A table is exactly as tall as its rows, so it shrinks again after editing.
        <div className={cls} data-id={item.id} style={{ ...box, height: 'auto', color: pal.ink, background: pal.paper, ['--line' as string]: pal.mono ? pal.ink : undefined }}>
          <TableView item={item} editing={editing} onChange={onChange} onStopEdit={onStopEdit} />
          {lock}
        </div>
      );
    case 'comment':
      return (
        <div className={cls} data-id={item.id} style={box}>
          <CommentPin item={item} number={number ?? 1} editing={editing} onChange={onChange} onStopEdit={onStopEdit} />
        </div>
      );
    case 'timer':
      return (
        <div className={cls} data-id={item.id} style={{ ...box, color: pal.ink, background: pal.paper, borderColor: pal.mono ? pal.ink : undefined }}>
          <TimerView item={item} editing={editing} onChange={onChange} onStopEdit={onStopEdit} />
          {lock}
        </div>
      );
  }
}

function BoardImage({ item, cls, box, lock }: { item: Extract<BoardItem, { type: 'image' }>; cls: string; box: CSSProperties; lock: ReactNode }) {
  const { url, error } = useMediaUrl(item.src);
  return (
    <div className={cls} data-id={item.id} style={box}>
      {url ? <img src={url} alt="" draggable={false} /> : <div className="board-image-missing">{error ?? 'Loading…'}</div>}
      {lock}
    </div>
  );
}

/** A smooth path through the points (midpoint quadratic curves), so pen strokes look drawn, not plotted. */
export function pathFrom(flat: number[]): string {
  if (flat.length < 4) return '';
  let d = `M${flat[0]},${flat[1]}`;
  for (let i = 2; i < flat.length - 2; i += 2) {
    const mx = (flat[i] + flat[i + 2]) / 2;
    const my = (flat[i + 1] + flat[i + 3]) / 2;
    d += ` Q${flat[i]},${flat[i + 1]} ${mx},${my}`;
  }
  d += ` L${flat[flat.length - 2]},${flat[flat.length - 1]}`;
  return d;
}
