/*
 * In-app "Are you sure?" questions, in place of window.confirm and window.alert.
 *
 * Why not the browser's own boxes: in Electron they are native GTK dialogs on Linux, and inside the strict snap
 * (and on some GNOME setups) opening one can take the whole app down. Deleting a settled Money entry closed
 * Paroh this way. These questions are drawn by the page itself, so they always work and match the theme.
 */

export interface ConfirmRequest {
  title: string;
  /** A line or two under the title. */
  message?: string;
  /** The button that says yes, e.g. "Delete". Leave out for a plain notice with one OK button. */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Paint the yes button red: for deletes and other steps that can't be undone. */
  danger?: boolean;
}

export interface PendingConfirm extends ConfirmRequest {
  id: number;
  /** True for a notice: only an OK button. */
  notice: boolean;
  resolve: (yes: boolean) => void;
}

type Listener = (pending: PendingConfirm | null) => void;

/** One question at a time; the next waits its turn. Kept outside React so any code can ask. */
export class ConfirmQueue {
  private waiting: PendingConfirm[] = [];
  private listeners = new Set<Listener>();
  private nextId = 1;

  /** The question on screen now, if any. */
  current(): PendingConfirm | null {
    return this.waiting[0] ?? null;
  }

  /** Whether something is drawing the questions. With nothing to draw them, asking answers no at once. */
  hasHost(): boolean {
    return this.listeners.size > 0;
  }

  ask(request: ConfirmRequest, notice = false): Promise<boolean> {
    if (!this.hasHost()) return Promise.resolve(notice);
    return new Promise((resolve) => {
      this.waiting.push({ ...request, id: this.nextId++, notice, resolve });
      if (this.waiting.length === 1) this.emit();
    });
  }

  /** Answers the question on screen and shows the next one. */
  answer(id: number, yes: boolean): void {
    const top = this.waiting[0];
    if (!top || top.id !== id) return;
    this.waiting.shift();
    top.resolve(yes);
    this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.current());
    return () => {
      this.listeners.delete(listener);
      // With nobody left to draw them, waiting questions are answered no rather than left hanging.
      if (!this.hasHost()) for (const p of this.waiting.splice(0)) p.resolve(p.notice);
    };
  }

  private emit(): void {
    const top = this.current();
    for (const l of this.listeners) l(top);
  }
}

export const confirmQueue = new ConfirmQueue();

/** Asks a yes/no question in the app. Resolves true only when the person presses the yes button. */
export function askConfirm(request: ConfirmRequest): Promise<boolean> {
  return confirmQueue.ask({ confirmLabel: 'OK', ...request });
}

/** Shows a message with one OK button (the in-app window.alert). */
export async function showNotice(title: string, message?: string): Promise<void> {
  await confirmQueue.ask({ title, message, confirmLabel: 'OK' }, true);
}
