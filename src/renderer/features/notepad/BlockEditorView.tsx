import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react';
import type { Block, BlockType } from '../../../shared/types/Note';
import { BlockEditor } from './blockEditor';

interface Props {
  /** A new key starts a fresh editor (another note). */
  docKey: string;
  initial: Block[];
  placeholder?: string;
  editorRef: MutableRefObject<BlockEditor | null>;
  onChange: (blocks: Block[]) => void;
  onFocusType?: (type: BlockType | null, id: string | null) => void;
  /** Photos or videos pasted or dropped on the note. Left out, files are ignored. */
  onFiles?: (files: File[]) => void;
  label?: string;
}

/** Mounts the typewriter editor into the page. The editor owns its DOM; React only hands it the note. */
export function BlockEditorView({ docKey, initial, placeholder, editorRef, onChange, onFocusType, onFiles, label = 'Note' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const change = useRef(onChange);
  const focusType = useRef(onFocusType);
  const files = useRef(onFiles);
  const takesFiles = !!onFiles;
  const first = useRef(initial);
  useLayoutEffect(() => {
    change.current = onChange;
    focusType.current = onFocusType;
    files.current = onFiles;
    first.current = initial;
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = new BlockEditor(host.current, first.current, {
      placeholder,
      onChange: (b) => change.current(b),
      onFocusType: (t, id) => focusType.current?.(t, id),
      ...(takesFiles ? { onFiles: (list: File[]) => files.current?.(list) } : {}),
    });
    editorRef.current = editor;
    return () => {
      editor.destroy();
      if (editorRef.current === editor) editorRef.current = null;
    };
  }, [docKey, placeholder, editorRef, takesFiles]);

  return <div ref={host} className="np-editor" role="group" aria-label={label} />;
}
