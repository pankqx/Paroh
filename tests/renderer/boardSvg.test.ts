// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createConnector, settleConnectors } from '../../src/renderer/features/boards/boardModel';
import { boardToSvg, wrapText } from '../../src/renderer/features/boards/boardSvg';
import { boardExportBytes, boardExportName } from '../../src/shared/boardExport';
import type { BoardItem } from '../../src/shared/types/Board';

const items: BoardItem[] = settleConnectors([
  { id: 'a', type: 'sticky', x: 0, y: 0, w: 200, h: 200, color: '#fde68a', text: 'Ship <v2> & "smile"', votes: 2 },
  { id: 'b', type: 'shape', shape: 'hexagon', x: 300, y: 0, w: 190, h: 160, fill: 'ink', stroke: 'ink', text: 'Build' },
  createConnector({ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 0 }, 'curve', 'both'),
  { id: 'c', type: 'chart', kind: 'bar', title: 'Week', values: [1, 2, 3], labels: ['M', 'T', 'W'], color: 'accent', x: 0, y: 260, w: 320, h: 220 },
  { id: 'd', type: 'comment', text: 'private note', x: 50, y: 50, w: 30, h: 30 },
  { id: 'e', type: 'image', src: 'media/2026-12/a.png', x: 400, y: 260, w: 200, h: 150 },
  { id: 'f', type: 'table', cells: [['Task', 'Due'], ['Demo', 'Fri']], x: 0, y: 520, w: 300, h: 68 },
]);

describe('board export', () => {
  it('draws a self-contained SVG with escaped text, and leaves comments out', async () => {
    const { svg, w, h } = await boardToSvg({ items, tone: 'bw', readPicture: async () => 'data:image/png;base64,AAAA' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(w).toBeGreaterThan(600);
    expect(h).toBeGreaterThan(500);
    expect(svg).toContain('Ship &lt;v2&gt;');
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&quot;smile&quot;');
    expect(svg).not.toMatch(/<v2>/);
    expect(svg).not.toContain('private note');
    expect(svg).toContain('href="data:image/png;base64,AAAA"');
    expect(svg).toContain('filter="url(#grey)"');
    // Nothing reaches outside the file: the only URL is the SVG namespace.
    expect(svg.match(/https?:\/\/[^"]+/g)).toEqual(['http://www.w3.org/2000/svg']);
    // Two arrowheads for the two-ended connector, and bars for the chart.
    expect(svg.match(/<polygon/g)?.length).toBe(2);
    expect(svg.match(/<rect[^>]*rx="3"/g)?.length).toBe(3);
    expect(() => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.tagName).not.toThrow();
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')).toBeNull();
  });

  it('exports just an area when asked, and wraps long lines', async () => {
    const { svg, w, h } = await boardToSvg({ items, tone: 'theme', area: { x: -20, y: -20, w: 240, h: 240 } });
    expect([w, h]).toEqual([240, 240]);
    expect(svg).toContain('viewBox="-20 -20 240 240"');
    expect(wrapText('one two three four five six', 10, 'sans', 400, 60).length).toBeGreaterThan(1);
    expect(wrapText('a\nb', 10, 'sans', 400, 600)).toEqual(['a', 'b']);
  });
});

describe('export files', () => {
  it('accepts only real PNG and SVG data, and makes safe names', () => {
    expect(boardExportBytes('svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>').ok).toBe(true);
    expect(boardExportBytes('svg', '<html></html>').ok).toBe(false);
    const png = `data:image/png;base64,${btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))}`;
    expect(boardExportBytes('png', png).ok).toBe(true);
    expect(boardExportBytes('png', `data:image/png;base64,${btoa('GIF89a....')}`).ok).toBe(false);
    expect(boardExportBytes('png', 'data:image/jpeg;base64,AAAA').ok).toBe(false);
    expect(boardExportName('../Launch: flow / v2?', 'png')).toBe('Launch flow v2.png');
    expect(boardExportName('   ', 'svg')).toBe('Board.svg');
  });
});
