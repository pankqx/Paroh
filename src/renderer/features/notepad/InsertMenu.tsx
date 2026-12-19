import { LayoutDashboard, Plus, Shapes, Workflow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { BoardSummary } from '../../../shared/types/Board';

interface Props {
  onFlow: () => void;
  /** A card that opens this board. */
  onBoard: (board: { id: string; title: string }) => void;
  onError: (message: string) => void;
}

/** "Insert" above a note: a flow diagram drawn from a few lines, or a card that opens a board. */
export function InsertMenu({ onFlow, onBoard, onError }: Props) {
  const [open, setOpen] = useState(false);
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void window.paroh.boards.list().then((r) => live && setBoards(r.ok ? r.value : []));
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => {
      live = false;
      document.removeEventListener('mousedown', close);
    };
  }, [open]);
  const newBoard = async () => {
    setOpen(false);
    const r = await window.paroh.boards.create('Untitled board');
    if (!r.ok) return onError(r.error);
    onBoard({ id: r.value.id, title: r.value.title });
  };
  return (
    <div className="np-insert" ref={box} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button className={`icon-btn ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Insert a flow diagram or a board" title="Insert a flow diagram or a board">
        <Shapes size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="nx-menu np-insert-menu" role="menu" aria-label="Insert">
          <button
            role="menuitem"
            autoFocus
            onClick={() => {
              setOpen(false);
              onFlow();
            }}
          >
            <Workflow size={14} aria-hidden="true" />
            <span>
              Flow diagram<small>Boxes and arrows from a few lines</small>
            </span>
          </button>
          <button role="menuitem" onClick={() => void newBoard()}>
            <Plus size={14} aria-hidden="true" />
            <span>
              New board<small>A whiteboard, linked here</small>
            </span>
          </button>
          {boards && boards.length > 0 && <p className="np-insert-head small muted">Link a board</p>}
          {boards?.slice(0, 8).map((b) => (
            <button
              key={b.id}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onBoard({ id: b.id, title: b.title });
              }}
            >
              <LayoutDashboard size={14} aria-hidden="true" />
              <span>{b.title || 'Untitled board'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
