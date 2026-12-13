import { useRef, type PointerEvent } from 'react';
import type { BoardItem } from '../../../shared/types/Board';
import { itemBounds, toWorld, unionBounds, type Camera, type Point } from './boardModel';

const W = 180;
const H = 116;

/**
 * The whole board in a corner, with the part on screen outlined. Press or drag on it to look somewhere
 * else. It is a pointer shortcut only (zoom and fit buttons do the same from the keyboard), so it is
 * hidden from screen readers.
 */
export function BoardMinimap({ items, cam, size, onLook }: { items: BoardItem[]; cam: Camera; size: { w: number; h: number }; onLook: (centre: Point) => void }) {
  const dragging = useRef(false);
  const tl = toWorld(cam, { x: 0, y: 0 });
  const br = toWorld(cam, { x: size.w, y: size.h });
  const view = { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };
  const content = unionBounds(items.filter((i) => i.type !== 'connector' && i.type !== 'comment'));
  const all = content ? unionBounds([{ id: 'v', type: 'frame', title: '', color: '', ...view }, { id: 'c', type: 'frame', title: '', color: '', ...content }])! : view;
  const pad = Math.max(all.w, all.h) * 0.05;
  const k = Math.min(W / (all.w + pad * 2), H / (all.h + pad * 2));
  const ox = (W - (all.w + pad * 2) * k) / 2 - (all.x - pad) * k;
  const oy = (H - (all.h + pad * 2) * k) / 2 - (all.y - pad) * k;
  const look = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onLook({ x: (e.clientX - r.left - ox) / k, y: (e.clientY - r.top - oy) / k });
  };
  return (
    <div className="board-minimap" aria-hidden="true" onPointerDown={(e) => e.stopPropagation()}>
      <svg
        width={W}
        height={H}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          look(e);
        }}
        onPointerMove={(e) => dragging.current && look(e)}
        onPointerUp={() => (dragging.current = false)}
      >
        {items.map((i) => {
          if (i.type === 'connector' || i.type === 'comment') return null;
          const b = itemBounds(i);
          return <rect key={i.id} x={ox + b.x * k} y={oy + b.y * k} width={Math.max(1.5, b.w * k)} height={Math.max(1.5, b.h * k)} className={i.type === 'frame' ? 'mm-frame' : 'mm-item'} />;
        })}
        <rect x={ox + view.x * k} y={oy + view.y * k} width={view.w * k} height={view.h * k} className="mm-view" />
      </svg>
    </div>
  );
}
