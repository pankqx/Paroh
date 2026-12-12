import { InputRule, mergeAttributes, Node, type Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { Node as PmNode } from '@tiptap/pm/model';
import type { NodeView } from '@tiptap/pm/view';
import katex from 'katex';
import { escapeHtml, type MarkdownIt, type MarkdownState } from './markdownState';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    math: {
      insertMath: (latex?: string) => ReturnType;
      insertMathBlock: (latex?: string) => ReturnType;
    };
  }
}

/**
 * Maths with KaTeX, offline. In the file it is the usual `$n / t$` inline and `$$ … $$` on its own
 * lines, which Obsidian, GitHub and many viewers also render.
 */

type InlineState = { src: string; pos: number; push(type: string, tag: string, nesting: number): { content: string; markup: string } };
type BlockState = {
  src: string;
  bMarks: number[];
  eMarks: number[];
  tShift: number[];
  sCount: number[];
  blkIndent: number;
  line: number;
  push(type: string, tag: string, nesting: number): { content: string; block: boolean; map: [number, number] };
};

function mathInlineRule(state: InlineState, silent: boolean): boolean {
  const start = state.pos;
  const src = state.src;
  if (src[start] !== '$' || src[start + 1] === '$') return false;
  const first = src[start + 1];
  if (!first || /\s/.test(first)) return false;
  let end = start + 1;
  for (;;) {
    end = src.indexOf('$', end);
    if (end === -1) return false;
    if (src[end - 1] === '\\') {
      end++;
      continue;
    }
    break;
  }
  // "$5 and $10" is money, not maths: no space before the closing $, and no digit right after it.
  if (/\s/.test(src[end - 1]) || /\d/.test(src[end + 1] ?? '')) return false;
  if (!silent) {
    const token = state.push('math_inline', 'span', 0);
    token.content = src.slice(start + 1, end);
    token.markup = '$';
  }
  state.pos = end + 1;
  return true;
}

function mathBlockRule(state: BlockState, startLine: number, endLine: number, silent: boolean): boolean {
  const pos = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  if (state.src.slice(pos, pos + 2) !== '$$') return false;
  const rest = state.src.slice(pos + 2, max).trim();
  let content: string;
  let next = startLine + 1;
  if (rest.endsWith('$$') && rest.length > 2) content = rest.slice(0, -2).trim();
  else {
    const lines: string[] = rest ? [rest] : [];
    let found = false;
    for (; next < endLine; next++) {
      const line = state.src.slice(state.bMarks[next] + state.tShift[next], state.eMarks[next]);
      if (line.trim() === '$$') {
        found = true;
        next++;
        break;
      }
      lines.push(line);
    }
    if (!found) return false;
    content = lines.join('\n');
  }
  if (silent) return true;
  const token = state.push('math_block', 'div', 0);
  token.block = true;
  token.content = content;
  token.map = [startLine, next];
  state.line = next;
  return true;
}

