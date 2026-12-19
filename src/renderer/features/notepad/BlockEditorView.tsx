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
  /** A board card in the note was opened. */
  onOpenBoard?: (id: string) => void;
  label?: string;
  /** Shows a number beside every line, like a code editor. */
  numbered?: boolean;
}

/** Mounts the typewriter editor into the page. The editor owns its DOM; React only hands it the note. */
export function BlockEditorView({ docKey, initial, placeholder, editorRef, onChange, onFocusType, onFiles, onOpenBoard, label = 'Note', numbered = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const change = useRef(onChange);
  const focusType = useRef(onFocusType);
  const files = useRef(onFiles);
  const openBoard = useRef(onOpenBoard);
  const takesFiles = !!onFiles;
  const first = useRef(initial);
  useLayoutEffect(() => {
    change.current = onChange;
    focusType.current = onFocusType;
    files.current = onFiles;
    openBoard.current = onOpenBoard;
    first.current = initial;
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = new BlockEditor(host.current, first.current, {
      placeholder,
      onChange: (b) => change.current(b),
      onFocusType: (t, id) => focusType.current?.(t, id),
      onOpenBoard: (id) => openBoard.current?.(id),
      ...(takesFiles ? { onFiles: (list: File[]) => files.current?.(list) } : {}),
    });
    editorRef.current = editor;
    return () => {
      editor.destroy();
      if (editorRef.current === editor) editorRef.current = null;
    };
  }, [docKey, placeholder, editorRef, takesFiles]);

  return <div ref={host} className={`np-editor ${numbered ? 'numbered' : ''}`} role="group" aria-label={label} />;
}
