import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { escapeHtml, type MarkdownState } from './markdownState';
import { ToggleView } from './ToggleView';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    toggleBlock: {
      setToggle: () => ReturnType;
    };
  }
}

/**
 * A line you can open and close, with blocks inside. In the file it is the HTML `<details>` element,
 * which GitHub and most Markdown viewers show as a working fold:
 *
 *     <details open>
 *     <summary>Research notes</summary>
 *
 *     What's inside, as Markdown.
 *
 *     </details>
 */
export const Toggle = Node.create({
  name: 'toggle',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    // Read and written by the node itself (see parseHTML and renderHTML), not as plain HTML attributes.
    return {
      summary: { default: '', rendered: false, parseHTML: (el) => el.querySelector(':scope > summary')?.textContent?.trim() ?? '' },
      open: { default: true, rendered: false, parseHTML: (el) => el.hasAttribute('open') },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'details',
        // The summary is an attribute, not content: parse what comes after it.
        contentElement: (el) => {
          const copy = (el as HTMLElement).cloneNode(true) as HTMLElement;
          copy.querySelector(':scope > summary')?.remove();
          return copy;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['details', mergeAttributes(HTMLAttributes, node.attrs.open ? { open: '' } : {}), ['summary', {}, node.attrs.summary as string], ['div', { class: 'pg-toggle-body' }, 0]];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleView);
  },

  addCommands() {
    return {
      setToggle:
        () =>
        ({ commands }) =>
          commands.wrapIn(this.name, { summary: '', open: true }),
    };
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { summary: string; open: boolean } }) {
          state.write(node.attrs.open ? '<details open>' : '<details>');
          state.ensureNewLine();
          state.write(`<summary>${escapeHtml(node.attrs.summary.replace(/\s*\n\s*/g, ' '))}</summary>`);
          state.closeBlock(node);
          state.renderContent(node);
          state.write('</details>');
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});
