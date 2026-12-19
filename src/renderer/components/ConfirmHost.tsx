import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { confirmQueue, type PendingConfirm } from '../app/confirmQueue';

/** Draws the in-app questions from confirmQueue. Mounted once at the root of every Paroh window. */
export function ConfirmHost() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const no = useRef<HTMLButtonElement>(null);

  useEffect(() => confirmQueue.subscribe(setPending), []);

  useEffect(() => {
    if (!pending) return;
    const before = document.activeElement as HTMLElement | null;
    // A delete starts on Cancel, so a stray Enter never removes anything; anything else starts on the yes button.
    (pending.danger && !pending.notice ? no.current : yes.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        confirmQueue.answer(pending.id, pending.notice);
      } else if (e.key === 'Tab') {
        // Keep the keyboard inside the question while it is open.
        const order = [no.current, yes.current].filter(Boolean) as HTMLElement[];
        const at = order.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        order[(at + (e.shiftKey ? order.length - 1 : 1)) % order.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (before?.isConnected) before.focus();
    };
  }, [pending]);

  if (!pending) return null;
  const titleId = `confirm-title-${pending.id}`;
  const textId = `confirm-text-${pending.id}`;
  return createPortal(
    <div className="confirm-scrim" onMouseDown={(e) => e.target === e.currentTarget && confirmQueue.answer(pending.id, pending.notice)}>
      <div className={`confirm-card ${pending.danger ? 'danger' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={pending.message ? textId : undefined}>
        <h2 id={titleId} className="confirm-title">
          {pending.title}
        </h2>
        {pending.message && (
          <p id={textId} className="confirm-text">
            {pending.message}
          </p>
        )}
        <div className="confirm-actions">
          {!pending.notice && (
            <button ref={no} type="button" className="btn" onClick={() => confirmQueue.answer(pending.id, false)}>
              {pending.cancelLabel ?? 'Cancel'}
            </button>
          )}
          <button ref={yes} type="button" className={`btn ${pending.danger ? 'btn-danger-solid' : 'btn-primary'}`} onClick={() => confirmQueue.answer(pending.id, true)}>
            {pending.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
