// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { getMarkdown } from '../../src/renderer/features/editor/contentExtensions';
import { renderLatex } from '../../src/renderer/features/pages/editor/math';
import { pageContentExtensions } from '../../src/renderer/features/pages/editor/pageExtensions';

function open(markdown: string): Editor {
  return new Editor({ extensions: pageContentExtensions(), content: markdown });
}

function roundTrip(markdown: string): string {
  const editor = open(markdown);
  // PageStore trims the end of the body on save, as these files are written.
  const out = getMarkdown(editor).trimEnd();
  editor.destroy();
  return out;
}

const names = (md: string) => {
  const editor = open(md);
  const out: string[] = [];
  editor.state.doc.descendants((n) => {
    if (!n.isText) out.push(n.type.name);
  });
  editor.destroy();
  return out;
};

describe('page Markdown', () => {
  it('keeps callouts in the Obsidian syntax', () => {
    const md = '> [!tip]\n> Demo on **Friday**. Keep it offline-first.\n\nAfter.';
    expect(roundTrip(md)).toBe(md);
    expect(names(md).slice(0, 2)).toEqual(['callout', 'paragraph']);
    const two = '> [!warning]\n> First.\n>\n> Second.';
    expect(roundTrip(two)).toBe(two);
    // A plain quote stays a quote.
    expect(names('> Just a quote.')[0]).toBe('blockquote');
  });

  it('keeps toggles as details, open or closed, with blocks inside', () => {
    const md = '<details open>\n<summary>Research notes</summary>\n\nLocal-first apps keep working with no network.\n\n- one\n- two\n\n</details>\n\nAfter.';
    expect(roundTrip(md)).toBe(md);
    const closed = '<details>\n<summary>Fish &amp; chips</summary>\n\nInside.\n\n</details>';
    expect(roundTrip(closed)).toBe(closed);
    const editor = open(closed);
    expect(editor.state.doc.firstChild?.attrs).toEqual({ summary: 'Fish & chips', open: false });
    editor.destroy();
  });

  it('keeps columns with Markdown inside each one', () => {
    const md = '<div data-columns>\n<div data-column>\n\nLeft **side**.\n\n</div>\n<div data-column>\n\n- right\n\n</div>\n</div>';
    expect(roundTrip(md)).toBe(md);
    expect(names(md).slice(0, 3)).toEqual(['columns', 'column', 'paragraph']);
  });

  it('keeps maths inline and in blocks, and leaves money alone', () => {
    const md = 'Throughput ≈ $n / t$, where $t$ is the time per task.\n\n$$\n\\sum_{i=1}^{n} x_i\n$$\n\nIt costs $5 and $10.';
    expect(roundTrip(md)).toBe(md);
    expect(names(md)).toEqual(['paragraph', 'mathInline', 'mathInline', 'mathBlock', 'paragraph']);
  });

  it('keeps tables as GitHub tables', () => {
    const md = '| Name | Status |\n| --- | --- |\n| Demo script | Doing |\n| Slides | To do |';
    expect(roundTrip(md)).toBe(md);
  });

  it('keeps databases, page cards and embeds as one-line blocks', () => {
    const md = '<div data-database="db-abc" data-view="board"></div>\n\n<div data-page-link="2026-12-12-101010-abcd">Research</div>\n\n<div data-embed="board" data-ref="launch-flow">Launch flow</div>\n\n<div data-embed="web" data-ref="https://ollama.com/download">ollama.com</div>';
    expect(roundTrip(md)).toBe(md);
    expect(names(md)).toEqual(['database', 'pageLink', 'embed', 'embed']);
  });

  it('keeps headings, checklists, code and [[links]]', () => {
    const md = '# Semester project\n\n## Plan\n\n- [ ] Test on Ubuntu 22.04\n\n- [x] Pick the theme\n\n```bash\nnpm run build:ubuntu\n```\n\nSee [[Offline sync]].';
    expect(roundTrip(md)).toBe(md);
  });

  it('drops scripts and refuses non-web links in embeds', () => {
    const out = roundTrip('Hi <script>alert(1)</script>\n\n<div data-embed="web" data-ref="javascript:alert(1)">x</div>');
    expect(out).not.toMatch(/script|javascript/);
  });

  it('renders formulas without links or pictures', () => {
    const html = renderLatex('\\href{javascript:alert(1)}{x} + \\url{https://example.com} + \\includegraphics{a.png}', false);
    expect(html).not.toMatch(/<a\b|href=|<img\b|src=/);
    expect(renderLatex('x^2', true)).toContain('katex-display');
  });
});
