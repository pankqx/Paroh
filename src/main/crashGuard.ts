import { app, type RenderProcessGoneDetails, type WebContents } from 'electron';

/*
 * Keeps one bad moment from closing Paroh.
 *
 * - An error nobody caught in the main process (a store that threw, a promise nobody waited on) is written to
 *   the log instead of quitting the app.
 * - When a window's page dies (out of memory, a GPU or renderer crash), the page is loaded again, so the window
 *   comes back instead of staying blank. A page that keeps dying is left alone, so it never loops.
 */

/** How many reloads a page gets inside one window of time before Paroh stops trying. */
const MAX_RELOADS = 3;
const WINDOW_MS = 60_000;

/** Whether a page that just died should be loaded again. Pure, so it can be tested. */
export function shouldReload(reason: RenderProcessGoneDetails['reason'], recent: readonly number[], now: number): boolean {
  // "clean-exit" and "killed" are the page or the system closing it on purpose (e.g. the window closing).
  if (reason === 'clean-exit' || reason === 'killed') return false;
  return recent.filter((t) => now - t < WINDOW_MS).length < MAX_RELOADS;
}

const reloads = new Map<number, number[]>();

function onRenderGone(contents: WebContents, details: RenderProcessGoneDetails): void {
  console.error(`A Paroh window stopped (${details.reason}, exit code ${details.exitCode}).`);
  if (contents.isDestroyed()) return;
  const now = Date.now();
  const recent = (reloads.get(contents.id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (!shouldReload(details.reason, recent, now)) return;
  reloads.set(contents.id, [...recent, now]);
  // A short pause, so a page that dies straight away doesn't spin.
  setTimeout(() => {
    if (!contents.isDestroyed()) contents.reload();
  }, 500);
}

/**
 * For a window's will-navigate: the app window never leaves its own page, but the page may load itself again
 * (the Reload button on the "Something went wrong" card), so a navigation to the same address is let through.
 */
export function keepPage(contents: WebContents, event: { preventDefault: () => void }, url: string): void {
  const current = contents.isDestroyed() ? '' : contents.getURL();
  if (!current || stripHash(url) !== stripHash(current)) event.preventDefault();
}

const stripHash = (url: string) => url.split('#')[0];

let installed = false;

/** Call once, as early as possible in the main process. */
export function installCrashGuard(): void {
  if (installed) return;
  installed = true;
  process.on('uncaughtException', (error) => {
    console.error('Paroh caught an error that would have closed it:', error);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('Paroh caught a failed step nobody waited for:', reason);
  });
  app.on('render-process-gone', (_e, contents, details) => onRenderGone(contents, details));
  app.on('child-process-gone', (_e, details) => {
    console.error(`A Paroh helper process stopped (${details.type}, ${details.reason}, exit code ${details.exitCode}).`);
  });
  app.on('web-contents-created', (_e, contents) => {
    const id = contents.id;
    contents.on('destroyed', () => reloads.delete(id));
  });
}
