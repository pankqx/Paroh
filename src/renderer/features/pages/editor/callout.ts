import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { MarkdownState } from './markdownState';

export const CALLOUT_TYPES = ['tip', 'note', 'warning', 'idea'] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];
export const CALLOUT_ICONS: Record<CalloutType, string> = { tip: '✦', note: 'i', warning: '!', idea: '◆' };

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (type?: CalloutType) => ReturnType;
      cycleCallout: () => ReturnType;
    };
  }
}

const MARKER_RE = /^\s*\[!(\w+)\][ \t]*\n?/;

/**
 * A coloured box with an icon. In the file it is the Obsidian and GitHub callout syntax, so other apps
 * show it as a quote at worst:
 *
 *     > [!tip]
 *     > Demo on **Friday**.
 */
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      type: {
        default: 'tip' as CalloutType,
        rendered: false,
        parseHTML: (el) => {
          const t = (el as HTMLElement).getAttribute('data-callout') ?? 'tip';
          return (CALLOUT_TYPES as readonly string[]).includes(t) ? t : 'note';
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const type = node.attrs.type as CalloutType;
    return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': type, class: `pg-callout is-${type}` }), ['span', { class: 'pg-callout-icon', contenteditable: 'false', 'aria-hidden': 'true' }, CALLOUT_ICONS[type] ?? '✦'], ['div', { class: 'pg-callout-body' }, 0]];
  },

  addCommands() {
    return {
      setCallout:
        (type = 'tip') =>
        ({ commands }) =>
          commands.wrapIn(this.name, { type }),
      cycleCallout:
        () =>
        ({ editor, commands }) => {
          const current = editor.getAttributes(this.name).type as CalloutType | undefined;
          if (!current) return false;
          const next = CALLOUT_TYPES[(CALLOUT_TYPES.indexOf(current) + 1) % CALLOUT_TYPES.length];
          return commands.updateAttributes(this.name, { type: next });
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('calloutIcon'),
        props: {
          // Clicking the icon changes the kind of box: tip, note, warning, idea.
          handleClick: (view, _pos, event) => {
            const box = (event.target as HTMLElement).closest?.('.pg-callout-icon')?.closest('.pg-callout');
            if (!box || !view.editable) return false;
            const inside = view.posAtDOM(box, 0);
            const $pos = view.state.doc.resolve(inside);
            for (let d = $pos.depth; d >= 0; d--) {
              const node = $pos.node(d);
              if (node.type.name !== 'callout') continue;
              const type = node.attrs.type as CalloutType;
              const next = CALLOUT_TYPES[(CALLOUT_TYPES.indexOf(type) + 1) % CALLOUT_TYPES.length];
              view.dispatch(view.state.tr.setNodeMarkup($pos.before(d), undefined, { ...node.attrs, type: next }));
              return true;
            }
            return false;
          },
        },
      }),
    ];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: MarkdownState, node: { attrs: { type: string } }) {
          state.wrapBlock('> ', null, node, () => {
            state.write(`[!${node.attrs.type}]`);
            state.ensureNewLine();
            state.renderContent(node);
          });
        },
        parse: {
          // markdown-it reads `> [!tip]` as a quote; turn those quotes into callouts before the editor sees them.
          updateDOM(element: HTMLElement) {
            for (const quote of Array.from(element.querySelectorAll('blockquote'))) {
              const first = quote.firstElementChild;
              const textNode = first?.firstChild;
              if (!first || first.tagName !== 'P' || !textNode || textNode.nodeType !== 3) continue;
              const m = MARKER_RE.exec(textNode.textContent ?? '');
              if (!m) continue;
              const box = element.ownerDocument.createElement('div');
              box.setAttribute('data-callout', m[1].toLowerCase());
              textNode.textContent = (textNode.textContent ?? '').slice(m[0].length);
              if (first.firstChild?.nodeName === 'BR') first.firstChild.remove();
              if (!first.textContent?.trim() && !first.querySelector('img, span[data-latex]')) first.remove();
              while (quote.firstChild) box.appendChild(quote.firstChild);
              quote.replaceWith(box);
            }
          },
        },
      },
    };
  },
});
