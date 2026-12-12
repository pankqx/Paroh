import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';

/** A toggle: the arrow opens and closes it, the line next to it is its title, the blocks inside fold away. */
export function ToggleView({ node, updateAttributes, editor, getPos }: ReactNodeViewProps) {
  const open = node.attrs.open as boolean;
  const summary = node.attrs.summary as string;
  const count = node.childCount;
  return (
    <NodeViewWrapper className={`pg-toggle ${open ? 'open' : ''}`} data-drag-handle="">
      <div className="pg-toggle-head" contentEditable={false}>
        <button type="button" className="pg-toggle-arrow" aria-expanded={open} aria-label={open ? 'Close' : 'Open'} onClick={() => updateAttributes({ open: !open })}>
          ▸
        </button>
        <input
          className="pg-toggle-title"
          value={summary}
          placeholder="Toggle"
          aria-label="Toggle title"
          readOnly={!editor.isEditable}
          onChange={(e) => updateAttributes({ summary: e.target.value })}
          onKeyDown={(e) => {
            // Enter goes into the toggle (opening it), so typing flows on naturally.
            if (e.key === 'Enter') {
              e.preventDefault();
              if (!open) updateAttributes({ open: true });
              const at = getPos();
              if (typeof at === 'number') editor.commands.focus(at + 2);
            }
          }}
        />
        {!open && <span className="pg-toggle-count">· {count === 1 ? '1 block' : `${count} blocks`}</span>}
      </div>
      <NodeViewContent className="pg-toggle-body" hidden={!open} />
    </NodeViewWrapper>
  );
}
