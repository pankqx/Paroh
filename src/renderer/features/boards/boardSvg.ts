import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BoardItem, BoardTone } from '../../../shared/types/Board';
import { STICKER_PATHS, pathFrom } from './BoardItemView';
import { arrowHead, connectorEnds, connectorPath, fillOf, paletteFor, settleConnectors, shapePath, shapeTextBox, strokeOf, textOn, unionBounds, type Palette, type Rect } from './boardModel';
import { ChartMarks } from './BoardWidgets';

/**
 * Draws a board as one plain SVG: native shapes and text (no HTML inside), pictures and fonts embedded,
 * so the file opens anywhere and a PNG can be made from it without the browser refusing to read it back.
 * Comments are notes to yourself and are left out.
 */

export interface SvgOptions {
  items: BoardItem[];
  tone: BoardTone;
  /** Only this part of the board; the whole board when left out. */
  area?: Rect;
  /** Counts for charts that read notes. */
  live?: { values: number[]; labels: string[] } | null;
  /** Reads a vault picture; left out in tests. */
  readPicture?: (src: string) => Promise<string | null>;
  fontCss?: string;
}

const FONT = { sans: "'Board Sans', Geist, sans-serif", serif: "'Board Serif', 'Instrument Serif', serif", mono: "'Board Mono', 'Geist Mono', monospace" };

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Replaces `var(--x)` with the value the app is showing now, so an exported Theme board keeps its colours. */
function resolver(): (c: string) => string {
  const style = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  return (c) => c.replace(/var\((--[\w-]+)\)/g, (_, v: string) => style?.getPropertyValue(v).trim() || '#808080');
}

