import { motion } from 'motion/react';
import type { CSSProperties } from 'react';

const SIZE = 15;

/**
 * The 15 × 15 dot matrix the splash draws. Dots inside the P-Dot light up and a few of them glitch
 * (flicker and jitter) before they settle; the rest stay as a faint grid. Worked out once, not per render.
 */
export const SPLASH_DOTS: { on: boolean; glitch: boolean; delay: number }[] = (() => {
  const dots = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const x = c + 0.5;
      const y = r + 0.5;
      const bowl = Math.hypot(x - 8.5, y - 6) <= 4.5;
      const stem = c >= 4 && c <= 6 && y >= 6 && r <= 13;
      const on = bowl || stem;
      const fromCentre = Math.hypot(x - 7.5, y - 7.5);
      dots.push({ on, glitch: on && (r * 13 + c * 7) % 4 === 0, delay: on ? 0.15 + fromCentre * 0.045 : fromCentre * 0.02 });
    }
  }
  return dots;
})();

/** The opening moment: a grid of dots glitches into the P-Dot, the name arrives, then the room opens. */
export function Splash() {
  return (
    <motion.div className="splash" role="status" aria-label="Opening Paroh" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <div className="splash-matrix" aria-hidden="true">
        {SPLASH_DOTS.map((d, i) => (
          <span key={i} className={`splash-dot ${d.on ? 'on' : ''} ${d.glitch ? 'glitch' : ''}`} style={{ animationDelay: `${d.delay.toFixed(2)}s` } as CSSProperties} />
        ))}
      </div>
      <h1 className="splash-word">Paroh</h1>
      <p className="splash-tagline">Personal operating system</p>
      <p className="splash-credit">Built by K S Pankaj</p>
    </motion.div>
  );
}
