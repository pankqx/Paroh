import { Extension } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { flowSvg } from '../../../../shared/flowDiagram';

/**
 * A code block marked `flow` (```flow in the file) is a flow diagram: its text stays editable as code and
 * the drawing sits above it, redrawn as you type. Nothing new goes in the Markdown, so other apps show
 * the text as an ordinary code block.
 */
const key = new PluginKey<DecorationSet>('flowPreview');

function decorations(doc: PmNode): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'codeBlock' || node.attrs.language !== 'flow') return;
    const text = node.textContent;
    found.push(
      Decoration.widget(
        pos,
        () => {
          const box = document.createElement('div');
          box.className = 'pg-flow np-flow';
          box.contentEditable = 'false';
          const pic = document.createElement('div');
          const { svg, empty } = flowSvg(text);
          pic.className = `np-flow-pic${empty ? ' empty' : ''}`;
          // Built from escaped text only (flowDiagram.ts).
          if (empty) pic.textContent = 'Type boxes and arrows in the box below, like: Idea -> Plan -> Build';
          else pic.innerHTML = svg;
          box.append(pic);
          return box;
        },
        // The key changes with the text, so the drawing is only rebuilt when the diagram changes.
        { side: -1, key: `flow:${text.length}:${hash(text)}`, ignoreSelection: true },
      ),
    );
    return false;
  });
  return DecorationSet.create(doc, found);
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export const FlowPreview = Extension.create({
  name: 'flowPreview',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => decorations(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorations(tr.doc) : old),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});
