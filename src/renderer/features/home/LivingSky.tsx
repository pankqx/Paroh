import { useEffect, useRef } from 'react';
import { skyWarmth, WORDS_PER_STAR, type SkyChoice } from '../../domain/livingSky';

/** What the writing page can ask of the sky. Positions are fractions of the sky's own box. */
export interface SkyApi {
  /** A few sparks rising from a point, as a word is typed. */
  sparks(x: number, y: number, width: number): void;
  /** Sparks bursting out from a point, on a click. */
  burst(x: number, y: number): void;
}

interface Props {
  choice: SkyChoice;
  /** Words written on Home this visit: the sky warms, and a star joins for every few words. */
  words: number;
  /** Days written this month, drawn as the constellation in the "Your month in stars" scene. */
  monthDays: number;
  /** Called with the sky's controls once it is drawing, and with null when it goes. */
  onApi?: (api: SkyApi | null) => void;
}

interface Star { x: number; y: number; r: number; p: number; s: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number }
interface Ray { x: number; y: number; a: number; life: number }

/**
 * The living sky behind Home, drawn on a canvas: one of four scenes in one of the palettes, chosen
 * fresh on every visit. It runs at about 30 frames a second, rests while Paroh is in the background,
 * and is one still picture with reduced motion. Nothing it draws leaves the computer.
 */
