import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { escapeHtml, type MarkdownState } from './markdownState';
import { DatabaseBlockView, EmbedView, PageLinkView } from './BlockViews';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBlocks: {
      insertDatabase: (id: string, view?: string) => ReturnType;
      insertPageLink: (id: string, title: string) => ReturnType;
      insertEmbed: (kind: EmbedKind, ref: string, title: string) => ReturnType;
    };
  }
}

export type EmbedKind = 'board' | 'note' | 'entry' | 'web';
const EMBED_KINDS: EmbedKind[] = ['board', 'note', 'entry', 'web'];

/** Writes a block that lives in the file as one `<div>` line; other Markdown apps show its words. */
function writeDiv(state: MarkdownState, node: unknown, attrs: Record<string, string>, text = ''): void {
  const html = Object.entries(attrs)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}="${escapeHtml(v)}"`)
    .join(' ');
  state.write(`<div ${html}>${escapeHtml(text)}</div>`);
  state.closeBlock(node);
}

/** A database shown on the page: `<div data-database="db-…" data-view="board"></div>`. */
export const DatabaseBlock = Node.create({
  name: 'database',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      id: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('data-database') ?? '' },
      view: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('data-view') ?? '' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-database]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-database': node.attrs.id, ...(node.attrs.view ? { 'data-view': node.attrs.view } : {}) })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(DatabaseBlockView);
  },
  addCommands() {
    return {
      insertDatabase:
        (id, view = '') =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name, attrs: { id, view } }, { type: 'paragraph' }]),
      insertPageLink:
        (id, title) =>
        ({ commands }) =>
          commands.insertContent([{ type: 'pageLink', attrs: { id, title } }, { type: 'paragraph' }]),
      insertEmbed:
        (kind, ref, title) =>
        ({ commands }) =>
          commands.insertContent([{ type: 'embed', attrs: { kind, ref, title } }, { type: 'paragraph' }]),
    };
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { id: string; view: string } }) {
          writeDiv(state, node, { 'data-database': node.attrs.id, 'data-view': node.attrs.view });
        },
        parse: {},
      },
    };
  },
});

/** A sub-page or a linked page, as a card: `<div data-page-link="id">Title</div>`. */
export const PageLink = Node.create({
  name: 'pageLink',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      id: { default: '', rendered: false, parseHTML: (el) => el.getAttribute('data-page-link') ?? '' },
      title: { default: '', rendered: false, parseHTML: (el) => el.textContent?.trim() ?? '' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-page-link]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-page-link': node.attrs.id }), node.attrs.title as string];
  },
  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView);
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { id: string; title: string } }) {
          writeDiv(state, node, { 'data-page-link': node.attrs.id }, node.attrs.title);
        },
        parse: {},
      },
    };
  },
});

/** A board, a note, a journal day or a web link, as a card: `<div data-embed="board" data-ref="id">Title</div>`. */
export const Embed = Node.create({
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      kind: {
        default: 'web' as EmbedKind,
        rendered: false,
        parseHTML: (el) => {
          const kind = el.getAttribute('data-embed') as EmbedKind;
          return EMBED_KINDS.includes(kind) ? kind : 'web';
        },
      },
      ref: {
        default: '',
        rendered: false,
        // A web link must be http(s); anything else becomes a harmless empty card.
        parseHTML: (el) => {
          const ref = el.getAttribute('data-ref') ?? '';
          const kind = el.getAttribute('data-embed');
          return (kind === 'web' || !EMBED_KINDS.includes(kind as EmbedKind)) && ref && !/^https?:\/\//i.test(ref) ? '' : ref;
        },
      },
      title: { default: '', rendered: false, parseHTML: (el) => el.textContent?.trim() ?? '' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-embed]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-embed': node.attrs.kind, 'data-ref': node.attrs.ref }), node.attrs.title as string];
  },
  addNodeView() {
    return ReactNodeViewRenderer(EmbedView);
  },
  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { kind: string; ref: string; title: string } }) {
          writeDiv(state, node, { 'data-embed': node.attrs.kind, 'data-ref': node.attrs.ref }, node.attrs.title);
        },
        parse: {},
      },
    };
  },
});
