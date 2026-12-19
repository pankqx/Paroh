import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { layoutStickies, type DoodleShape, type StickyNote } from './stickyLayout';

interface Props {
  /** How many notes, how many across, and which scatter (each field on Home has its own). */
  count: number;
  columns: number;
  seed: number;
  /** Extra class for where the field sits (the sky, or the page below it). */
  className?: string;
  /** The first visit to Home this session: the notes settle into place once. */
  arriving?: boolean;
}

/**
 * Paroh's brand on Home: small sticky notes in the tools' colours, floating behind everything. Only CSS
 * transforms and opacity move, so the laptop's graphics chip does the work; the notes rest while Paroh is in
 * the background, and with reduced motion they are one still arrangement. Purely decorative: hidden from
 * screen readers and never in the way of a click.
 */
export function StickyField({ count, columns, seed, className, arriving = false }: Props) {
  const notes = useMemo(() => layoutStickies(count, columns, seed), [count, columns, seed]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const field = ref.current;
    if (!field) return;
    // Rest while Paroh is hidden or another window has focus, like the sky behind Home.
    const rest = () => field.classList.toggle('is-resting', document.hidden || !document.hasFocus());
    rest();
    document.addEventListener('visibilitychange', rest);
    window.addEventListener('focus', rest);
    window.addEventListener('blur', rest);

    // A gentle parallax: close notes lean towards the pointer a little more than far ones. Two CSS
    // variables on this field only, at most once a frame, so nothing else on Home re-renders.
    const still = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let mx = 0;
    let my = 0;
    const onMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth - 0.5) * 2;
      my = (e.clientY / window.innerHeight - 0.5) * 2;
      if (raf || typeof requestAnimationFrame !== 'function') return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        field.style.setProperty('--mx', mx.toFixed(3));
        field.style.setProperty('--my', my.toFixed(3));
      });
    };
    if (!still) window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', rest);
      window.removeEventListener('focus', rest);
      window.removeEventListener('blur', rest);
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={ref} className={`sticky-field ${arriving ? 'is-arriving' : ''} ${className ?? ''}`} aria-hidden="true">
      {notes.map((n, i) => (
        <Sticky key={i} note={n} order={i} />
      ))}
    </div>
  );
}

function Sticky({ note: n, order }: { note: StickyNote; order: number }) {
  const style = {
    left: `${n.x}%`,
    top: `${n.y}%`,
    width: n.size,
    height: n.size,
    '--paper': `var(--tint-${n.tint})`,
    '--r': `${n.rotate}deg`,
    '--dx': `${n.dx}px`,
    '--dy': `${n.dy}px`,
    '--dr': `${n.dr}deg`,
    '--drift': `${n.duration}s`,
    '--drift-delay': `${n.delay}s`,
    '--sheen': `${n.sheenDuration}s`,
    '--sheen-delay': `${n.sheenDelay}s`,
    // The settle-in on arrival runs in a wave, all done within about a second.
    '--settle-delay': `${Math.min(order * 0.018, 0.42)}s`,
  } as CSSProperties;
  return (
    <div className={`sticky depth-${n.depth}`} style={style}>
      <div className="sticky-float">
        <div className={`sticky-paper ${n.sheen ? 'has-sheen' : ''}`}>
          <Mark note={n} />
        </div>
        {n.tape && <span className="sticky-tape" />}
      </div>
    </div>
  );
}

function Mark({ note }: { note: StickyNote }) {
  const m = note.mark;
  if (m.kind === 'word') return <span className="sticky-word">{m.text}</span>;
  if (m.kind === 'lines')
    return (
      <span className="sticky-lines">
        {Array.from({ length: m.count }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    );
  if (m.kind === 'doodle') return <Doodle shape={m.shape} />;
  return null;
}

/** Little pen drawings, all on a 24 by 24 grid and drawn with the note's ink. */
const DOODLE_PATHS: Record<DoodleShape, string> = {
  heart: 'M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20Z',
  star: 'M12 4.5l2.2 4.7 5.1.6-3.8 3.5 1 5.1-4.5-2.6-4.5 2.6 1-5.1-3.8-3.5 5.1-.6Z',
  check: 'M5 12.5l4.2 4.2L19 7',
  squiggle: 'M3.5 13c2-4 3.5-4 5 0s3 4 5 0 3.5-4 5 0',
  sun: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8',
  arrow: 'M4 15c4-6 10-7 15-4M15 8l4 3-3.6 3.6',
};

function Doodle({ shape }: { shape: DoodleShape }) {
  return (
    <svg className="sticky-doodle" viewBox="0 0 24 24" aria-hidden="true">
      <path d={DOODLE_PATHS[shape]} />
    </svg>
  );
}
