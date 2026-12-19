import { useEffect, useRef } from 'react';

/**
 * The living sky behind Home: a few soft fields of the theme's own colours drifting slowly past each
 * other, like light through water. Drawn small and blurred, so it is light on the laptop: about 30
 * frames a second, and it rests while Paroh is in the background. With reduced motion it is one still
 * picture.
 */
export function HomeAurora() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return;
    const css = getComputedStyle(document.documentElement);
    const ink = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const colors = [ink('--accent', '#2f4b6e'), ink('--tint-journal', '#a64462'), ink('--tint-pages', '#1d7a6a'), ink('--tint-today', '#8f5a26')];
    const fields = colors.map((color, i) => ({ color, sx: 0.00011 + i * 0.000037, sy: 0.00009 + i * 0.000029, phase: i * 1.7, r: 0.42 + (i % 2) * 0.12 }));
    // Drawn at a fraction of the screen's size; CSS stretches and blurs it.
    const SCALE = 0.12;
    const size = () => {
      canvas.width = Math.max(32, Math.round(canvas.clientWidth * SCALE));
      canvas.height = Math.max(24, Math.round(canvas.clientHeight * SCALE));
    };
    size();
    const draw = (t: number) => {
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      for (const f of fields) {
        const x = w * (0.5 + 0.38 * Math.sin(t * f.sx + f.phase));
        const y = h * (0.5 + 0.34 * Math.cos(t * f.sy + f.phase * 1.3));
        const r = Math.max(w, h) * (f.r + 0.06 * Math.sin(t * 0.0002 + f.phase));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, withAlpha(f.color, 0.55));
        g.addColorStop(0.55, withAlpha(f.color, 0.18));
        g.addColorStop(1, withAlpha(f.color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    };
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || typeof requestAnimationFrame !== 'function') {
      draw(12000);
      return;
    }
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // About 30 frames a second, and none while Paroh is hidden or another window has focus.
      if (t - last < 33 || document.hidden || !document.hasFocus()) return;
      last = t;
      draw(t);
    };
    raf = requestAnimationFrame(loop);
    const onResize = () => size();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return <canvas ref={ref} className="home-aurora" aria-hidden="true" />;
}

/** A CSS colour (hex or rgb) with the given alpha, for canvas gradients. */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  const rgb = color.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[\s,/]+/).filter(Boolean);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(128, 128, 128, ${alpha})`;
}
