import { RotateCw, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  /** A displayable URL for the picture (an object URL from the vault). */
  url: string;
  /** The picture's vault path, for the new file's name and type. */
  path: string;
  /** Gets the cropped picture as a new file. The original stays in the vault untouched. */
  onDone: (file: File) => void;
  onClose: () => void;
}

/** The crop, as fractions of the picture (0 to 1), so it holds however big the picture is drawn. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Grip = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const RATIOS: { label: string; value: number | null }[] = [
  { label: 'Free', value: null },
  { label: 'Square', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '16:9', value: 16 / 9 },
];
const MIN = 0.04;
const GRIPS: Grip[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The biggest box of `ratio` (width over height, in pixels) that fits the picture, centred. */
function fitRatio(ratio: number, natural: { w: number; h: number }): Box {
  const r = ratio * (natural.h / natural.w); // the same ratio, in fractions of the picture
  return r >= 1 ? { x: 0, y: (1 - 1 / r) / 2, w: 1, h: 1 / r } : { x: (1 - r) / 2, y: 0, w: r, h: 1 };
}

/**
 * Crops and turns a picture. Drag the box or its handles; arrow keys move it, Shift+arrows resize it.
 * "Use cropped picture" saves a new file and points the page at it, so nothing is lost.
 */
export function CropDialog({ url, path, onDone, onClose }: Props) {
  const [src, setSrc] = useState(url);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 });
  const [ratio, setRatio] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const boxEl = useRef<HTMLDivElement>(null);
  const drag = useRef<{ grip: Grip; start: Box; x: number; y: number; rw: number; rh: number } | null>(null);
  // Turned copies are our own object URLs; let them go when replaced or closed.
  useEffect(() => () => void (src !== url && URL.revokeObjectURL(src)), [src, url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  function loaded() {
    const i = img.current;
    if (!i) return;
    setNatural({ w: i.naturalWidth, h: i.naturalHeight });
    setBox(ratio && i.naturalWidth ? fitRatio(ratio, { w: i.naturalWidth, h: i.naturalHeight }) : { x: 0, y: 0, w: 1, h: 1 });
    boxEl.current?.focus();
  }

  function pickRatio(value: number | null) {
    setRatio(value);
    if (value && natural) setBox(fitRatio(value, natural));
  }

  /** Keeps a box inside the picture, big enough to grab, and at the chosen ratio when there is one. */
  function settle(b: Box, grip: Grip): Box {
    let { x, y, w, h } = b;
    w = clamp(w, MIN, 1);
    h = clamp(h, MIN, 1);
    if (ratio && natural) {
      const r = ratio * (natural.h / natural.w);
      // Side handles drive the other side; corners follow the wider change.
      if (grip === 'n' || grip === 's') w = h * r;
      else h = w / r;
      if (w > 1) [w, h] = [1, 1 / r];
      if (h > 1) [w, h] = [r, 1];
      if (grip.includes('w')) x = b.x + b.w - w;
      if (grip.includes('n')) y = b.y + b.h - h;
    }
    return { x: clamp(x, 0, 1 - w), y: clamp(y, 0, 1 - h), w, h };
  }

  function onGripDown(e: ReactPointerEvent, grip: Grip) {
    const r = img.current?.getBoundingClientRect();
    if (!r) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { grip, start: box, x: e.clientX, y: e.clientY, rw: r.width, rh: r.height };
  }
  function onGripMove(e: ReactPointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / d.rw;
    const dy = (e.clientY - d.y) / d.rh;
    const s = d.start;
    if (d.grip === 'move') {
      setBox({ ...s, x: clamp(s.x + dx, 0, 1 - s.w), y: clamp(s.y + dy, 0, 1 - s.h) });
      return;
    }
    let { x, y, w, h } = s;
    if (d.grip.includes('e')) w = clamp(s.w + dx, MIN, 1 - s.x);
    if (d.grip.includes('s')) h = clamp(s.h + dy, MIN, 1 - s.y);
    if (d.grip.includes('w')) {
      x = clamp(s.x + dx, 0, s.x + s.w - MIN);
      w = s.x + s.w - x;
    }
    if (d.grip.includes('n')) {
      y = clamp(s.y + dy, 0, s.y + s.h - MIN);
      h = s.y + s.h - y;
    }
    setBox(settle({ x, y, w, h }, d.grip));
  }
  const onGripUp = () => (drag.current = null);

  function onBoxKey(e: ReactKeyboardEvent) {
    const step = 0.01;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (e.shiftKey) setBox((b) => settle({ ...b, w: b.w + dx, h: b.h + dy }, 'se'));
    else setBox((b) => ({ ...b, x: clamp(b.x + dx, 0, 1 - b.w), y: clamp(b.y + dy, 0, 1 - b.h) }));
  }

  /** Turns the picture a quarter to the right, as a new working copy. */
  function rotate() {
    const i = img.current;
    if (!i || !natural) return;
    const c = document.createElement('canvas');
    c.width = natural.h;
    c.height = natural.w;
    const g = c.getContext('2d')!;
    g.translate(c.width, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(i, 0, 0);
    c.toBlob((blob) => blob && setSrc(URL.createObjectURL(blob)), 'image/png');
  }

  function apply() {
    const i = img.current;
    if (!i || !natural || busy) return;
    setBusy(true);
    const sx = Math.round(box.x * natural.w);
    const sy = Math.round(box.y * natural.h);
    const sw = Math.max(1, Math.round(box.w * natural.w));
    const sh = Math.max(1, Math.round(box.h * natural.h));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    c.getContext('2d')!.drawImage(i, sx, sy, sw, sh, 0, 0, sw, sh);
    // Pictures that may hold transparency stay PNG; photos become JPEG, which keeps them small.
    const png = /\.(png|gif|webp|svg)$/i.test(path);
    const base = (path.split('/').pop() ?? 'picture').replace(/\.[^.]+$/, '').replace(/-crop(-\d+)?$/, '');
    c.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob) return;
        onDone(new File([blob], `${base}-crop-${Date.now().toString(36)}.${png ? 'png' : 'jpg'}`, { type: blob.type }));
      },
      png ? 'image/png' : 'image/jpeg',
      0.92,
    );
  }

  const pct = (n: number) => `${n * 100}%`;
  const px = natural ? `${Math.round(box.w * natural.w)} × ${Math.round(box.h * natural.h)}` : '';

  return createPortal(
    <div className="cam-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cam crop" role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <div className="cam-head">
          <h2 id="crop-title">Crop picture</h2>
          <button className="icon-btn small" aria-label="Close without cropping" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="crop-stage">
          <div className="crop-wrap">
            <img ref={img} className="crop-img" src={src} alt="The picture to crop" onLoad={loaded} draggable={false} />
            {natural && (
              <div
                ref={boxEl}
                className="crop-box"
                style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }}
                tabIndex={0}
                role="slider"
                aria-label="Crop area. Arrow keys move it, Shift and arrow keys resize it."
                aria-valuetext={px}
                onKeyDown={onBoxKey}
                onPointerDown={(e) => onGripDown(e, 'move')}
                onPointerMove={onGripMove}
                onPointerUp={onGripUp}
              >
                <span className="crop-thirds" aria-hidden="true" />
                {GRIPS.map((g) => (
                  <span key={g} className={`crop-grip crop-${g}`} aria-hidden="true" onPointerDown={(e) => onGripDown(e, g)} onPointerMove={onGripMove} onPointerUp={onGripUp} />
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="cam-actions">
          <div className="segmented" role="radiogroup" aria-label="Shape of the crop">
            {RATIOS.map((r) => (
              <button key={r.label} className={`seg-btn ${ratio === r.value ? 'on' : ''}`} role="radio" aria-checked={ratio === r.value} onClick={() => pickRatio(r.value)}>
                {r.label}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={rotate} disabled={!natural}>
            <RotateCw size={15} aria-hidden="true" /> Turn
          </button>
          <span className="crop-size" aria-hidden="true">
            {px}
          </span>
          <button className="btn btn-primary" onClick={apply} disabled={!natural || busy}>
            {busy ? 'Saving…' : 'Use cropped picture'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
