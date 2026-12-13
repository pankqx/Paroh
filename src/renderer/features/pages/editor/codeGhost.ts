import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/** A suggestion shown greyed out at the cursor in a code block, until it is taken (Tab) or let go. */
export interface Ghost {
  pos: number;
  text: string;
}

export interface CodeContext {
  before: string;
  after: string;
  language: string;
  pos: number;
}

export const ghostKey = new PluginKey<Ghost | null>('codeGhost');

/** The code block around the cursor: its text split at the cursor, and its language. */
export function codeContext(editor: Editor): CodeContext | null {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.parent.type.name !== 'codeBlock') return null;
  const text = $from.parent.textContent;
  return { before: text.slice(0, $from.parentOffset), after: text.slice($from.parentOffset), language: String($from.parent.attrs.language ?? ''), pos: $from.pos };
}

/** Shows a suggestion, but only if the cursor hasn't moved since it was asked for. */
export function showGhost(editor: Editor, pos: number, text: string): boolean {
  if (!text || editor.isDestroyed || editor.state.selection.from !== pos || !editor.state.selection.empty) return false;
  editor.view.dispatch(editor.state.tr.setMeta(ghostKey, { pos, text }));
  return true;
}

export const CodeGhost = Extension.create<{ onSuggest: (ctx: CodeContext) => void }>({
  name: 'codeGhost',
  // Before the code block's own Tab handling, so Tab takes a suggestion when one is showing.
  priority: 1000,
  addOptions() {
    return { onSuggest: () => {} };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin<Ghost | null>({
        key: ghostKey,
        state: {
          init: () => null,
          apply(tr, value) {
            const meta = tr.getMeta(ghostKey) as Ghost | null | undefined;
            if (meta !== undefined) return meta;
            // Typing or moving the cursor lets the suggestion go.
            return tr.docChanged || tr.selectionSet ? null : value;
          },
        },
        props: {
          decorations(state) {
            const ghost = ghostKey.getState(state);
            if (!ghost) return null;
            const widget = () => {
              const el = document.createElement('span');
              el.className = 'code-ghost';
              el.textContent = ghost.text;
              el.setAttribute('aria-label', `Suggestion: ${ghost.text}. Tab to accept.`);
              return el;
            };
            return DecorationSet.create(state.doc, [Decoration.widget(ghost.pos, widget, { side: 1 })]);
          },
        },
      }),
    ];
  },
  addKeyboardShortcuts() {
    const suggest = () => {
      const ctx = codeContext(this.editor);
      if (!ctx) return false;
      this.options.onSuggest(ctx);
      return true;
    };
    return {
      'Ctrl-Space': suggest,
      'Mod-Space': suggest,
      Tab: () => {
        const ghost = ghostKey.getState(this.editor.state);
        if (!ghost) return false;
        const tr = this.editor.state.tr.insertText(ghost.text, ghost.pos).setMeta(ghostKey, null);
        this.editor.view.dispatch(tr);
        return true;
      },
      Escape: () => {
        if (!ghostKey.getState(this.editor.state)) return false;
        this.editor.view.dispatch(this.editor.state.tr.setMeta(ghostKey, null));
        return true;
      },
    };
  },
});
