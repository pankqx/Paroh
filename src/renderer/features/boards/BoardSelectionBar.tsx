import {
  AArrowDown,
  AArrowUp,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Bold,
  BringToFront,
  Copy,
  GitBranchPlus,
  Group,
  ListPlus,
  Lock,
  LockOpen,
  SendToBack,
  Trash2,
  Ungroup,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import type { BoardItem, ConnectorStyle, ShapeKind } from '../../../shared/types/Board';
import { INKS, inkCss, PAPERS, type Alignment } from './boardModel';

const ALIGN: { how: Alignment; label: string; Icon: LucideIcon }[] = [
  { how: 'left', label: 'Align left edges', Icon: AlignStartVertical },
  { how: 'center', label: 'Centre across', Icon: AlignCenterVertical },
  { how: 'right', label: 'Align right edges', Icon: AlignEndVertical },
  { how: 'top', label: 'Align top edges', Icon: AlignStartHorizontal },
  { how: 'middle', label: 'Centre down', Icon: AlignCenterHorizontal },
  { how: 'bottom', label: 'Align bottom edges', Icon: AlignEndHorizontal },
  { how: 'spread-x', label: 'Space evenly across', Icon: AlignHorizontalDistributeCenter },
  { how: 'spread-y', label: 'Space evenly down', Icon: AlignVerticalDistributeCenter },
];
const SIZES = [14, 18, 22, 28, 34, 44, 56, 72, 96];
const SHAPES: [ShapeKind, string][] = [
  ['rect', 'Square'],
  ['ellipse', 'Circle'],
  ['triangle', 'Triangle'],
  ['diamond', 'Diamond'],
  ['hexagon', 'Hexagon'],
  ['star', 'Star'],
  ['pill', 'Pill'],
  ['bubble', 'Speech bubble'],
];

interface Props {
  selection: BoardItem[];
  /** Where to sit, in stage pixels: just under the selection. */
  left: number;
  top: number;
  onPatch: (change: (item: BoardItem) => BoardItem) => void;
  onAlign: (how: Alignment) => void;
  onLayer: (to: 'front' | 'back') => void;
  onGroup: (on: boolean) => void;
  onLock: (on: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** For one mind-map node: add a branch below it, or a sibling beside it. */
  onGrow?: (sibling: boolean) => void;
}

/** The floating bar under a selection: colour, type, line style, align, lock, layer and group. */
export function BoardSelectionBar({ selection, left, top, onPatch, onAlign, onLayer, onGroup, onLock, onDuplicate, onDelete, onGrow }: Props) {
  const [aligning, setAligning] = useState(false);
  const has = (...types: BoardItem['type'][]) => selection.some((i) => types.includes(i.type));
  const all = (...types: BoardItem['type'][]) => selection.every((i) => types.includes(i.type));
  const locked = selection.every((i) => i.locked);
  const grouped = selection.some((i) => i.group);
  const groupable = selection.length > 1 && !(grouped && new Set(selection.map((i) => i.group)).size === 1);
  const bold = selection.some((i) => 'bold' in i && i.bold);
  const one = selection.length === 1 ? selection[0] : null;
  const connector = one?.type === 'connector' ? one : null;
  const shape = one?.type === 'shape' ? one : null;
  const votes = selection.some((i) => 'votes' in i && i.votes);

  const fill = (color: string) =>
    onPatch((i) => {
      if (i.type === 'sticky' || i.type === 'checklist' || i.type === 'frame') return color === 'ink' || color === 'none' ? i : { ...i, color };
      if (i.type === 'shape') return { ...i, fill: color };
      return i;
    });
  const ink = (color: string) =>
    onPatch((i) => {
      if (i.type === 'text' || i.type === 'draw' || i.type === 'arrow' || i.type === 'connector' || i.type === 'sticker' || i.type === 'chart') return { ...i, color };
      if (i.type === 'shape') return { ...i, stroke: color };
      return i;
    });
  const size = (step: 1 | -1) =>
    onPatch((i) => {
      if (i.type !== 'text') return i;
      const at = SIZES.findIndex((s) => s >= i.size);
      const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, (at < 0 ? SIZES.length - 1 : at) + step))];
      return { ...i, size: next, h: Math.round(next * 1.45) };
    });

  return (
    <div className="board-selbar" role="toolbar" aria-label="Selection" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      {shape?.mind && !locked && onGrow && (
        <div className="selbar-group" role="group" aria-label="Grow the mind map">
          <button className="selbar-btn selbar-text" title="Add a branch (Tab)" onClick={() => onGrow(false)}>
            <GitBranchPlus size={15} aria-hidden="true" /> Branch
          </button>
          <button className="selbar-btn selbar-text" title="Add a sibling (Enter while typing, Shift+Enter when selected)" onClick={() => onGrow(true)}>
            <ListPlus size={15} aria-hidden="true" /> Sibling
          </button>
        </div>
      )}
      {!locked && has('sticky', 'checklist', 'frame', 'shape') && (
        <div className="selbar-swatches" role="group" aria-label="Fill colour">
          {PAPERS.map((p) => (
            <button key={p.color} className="selbar-swatch" style={{ background: p.color }} aria-label={`Fill: ${p.name}`} title={p.name} onClick={() => fill(p.color)} />
          ))}
          {has('shape') && (
            <>
              <button className="selbar-swatch solid" aria-label="Fill: solid ink" title="Solid ink" onClick={() => fill('ink')} />
              <button className="selbar-swatch empty" aria-label="Fill: none" title="No fill" onClick={() => fill('none')} />
            </>
          )}
        </div>
      )}
      {!locked && has('text', 'draw', 'arrow', 'connector', 'sticker', 'chart', 'shape') && (
        <div className="selbar-swatches" role="group" aria-label="Ink colour">
          {[...INKS, ...(has('chart') ? [{ name: 'Accent', color: 'accent' }] : [])].map((p) => (
            <button key={p.color} className="selbar-swatch ink" style={{ color: p.color === 'accent' ? 'var(--accent)' : inkCss(p.color) }} aria-label={`Ink: ${p.name}`} title={p.name} onClick={() => ink(p.color)}>
              <span />
            </button>
          ))}
        </div>
      )}
      {!locked && has('sticky', 'text', 'shape') && (
        <div className="selbar-group">
          <button className={`selbar-btn ${bold ? 'on' : ''}`} aria-label="Bold" aria-pressed={bold} title="Bold" onClick={() => onPatch((i) => (i.type === 'sticky' || i.type === 'text' || i.type === 'shape' ? { ...i, bold: !bold || undefined } : i))}>
            <Bold size={15} aria-hidden="true" />
          </button>
          {has('text') && (
            <>
              <button className="selbar-btn" aria-label="Smaller text" title="Smaller" onClick={() => size(-1)}>
                <AArrowDown size={16} aria-hidden="true" />
              </button>
              <button className="selbar-btn" aria-label="Bigger text" title="Bigger" onClick={() => size(1)}>
                <AArrowUp size={16} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      )}
      {!locked && shape && (
        <div className="selbar-group">
          <select className="selbar-select" aria-label="Shape" value={shape.shape} onChange={(e) => onPatch((i) => (i.type === 'shape' ? { ...i, shape: e.target.value as ShapeKind } : i))}>
            {SHAPES.map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          <button className={`selbar-btn text ${shape.dash ? 'on' : ''}`} aria-pressed={!!shape.dash} onClick={() => onPatch((i) => (i.type === 'shape' ? { ...i, dash: !i.dash || undefined } : i))}>
            Dashed
          </button>
        </div>
      )}
      {!locked && connector && (
        <div className="selbar-group">
          <select className="selbar-select" aria-label="Line style" value={connector.style} onChange={(e) => onPatch((i) => (i.type === 'connector' ? { ...i, style: e.target.value as ConnectorStyle } : i))}>
            <option value="straight">Straight</option>
            <option value="curve">Curved</option>
            <option value="elbow">Elbow</option>
          </select>
          <select className="selbar-select" aria-label="Arrowheads" value={connector.head} onChange={(e) => onPatch((i) => (i.type === 'connector' ? { ...i, head: e.target.value as 'none' | 'end' | 'both' } : i))}>
            <option value="none">No arrow</option>
            <option value="end">Arrow</option>
            <option value="both">Both ends</option>
          </select>
          <button className={`selbar-btn text ${connector.dash ? 'on' : ''}`} aria-pressed={!!connector.dash} onClick={() => onPatch((i) => (i.type === 'connector' ? { ...i, dash: !i.dash || undefined } : i))}>
            Dashed
          </button>
        </div>
      )}
      {!locked && votes && (
        <button className="selbar-btn text" onClick={() => onPatch((i) => ('votes' in i ? { ...i, votes: undefined } : i))}>
          Clear votes
        </button>
      )}
      <div className="selbar-group">
        {selection.length > 1 && !locked && (
          <span className="selbar-pop-wrap">
            <button className={`selbar-btn text ${aligning ? 'on' : ''}`} aria-expanded={aligning} onClick={() => setAligning((a) => !a)}>
              Align
            </button>
            {aligning && (
              <span className="selbar-pop" role="group" aria-label="Align">
                {ALIGN.map((a) => (
                  <button key={a.how} className="selbar-btn" aria-label={a.label} title={a.label} disabled={a.how.startsWith('spread') && selection.length < 3} onClick={() => onAlign(a.how)}>
                    <a.Icon size={16} aria-hidden="true" />
                  </button>
                ))}
              </span>
            )}
          </span>
        )}
        <button className={`selbar-btn ${locked ? 'on' : ''}`} aria-label={locked ? 'Unlock' : 'Lock'} aria-pressed={locked} title={locked ? 'Unlock' : 'Lock in place'} onClick={() => onLock(!locked)}>
          {locked ? <Lock size={15} aria-hidden="true" /> : <LockOpen size={15} aria-hidden="true" />}
        </button>
        {!locked && !all('connector') && (
          <>
            <button className="selbar-btn" aria-label="Bring to front" title="Bring to front" onClick={() => onLayer('front')}>
              <BringToFront size={15} aria-hidden="true" />
            </button>
            <button className="selbar-btn" aria-label="Send to back" title="Send to back" onClick={() => onLayer('back')}>
              <SendToBack size={15} aria-hidden="true" />
            </button>
          </>
        )}
        {groupable && (
          <button className="selbar-btn" aria-label="Group" title="Group (Ctrl+G)" onClick={() => onGroup(true)}>
            <Group size={15} aria-hidden="true" />
          </button>
        )}
        {grouped && (
          <button className="selbar-btn" aria-label="Ungroup" title="Ungroup (Ctrl+Shift+G)" onClick={() => onGroup(false)}>
            <Ungroup size={15} aria-hidden="true" />
          </button>
        )}
        <button className="selbar-btn" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={onDuplicate}>
          <Copy size={15} aria-hidden="true" />
        </button>
        <button className="selbar-btn" aria-label="Delete" title={locked ? 'Unlock it first' : 'Delete'} disabled={locked} onClick={onDelete}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