let measurer: CanvasRenderingContext2D | null | undefined;
/** Splits text into lines that fit `width`, measured with the real font where the browser can. */
export function wrapText(text: string, size: number, family: string, weight: number, width: number): string[] {
  if (measurer === undefined) {
    try {
      measurer = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    } catch {
      measurer = null;
    }
  }
  const ctx = measurer;
  if (ctx) ctx.font = `${weight} ${size}px ${family}`;
  const measure = (s: string) => (ctx ? ctx.measureText(s).width : s.length * size * 0.55);
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      const next = line + word;
      if (measure(next) <= width || !line.trim()) {
        line = next;
        // A word longer than the whole line is broken by letters.
        while (measure(line) > width && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && measure(line.slice(0, cut)) > width) cut--;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      } else {
        lines.push(line.trimEnd());
        line = word.trimStart();
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function textBlock(lines: string[], x: number, y: number, size: number, opts: { family: string; weight: number; color: string; anchor?: 'start' | 'middle'; lineHeight?: number; maxLines?: number; spacing?: string }) {
  const lh = size * (opts.lineHeight ?? 1.35);
  const shown = opts.maxLines ? lines.slice(0, opts.maxLines) : lines;
  return `<text x="${x}" y="${y}" font-family="${esc(opts.family)}" font-size="${size}" font-weight="${opts.weight}" fill="${opts.color}"${opts.anchor === 'middle' ? ' text-anchor="middle"' : ''}${opts.spacing ? ` letter-spacing="${opts.spacing}"` : ''}>${shown
    .map((l, i) => `<tspan x="${x}" dy="${i === 0 ? size : lh}">${esc(l) || ' '}</tspan>`)
    .join('')}</text>`;
}

export async function boardToSvg({ items, tone, area, live, readPicture, fontCss = '' }: SvgOptions): Promise<{ svg: string; w: number; h: number }> {
  const css = resolver();
  const base = paletteFor(tone);
  const pal: Palette = { ...base, paper: css(base.paper), ink: css(base.ink) };
  const c = (color: string) => css(color);
  const settled = settleConnectors(items).filter((i) => i.type !== 'comment');
  const byId = new Map(settled.filter((i) => i.type !== 'connector').map((i) => [i.id, i]));
  const content = unionBounds(settled);
  const pad = area ? 0 : 48;
  const view = area ?? (content ? { x: content.x - pad, y: content.y - pad - 30, w: content.w + pad * 2, h: content.h + pad * 2 + 30 } : { x: 0, y: 0, w: 800, h: 500 });
  const w = Math.max(1, Math.round(view.w));
  const h = Math.max(1, Math.round(view.h));
  const parts: string[] = [];

  for (const i of settled) {
    const rot = i.rotate ? ` transform="rotate(${i.rotate} ${i.x + i.w / 2} ${i.y + i.h / 2})"` : '';
    switch (i.type) {
      case 'frame': {
        const fill = pal.mono ? 'none' : c(i.color);
        parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="20" fill="${fill}" fill-opacity="${pal.mono ? 0 : 0.4}" stroke="${pal.mono ? pal.ink : c(i.color)}" stroke-width="1.5"/>`);
        parts.push(textBlock([i.title || 'Frame'], i.x + 4, i.y - 26, 14, { family: FONT.sans, weight: 600, color: pal.ink }));
        break;
      }
      case 'sticky': {
        const ink = c(textOn(i.color, pal));
        parts.push(`<g${rot}><rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="4" fill="${c(fillOf(i.color, pal))}"${pal.mono ? ` stroke="${pal.ink}" stroke-width="1.5"` : ''}/>`);
        const weight = i.bold ? 700 : 500;
        const lines = wrapText(i.text, 17, FONT.sans, weight, i.w - 36);
        parts.push(textBlock(lines, i.x + 18, i.y + 16, 17, { family: FONT.sans, weight, color: ink, lineHeight: 1.45, maxLines: Math.floor((i.h - 30) / (17 * 1.45)) }));
        if (i.votes) parts.push(textBlock([`● ${i.votes}`], i.x + i.w - 14, i.y + i.h - 26, 12, { family: FONT.mono, weight: 500, color: ink, anchor: 'middle' }));
        parts.push('</g>');
        break;
      }
      case 'text': {
        const family = i.serif ? FONT.serif : i.mono ? FONT.mono : FONT.sans;
        const weight = i.bold ? 700 : i.serif ? 400 : 500;
        parts.push(textBlock(wrapText(i.text, i.size, family, weight, i.w), i.x, i.y, i.size, { family, weight, color: c(strokeOf(i.color, pal)), lineHeight: 1.3, spacing: i.mono ? '0.04em' : undefined }));
        break;
      }
      case 'shape': {
        const t = shapeTextBox(i.shape, i.w, i.h);
        parts.push(`<path transform="translate(${i.x} ${i.y})" d="${shapePath(i.shape, i.w, i.h)}" fill="${c(fillOf(i.fill, pal))}" stroke="${c(strokeOf(i.stroke, pal))}" stroke-width="1.8" stroke-linejoin="round"${i.dash ? ' stroke-dasharray="7 5"' : ''}/>`);
        if (i.text) {
          const weight = i.bold ? 700 : 600;
          const lines = wrapText(i.text, 15, FONT.sans, weight, t.w);
          const lh = 15 * 1.3;
          const top = i.y + t.y + Math.max(0, (t.h - lines.length * lh) / 2) - 2;
          parts.push(textBlock(lines, i.x + t.x + t.w / 2, top, 15, { family: FONT.sans, weight, color: c(textOn(i.fill, pal)), anchor: 'middle', lineHeight: 1.3 }));
        }
        break;
      }
      case 'draw':
        parts.push(`<path transform="translate(${i.x} ${i.y})" d="${pathFrom(i.points)}" fill="none" stroke="${c(strokeOf(i.color, pal))}" stroke-width="${i.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
        break;
      case 'arrow': {
        const color = c(strokeOf(i.color, pal));
        const tip = { x: i.x + i.dx, y: i.y + i.dy };
        parts.push(`<line x1="${i.x}" y1="${i.y}" x2="${tip.x}" y2="${tip.y}" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/><polygon points="${arrowHead(tip, Math.atan2(i.dy, i.dx), 14)}" fill="${color}"/>`);
        break;
      }
      case 'connector': {
        const { a, b } = connectorEnds(i, byId);
        const p = connectorPath(i.style, a, b);
        const color = c(strokeOf(i.color, pal));
        parts.push(`<path d="${p.d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"${i.dash ? ' stroke-dasharray="7 5"' : ''}/>`);
        if (i.head !== 'none') parts.push(`<polygon points="${arrowHead(b, p.endAngle)}" fill="${color}"/>`);
        if (i.head === 'both') parts.push(`<polygon points="${arrowHead(a, p.startAngle)}" fill="${color}"/>`);
        if (i.label) {
          const lw = i.label.length * 7.5 + 14;
          parts.push(`<rect x="${p.mid.x - lw / 2}" y="${p.mid.y - 11}" width="${lw}" height="22" rx="6" fill="${pal.paper}"/>`);
          parts.push(textBlock([i.label], p.mid.x, p.mid.y - 9, 13, { family: FONT.sans, weight: 600, color, anchor: 'middle' }));
        }
        break;
      }
      case 'image': {
        const href = readPicture ? await readPicture(i.src) : null;
        if (href) parts.push(`<image href="${href}" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" preserveAspectRatio="xMidYMid slice"${tone === 'bw' ? ' filter="url(#grey)"' : ''}/>`);
        else parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="none" stroke="${pal.ink}" stroke-dasharray="4 4"/>`);
        break;
      }
      case 'checklist': {
        const ink = c(textOn(i.color, pal));
        const rows = i.entries.length;
        const height = Math.max(i.h, 58 + rows * 28);
        parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${height}" rx="14" fill="${c(fillOf(i.color, pal))}"${pal.mono ? ` stroke="${pal.ink}" stroke-width="1.5"` : ''}/>`);
        parts.push(textBlock([i.title], i.x + 16, i.y + 12, 16, { family: FONT.sans, weight: 700, color: ink }));
        i.entries.forEach((e, k) => {
          const y = i.y + 46 + k * 28;
          parts.push(`<rect x="${i.x + 16}" y="${y + 3}" width="15" height="15" rx="4" fill="none" stroke="${ink}" stroke-width="1.5"/>`);
          if (e.done) parts.push(`<path d="M${i.x + 19} ${y + 11} l3.5 3.5 6-7" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`);
          parts.push(textBlock([e.text], i.x + 40, y, 15, { family: FONT.sans, weight: 500, color: ink }));
        });
        break;
      }
      case 'sticker': {
        const s = STICKER_PATHS[i.icon];
        const color = c(strokeOf(i.color, pal));
        parts.push(`<path transform="translate(${i.x} ${i.y}) scale(${i.w / 24} ${i.h / 24})" d="${s.d}" fill="${s.filled ? color : 'none'}" stroke="${color}" stroke-width="${s.filled ? 1.2 : 2.2}" stroke-linecap="round" stroke-linejoin="round"/>`);
        break;
      }
      case 'chart': {
        const fromNotes = i.source === 'notes' && live;
        const W = Math.max(60, i.w - 28);
        const H = Math.max(40, i.h - (i.kind === 'progress' ? 48 : 70));
        const marks = renderToStaticMarkup(createElement(ChartMarks, { kind: i.kind, values: fromNotes ? live.values : i.values, labels: fromNotes ? live.labels : i.labels, W, H, strong: c(strokeOf(i.color, pal)), ink: pal.ink }));
        parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="12" fill="${pal.paper}" stroke="${pal.ink}" stroke-opacity="${pal.mono ? 1 : 0.25}" stroke-width="1.5"/>`);
        parts.push(textBlock([i.title || 'Chart'], i.x + 14, i.y + 10, 20, { family: FONT.serif, weight: 400, color: pal.ink }));
        parts.push(`<g transform="translate(${i.x + 14} ${i.y + (i.kind === 'progress' ? 40 : 48)})" font-family="${esc(FONT.sans)}">${marks}</g>`);
        break;
      }
      case 'table': {
        const cols = Math.max(1, ...i.cells.map((r) => r.length));
        const cw = i.w / cols;
        const rh = 34;
        parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.cells.length * rh}" rx="10" fill="${pal.paper}" stroke="${pal.ink}" stroke-opacity="${pal.mono ? 1 : 0.3}"/>`);
        i.cells.forEach((row, r) => {
          if (r > 0) parts.push(`<line x1="${i.x}" x2="${i.x + i.w}" y1="${i.y + r * rh}" y2="${i.y + r * rh}" stroke="${pal.ink}" stroke-opacity="${pal.mono ? 0.6 : 0.2}"/>`);
          for (let k = 0; k < cols; k++) {
            if (r === 0 && k > 0) parts.push(`<line x1="${i.x + k * cw}" x2="${i.x + k * cw}" y1="${i.y}" y2="${i.y + i.cells.length * rh}" stroke="${pal.ink}" stroke-opacity="${pal.mono ? 0.6 : 0.2}"/>`);
            const cell = row[k] ?? '';
            if (cell) parts.push(textBlock([wrapText(cell, 13.5, FONT.sans, r === 0 ? 700 : 500, cw - 16)[0]], i.x + k * cw + 8, i.y + r * rh + 8, 13.5, { family: FONT.sans, weight: r === 0 ? 700 : 500, color: pal.ink }));
          }
        });
        break;
      }
      case 'timer': {
        const m = Math.floor(i.seconds / 60);
        const s = i.seconds % 60;
        parts.push(`<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="12" fill="${pal.paper}" stroke="${pal.ink}" stroke-width="1.5"/>`);
        parts.push(textBlock([`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`], i.x + 18, i.y + i.h / 2 - 15, 28, { family: FONT.serif, weight: 400, color: pal.ink }));
        break;
      }
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${Math.round(view.x)} ${Math.round(view.y)} ${w} ${h}">`,
    fontCss ? `<style>${fontCss}</style>` : '',
    tone === 'bw' ? '<defs><filter id="grey"><feColorMatrix type="saturate" values="0"/></filter></defs>' : '',
    `<rect x="${Math.round(view.x)}" y="${Math.round(view.y)}" width="${w}" height="${h}" fill="${pal.paper}"/>`,
    ...parts,
    '</svg>',
  ].join('');
  return { svg, w, h };
}

/** Rasterises an SVG at `scale`, keeping under the size a canvas can hold. */
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<string> {
  const k = Math.min(scale, 16000 / w, 16000 / h, Math.sqrt(100_000_000 / (w * h)));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This computer could not draw the picture');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

/** A vault picture as a data URL, for embedding. */
export async function pictureDataUrl(src: string): Promise<string | null> {
  const r = await window.paroh.media.read(src);
  if (!r.ok) return null;
  const type = /\.png$/i.test(src) ? 'image/png' : /\.webp$/i.test(src) ? 'image/webp' : /\.gif$/i.test(src) ? 'image/gif' : 'image/jpeg';
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(new Blob([r.value as BlobPart], { type }));
  });
}
