import { mergeAttributes, Node } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import type { MarkdownState } from './markdownState';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    columns: {
      insertColumns: (count: 2 | 3) => ReturnType;
    };
  }
}

/**
 * Two or three columns side by side. In the file each column is a `<div>` with Markdown inside, the
 * way GitHub and most viewers read it:
 *
 *     <div data-columns>
 *     <div data-column>
 *
 *     Left side.
 *
 *     </div>
 *     <div data-column>
 *
 *     Right side.
 *
 *     </div>
 *     </div>
 */
export const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  defining: true,
  parseHTML() {
    return [{ tag: 'div[data-column]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-column': '', class: 'pg-column' }), 0];
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: unknown) {
          state.write('<div data-column>');
          state.closeBlock(node);
          state.renderContent(node);
          state.write('</div>');
          state.ensureNewLine();
        },
        parse: {},
      },
    };
  },
});

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column{2,3}',
  isolating: true,
  parseHTML() {
    return [{ tag: 'div[data-columns]' }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-columns': '', class: `pg-columns n${node.childCount}` }), 0];
  },
  addCommands() {
    return {
      // The caret goes into the first column, ready to type.
      insertColumns:
        (count) =>
        ({ chain }) =>
          chain()
            .insertContent([
              { type: this.name, content: Array.from({ length: count }, () => ({ type: 'column', content: [{ type: 'paragraph' }] })) },
              { type: 'paragraph' },
            ])
            .command(({ tr }) => {
              const $p = tr.selection.$from;
              const start = $p.before($p.depth);
              const before = tr.doc.resolve(start).nodeBefore;
              // columns > column > paragraph: three steps in from where the columns start.
              if (before?.type.name === this.name) tr.setSelection(TextSelection.create(tr.doc, start - before.nodeSize + 3));
              return true;
            })
            .run(),
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: unknown) {
          state.write('<div data-columns>');
          state.ensureNewLine();
          state.renderContent(node);
          state.write('</div>');
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});