/** Adds the rules once per markdown-it instance (the parser calls `setup` on every parse). */
function installMath(md: MarkdownIt): void {
  const flagged = md as MarkdownIt & { __parohMath?: boolean };
  if (flagged.__parohMath) return;
  flagged.__parohMath = true;
  md.inline.ruler.after('escape', 'paroh_math_inline', mathInlineRule);
  md.block.ruler.before('fence', 'paroh_math_block', mathBlockRule, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
  md.renderer.rules.math_inline = (tokens, idx) => `<span data-latex="${escapeHtml(tokens[idx].content)}"></span>`;
  md.renderer.rules.math_block = (tokens, idx) => `<div data-latex-block="${escapeHtml(tokens[idx].content)}"></div>\n`;
}

export function renderLatex(latex: string, display: boolean): string {
  // Bad input shows in red, not a crash. trust: false keeps \href, \url and \includegraphics out; the limits stop a pasted formula from hanging the editor.
  return katex.renderToString(latex || (display ? '\\text{Empty formula}' : '\\square'), {
    throwOnError: false,
    displayMode: display,
    output: 'htmlAndMathml',
    strict: 'ignore',
    trust: false,
    maxExpand: 500,
    maxSize: 20,
  });
}

/** Shows the formula; click it to edit the LaTeX in place. */
class MathView implements NodeView {
  dom: HTMLElement;
  private shown: HTMLElement;
  private input: HTMLInputElement | HTMLTextAreaElement | null = null;

  constructor(
    private node: PmNode,
    private editor: Editor,
    private getPos: () => number | undefined,
    private display: boolean,
  ) {
    this.dom = document.createElement(display ? 'div' : 'span');
    this.dom.className = display ? 'pg-math-block' : 'pg-math';
    this.shown = document.createElement(display ? 'div' : 'span');
    this.shown.className = 'pg-math-render';
    this.dom.append(this.shown);
    this.paint();
  }

  private paint(): void {
    this.shown.innerHTML = renderLatex(this.node.attrs.latex as string, this.display);
    this.dom.title = this.editor.isEditable ? 'Click to edit the formula' : '';
  }

  update(node: PmNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    if (!this.input) this.paint();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add('selected');
    if (this.editor.isEditable) this.openEditor();
  }

  deselectNode(): void {
    this.dom.classList.remove('selected');
    this.closeEditor();
  }

  stopEvent(event: Event): boolean {
    return !!this.input && event.target === this.input;
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    this.closeEditor();
  }

  private openEditor(): void {
    if (this.input) return;
    const input = document.createElement(this.display ? 'textarea' : 'input');
    input.className = 'pg-math-input';
    input.value = this.node.attrs.latex as string;
    input.setAttribute('aria-label', 'LaTeX formula');
    input.spellcheck = false;
    if (input instanceof HTMLTextAreaElement) input.rows = Math.max(2, input.value.split('\n').length);
    input.addEventListener('input', () => {
      const pos = this.getPos();
      if (typeof pos !== 'number') return;
      this.shown.innerHTML = renderLatex(input.value, this.display);
      this.editor.view.dispatch(this.editor.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, latex: input.value }));
    });
    input.addEventListener('keydown', (e: Event) => {
      if (!(e instanceof KeyboardEvent)) return;
      const done = e.key === 'Escape' || (e.key === 'Enter' && (!this.display || e.ctrlKey || e.metaKey));
      if (!done) return;
      e.preventDefault();
      const pos = this.getPos();
      if (typeof pos !== 'number') return;
      // Just after the formula; for a block that is the start of the next paragraph.
      const after = pos + this.node.nodeSize;
      this.editor
        .chain()
        .focus()
        .command(({ tr }) => {
          tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after, tr.doc.content.size))));
          return true;
        })
        .run();
    });
    this.dom.append(input);
    this.input = input;
    requestAnimationFrame(() => input.focus());
  }

  private closeEditor(): void {
    this.input?.remove();
    this.input = null;
    this.paint();
  }
}

export const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return { latex: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('data-latex') ?? '' } };
  },
  parseHTML() {
    return [{ tag: 'span[data-latex]' }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-latex': node.attrs.latex })];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => new MathView(node, editor, getPos as () => number | undefined, false);
  },
  addInputRules() {
    // Typing $x^2$ turns into a formula.
    // The whole `$x$` becomes the node; the space before it stays.
    const type = this.type;
    return [
      new InputRule({
        find: /(?:^|\s)\$([^$\s](?:[^$]*[^$\s])?)\$$/,
        handler: ({ state, range, match }) => {
          const lead = match[0].startsWith('$') ? 0 : 1;
          state.tr.replaceWith(range.from + lead, range.to, type.create({ latex: match[1] }));
        },
      }),
    ];
  },
  addCommands() {
    return {
      // A new formula is selected straight away, which opens its LaTeX box.
      insertMath:
        (latex = '') =>
        ({ chain }) =>
          chain()
            .insertContent({ type: this.name, attrs: { latex } })
            .command(({ tr }) => {
              const before = tr.selection.$from.nodeBefore;
              if (before?.type.name === this.name) tr.setSelection(NodeSelection.create(tr.doc, tr.selection.from - before.nodeSize));
              return true;
            })
            .run(),
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { latex: string } }) {
          state.write(`$${node.attrs.latex.replace(/\$/g, '\\$')}$`);
        },
        parse: {
          setup(md: MarkdownIt) {
            installMath(md);
          },
        },
      },
    };
  },
});

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return { latex: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('data-latex-block') ?? '' } };
  },
  parseHTML() {
    return [{ tag: 'div[data-latex-block]' }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-latex-block': node.attrs.latex })];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => new MathView(node, editor, getPos as () => number | undefined, true);
  },
  addCommands() {
    return {
      insertMathBlock:
        (latex = '') =>
        ({ chain }) =>
          chain()
            .insertContent([{ type: this.name, attrs: { latex } }, { type: 'paragraph' }])
            .command(({ tr }) => {
              const $p = tr.selection.$from;
              const start = $p.before($p.depth);
              const before = tr.doc.resolve(start).nodeBefore;
              if (before?.type.name === this.name) tr.setSelection(NodeSelection.create(tr.doc, start - before.nodeSize));
              return true;
            })
            .run(),
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { latex: string } }) {
          state.write('$$');
          state.ensureNewLine();
          state.text(node.attrs.latex, false);
          state.ensureNewLine();
          state.write('$$');
          state.closeBlock(node);
        },
        parse: {
          setup(md: MarkdownIt) {
            installMath(md);
          },
        },
      },
    };
  },
});
