import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * Only Paroh's own pages may talk to the main process (docs/security.md, IPC sender check).
 *
 * Every window already loads only Paroh's page and can't navigate away or open frames, so this is a second lock:
 * if a page from anywhere else ever ended up in a Paroh window, its requests to read or write the vault would be
 * refused instead of answered.
 */

/** Whether a page address is Paroh's own page: the built app's index.html, or the dev server while developing. */
export function isOwnPage(url: string | undefined, rendererFile: string, devUrl?: string, platform: NodeJS.Platform = process.platform): boolean {
  if (!url) return false;
  let page: URL;
  try {
    page = new URL(url);
  } catch {
    return false;
  }
  if (devUrl) {
    try {
      if (page.origin === new URL(devUrl).origin) return true;
    } catch {
      // A broken dev address is no reason to trust anything.
    }
  }
  if (page.protocol !== 'file:') return false;
  // The quick note and the Today panel load the same file with a #hash; fileURLToPath drops it (and any ?query).
  let path: string;
  try {
    path = fileURLToPath(page);
  } catch {
    return false;
  }
  const want = resolve(rendererFile);
  // Windows paths ignore case (C:\ and c:\ are the same file).
  return platform === 'win32' ? path.toLowerCase() === want.toLowerCase() : path === want;
}

/** The address of the frame that sent an IPC request, or undefined when that frame is gone. */
function senderUrl(event: IpcMainInvokeEvent): string | undefined {
  try {
    return event.senderFrame?.url;
  } catch {
    return undefined;
  }
}

let installed = false;

/**
 * Makes every `ipcMain.handle` registered after this call check its sender first. Call it once, before any handler
 * is registered. A request from any other page is refused with an error, and its handler never runs.
 */
export function guardIpc(rendererFile: string, devUrl?: string): void {
  if (installed) return;
  installed = true;
  const handle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (channel, listener) =>
    handle(channel, (event, ...args) => {
      if (!isOwnPage(senderUrl(event), rendererFile, devUrl)) {
        console.error(`Paroh refused a request (${channel}) from a page that is not its own.`);
        throw new Error('Refused: not a Paroh page');
      }
      return listener(event, ...args);
    });
}
