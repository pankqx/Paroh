import { motion } from 'motion/react';
import { useEffect, type CSSProperties } from 'react';
import type { SplashStyle } from './devicePrefs';

const SIZE = 15;

/** How long each opening plays before Paroh shows, in milliseconds. Any key or click ends it sooner. */
export const SPLASH_MS: Record<SplashStyle, number> = { full: 2600, short: 700, off: 0 };

/**
 * The 15 × 15 dot matrix the opening draws. The dots of the P-Dot fly in from scattered places and
 * lock into the mark, a few glitch on the way; the rest stay as a faint grid. Worked out once, not per
 * render, from a fixed seed so it looks the same every time.
 */
export const SPLASH_DOTS: { on: boolean; glitch: boolean; delay: number; dx: number; dy: number }[] = (() => {
  const dots = [];
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const x = c + 0.5;
      const y = r + 0.5;
      const bowl = Math.hypot(x - 8.5, y - 6) <= 4.5;
      const stem = c >= 4 && c <= 6 && y >= 6 && r <= 13;
      const on = bowl || stem;
      const fromCentre = Math.hypot(x - 7.5, y - 7.5);
      const angle = Math.atan2(y - 7.5, x - 7.5) + rand() * 0.8;
      const far = 160 + Math.abs(rand()) * 260;
      dots.push({
        on,
        glitch: on && (r * 13 + c * 7) % 5 === 0,
        delay: on ? 0.05 + fromCentre * 0.035 + Math.abs(rand()) * 0.12 : fromCentre * 0.012,
        dx: on ? Math.cos(angle) * far : 0,
        dy: on ? Math.sin(angle) * far : 0,
      });
    }
  }
  return dots;
})();

const WORD = 'Paroh';

/**
 * The opening: the dots of the P-Dot fly in and lock into place, a ring of light breaks out from the mark,
 * a shine crosses it, the name writes itself letter by letter, then the room opens behind it.
 * `onSkip` ends it early on any key or click. Only transforms and opacity move, so it stays smooth even
 * where the graphics card is not used.
 */
export function Splash({ style, onSkip }: { style: Exclude<SplashStyle, 'off'>; onSkip: () => void }) {
  useEffect(() => {
    const skip = (e: Event) => {
      // The key that skips does nothing else.
      if (e.type === 'keydown') {
        e.preventDefault();
        e.stopPropagation();
      }
      onSkip();
    };
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);
    return () => {
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
    };
  }, [onSkip]);
  return (
    <motion.div className={`splash splash-${style}`} role="status" aria-label="Opening Paroh" initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.03 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
      <div className="splash-aurora" aria-hidden="true">
        <span />
        <span />
      </div>
      <div className="splash-mark" aria-hidden="true">
        <span className="splash-ring" />
        <span className="splash-ring two" />
        <div className="splash-matrix">
          {SPLASH_DOTS.map((d, i) => (
            <span key={i} className={`splash-dot ${d.on ? 'on' : ''} ${d.glitch ? 'glitch' : ''}`} style={{ animationDelay: `${d.delay.toFixed(2)}s`, '--dx': `${d.dx.toFixed(0)}px`, '--dy': `${d.dy.toFixed(0)}px` } as CSSProperties} />
          ))}
        </div>
        <span className="splash-shine" />
      </div>
      <h1 className="splash-word" aria-label={WORD}>
        {WORD.split('').map((ch, i) => (
          <span key={i} aria-hidden="true" style={{ animationDelay: `${(0.95 + i * 0.07).toFixed(2)}s` }}>
            {ch}
          </span>
        ))}
      </h1>
      <p className="splash-tagline">Personal operating system</p>
      <p className="splash-credit">Built by K S Pankaj</p>
      <p className="splash-skip">Press any key to skip</p>
    </motion.div>
  );
}