export function LivingSky({ choice, words, monthDays, onApi }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ words, monthDays, choice });
  useEffect(() => {
    live.current = { words, monthDays, choice };
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const stars: Star[] = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random() * 0.85, r: rnd(0.4, 1.5), p: rnd(0, 6.28), s: rnd(0.6, 2) }));
    // Where the stars of this month and of tonight's writing sit: a loose band across the upper sky.
    const place = (i: number) => ({ x: 0.08 + ((i * 0.137) % 0.84), y: 0.1 + 0.14 * Math.abs(Math.sin(i * 1.7)) });
    const blobs = Array.from({ length: 6 }, (_, i) => ({ k: i % 3, sx: rnd(0.00006, 0.00016), sy: rnd(0.00005, 0.00014), ph: rnd(0, 6.28), r: rnd(0.25, 0.45) }));
    const dust = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), v: rnd(0.00003, 0.00012), r: rnd(0.5, 1.6) }));
    let sparks: Spark[] = [];
    let rays: Ray[] = [];
    let warm = skyWarmth(live.current.words);
    let pointer = { x: 0.5, y: 0.35 };

    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const still = () => motion?.matches === true;
    const scale = () => Math.min(window.devicePixelRatio || 1, 1.25);
    const size = () => {
      const s = scale();
      canvas.width = Math.max(64, Math.round(canvas.clientWidth * s));
      canvas.height = Math.max(64, Math.round(canvas.clientHeight * s));
    };
    size();

    onApi?.({
        sparks: (x, y, width) => {
          if (still()) return;
          for (let i = 0; i < 3; i++) sparks.push({ x: x + Math.random() * width, y, vx: (Math.random() - 0.5) * 0.0015, vy: -0.004 - Math.random() * 0.004, life: 0 });
          if (sparks.length > 240) sparks = sparks.slice(-240);
        },
        burst: (x, y) => {
          if (still()) return;
          for (let i = 0; i < 10; i++) rays.push({ x, y, a: (i / 10) * Math.PI * 2, life: 0 });
        },
    });
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      if (r.width && r.height) pointer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    canvas.parentElement?.addEventListener('pointermove', onMove);

    const rgba = (hex: string, a: number) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    };
    const mix = (a: string, b: string, k: number) => {
      const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
      const c = [16, 8, 0].map((sh) => Math.round(((x >> sh) & 255) + (((y >> sh) & 255) - ((x >> sh) & 255)) * k));
      return `rgb(${c.join(',')})`;
    };

    const draw = (t: number) => {
      const { choice: C, words: w0, monthDays: md } = live.current;
      const P = C.palette;
      const [c0, c1, c2] = P.lights;
      const w = canvas.width, h = canvas.height, s = scale();
      warm += (skyWarmth(w0) - warm) * (still() ? 1 : 0.03);
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, P.top);
      bg.addColorStop(1, mix(P.bottom, '#b45a46', warm * 0.55));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      // The horizon warms as the person writes.
      const hz = ctx.createRadialGradient(w / 2, h * 1.1, 0, w / 2, h * 1.1, h * 0.8);
      hz.addColorStop(0, `rgba(255,190,120,${0.06 + warm * 0.3})`);
      hz.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (const st of stars) {
        ctx.globalAlpha = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.001 * st.s + st.p));
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r * s, 0, 6.29);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (C.scene === 'ribbons') {
        ctx.filter = `blur(${Math.round(18 * s)}px)`;
        for (let i = 0; i < 4; i++) {
          const col = P.lights[i % 3]!, base = h * (0.2 + i * 0.07), thick = h * (0.26 - i * 0.03);
          const g = ctx.createLinearGradient(0, base - thick, 0, base + 20);
          g.addColorStop(0, rgba(col, 0));
          g.addColorStop(0.7, rgba(col, 0.3));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          const ys: number[] = [];
          for (let x = 0; x <= w + 12; x += 12) ys.push(base + Math.sin(x * 0.0035 + t * 0.00035 * (i + 1) + i) * h * 0.07 + Math.sin(x * 0.011 - t * 0.0006) * h * 0.02);
          ctx.moveTo(0, ys[0]!);
          ys.forEach((y, k) => ctx.lineTo(k * 12, y));
          for (let k = ys.length - 1; k >= 0; k--) ctx.lineTo(k * 12, ys[k]! - thick * (0.7 + 0.3 * Math.sin(k * 0.24 + t * 0.001 + i)));
          ctx.closePath();
          ctx.fill();
        }
        ctx.filter = 'none';
      } else if (C.scene === 'beams') {
        for (let i = 0; i < 6; i++) {
          const ox = w * (0.12 + i * 0.15), oy = h * 1.02, col = P.lights[i % 3]!;
          const a = -Math.PI / 2 + Math.sin(t * 0.00025 * (1 + i * 0.17) + i * 1.3) * 0.5, spread = 0.03 + (i % 3) * 0.01, len = h * 1.4;
          const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, len);
          g.addColorStop(0, rgba(col, 0.4));
          g.addColorStop(0.6, rgba(col, 0.08));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(a - spread) * len, oy + Math.sin(a - spread) * len);
          ctx.lineTo(ox + Math.cos(a + spread) * len, oy + Math.sin(a + spread) * len);
          ctx.closePath();
          ctx.fill();
        }
        for (const d of dust) {
          const y = (((d.y - t * d.v) % 1) + 1) % 1;
          ctx.fillStyle = rgba(c2, 0.5);
          ctx.beginPath();
          ctx.arc(d.x * w + Math.sin(t * 0.0005 + d.y * 9) * 12, y * h, d.r * s, 0, 6.29);
          ctx.fill();
        }
      } else if (C.scene === 'tide') {
        for (const b of blobs) {
          const x = w * (0.5 + 0.4 * Math.sin(t * b.sx + b.ph)), y = h * (0.45 + 0.35 * Math.cos(t * b.sy + b.ph * 1.3)), r = Math.max(w, h) * b.r;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, rgba(P.lights[b.k]!, 0.3));
          g.addColorStop(1, rgba(P.lights[b.k]!, 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        // Your month in stars: one star for each day written this month, joined in order.
        const n = Math.min(31, md);
        const pts = Array.from({ length: n }, (_, i) => place(i + 40));
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = s;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x * w, (p.y + 0.2) * h) : ctx.moveTo(p.x * w, (p.y + 0.2) * h)));
        ctx.stroke();
        pts.forEach((p, i) => {
          const col = P.lights[i % 3]!, x = p.x * w, y = (p.y + 0.2) * h, r = (8 + 2 * Math.sin(t * 0.002 + i)) * s;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
          g.addColorStop(0, 'rgba(255,255,255,0.9)');
          g.addColorStop(0.2, rgba(col, 0.7));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, r * 2, 0, 6.29);
          ctx.fill();
        });
      }

      // Tonight's stars: one for every few words written on Home this visit.
      const mine = Math.min(40, Math.floor(w0 / WORDS_PER_STAR));
      if (mine > 1) {
        ctx.strokeStyle = 'rgba(255,230,180,0.25)';
        ctx.lineWidth = s;
        ctx.beginPath();
        for (let i = 0; i < mine; i++) {
          const p = place(i);
          if (i) ctx.lineTo(p.x * w, p.y * h);
          else ctx.moveTo(p.x * w, p.y * h);
        }
        ctx.stroke();
      }
      for (let i = 0; i < mine; i++) {
        const p = place(i), x = p.x * w, y = p.y * h, r = (5 + 2 * Math.sin(t * 0.002 + i)) * s;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.25, 'rgba(255,214,150,0.7)');
        g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 3, 0, 6.29);
        ctx.fill();
      }

      sparks = sparks.filter((p) => p.life < 1);
      for (const p of sparks) {
        p.life += 0.012;
        p.x += p.vx;
        p.y += p.vy;
        p.vy *= 0.985;
        ctx.fillStyle = `rgba(255,220,160,${1 - p.life})`;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 1.6 * s, 0, 6.29);
        ctx.fill();
      }
      rays = rays.filter((r) => r.life < 1);
      for (const r of rays) {
        r.life += 0.035;
        const d = (6 + r.life * 40) * s;
        ctx.strokeStyle = rgba(c1, 1 - r.life);
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(r.x * w + Math.cos(r.a) * d, r.y * h + Math.sin(r.a) * d);
        ctx.lineTo(r.x * w + Math.cos(r.a) * (d + 9 * s), r.y * h + Math.sin(r.a) * (d + 9 * s));
        ctx.stroke();
      }
      const m = ctx.createRadialGradient(pointer.x * w, pointer.y * h, 0, pointer.x * w, pointer.y * h, Math.max(w, h) * 0.2);
      m.addColorStop(0, rgba(c0, 0.14));
      m.addColorStop(1, rgba(c0, 0));
      ctx.fillStyle = m;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    };

    let raf = 0;
    let last = -1000;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 33) return; // about 30 frames a second is plenty for a sky
      last = t;
      draw(t);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (still() || document.hidden) draw(12000);
      else raf = requestAnimationFrame(frame);
    };
    const onVisible = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { size(); if (still()) draw(12000); }) : null;
    ro?.observe(canvas);
    document.addEventListener('visibilitychange', onVisible);
    motion?.addEventListener?.('change', start);
    start();
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      motion?.removeEventListener?.('change', start);
      canvas.parentElement?.removeEventListener('pointermove', onMove);
      onApi?.(null);
    };
  }, [onApi]);

  return <canvas ref={ref} className="home3-sky-canvas" aria-hidden="true" />;
}
