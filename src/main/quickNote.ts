import { BrowserWindow, globalShortcut, ipcMain, screen } from 'electron';
import { keepPage } from './crashGuard';
import { IPC } from '../shared/ipc-contract';
import { windowIcon } from './windowIcon';
import { attachContextMenu } from './contextMenu';

/**
 * The floating quick note: Ctrl+Alt+N from anywhere on the desktop, or `paroh --quick-note` (which
 * works as a custom shortcut in Ubuntu's keyboard settings, including on Wayland, and when Paroh is not
 * open yet). The window saves straight into the Notepad.
 */
export const QUICK_NOTE_ACCELERATOR = 'Control+Alt+N';
export const QUICK_NOTE_FLAG = '--quick-note';

let quick: BrowserWindow | null = null;
let shortcut = false;

export function wantsQuickNote(argv: readonly string[]): boolean {
  return argv.includes(QUICK_NOTE_FLAG);
}

export function openQuickNote(preload: string, rendererUrl: string | undefined, rendererFile: string): void {
  if (quick && !quick.isDestroyed()) {
    if (quick.isMinimized()) quick.restore();
    quick.show();
    quick.focus();
    return;
  }
  const area = screen.getPrimaryDisplay().workArea;
  const width = 460;
  const height = 420;
  quick = new BrowserWindow({
    width,
    height,
    minWidth: 360,
    minHeight: 300,
    x: Math.round(area.x + area.width - width - 32),
    y: Math.round(area.y + 48),
    title: 'Quick note — Paroh',
    ...windowIcon(),
    backgroundColor: '#0F3B2D',
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  quick.once('ready-to-show', () => quick?.show());
  const quickContents = quick.webContents;
  quickContents.on('will-navigate', (e, url) => keepPage(quickContents, e, url));
  quick.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachContextMenu(quick.webContents);
  quick.on('closed', () => {
    quick = null;
  });
  if (rendererUrl) void quick.loadURL(`${rendererUrl}#quick-note`);
  else void quick.loadFile(rendererFile, { hash: 'quick-note' });
}

/** Claims Ctrl+Alt+N for the whole desktop where the system allows it. */
export function registerQuickNote(open: () => void): void {
  try {
    shortcut = globalShortcut.register(QUICK_NOTE_ACCELERATOR, open);
  } catch {
    shortcut = false;
  }
  ipcMain.handle(IPC.quickNoteOpen, () => open());
  ipcMain.handle(IPC.quickNoteClose, (e) => BrowserWindow.fromWebContents(e.sender)?.close());
  ipcMain.handle(IPC.quickNoteStatus, () => ({ shortcut }));
}

export function unregisterQuickNote(): void {
  globalShortcut.unregisterAll();
}

/** Tells every other window that the notes changed, so their lists refresh. */
export function broadcastNotesChanged(senderId: number): void {
  for (const win of BrowserWindow.getAllWindows()) if (win.webContents.id !== senderId) win.webContents.send(IPC.notesChanged);
}
