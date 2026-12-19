import { BrowserWindow, ipcMain, type BrowserWindowConstructorOptions } from 'electron';
import { IPC, type WindowState } from '../shared/ipc-contract';

/*
 * Paroh draws its own window buttons (red close, yellow minimise, green maximise) on Linux and Windows.
 *
 * Why: on Ubuntu under Wayland, and inside the snap, Electron often shows the window with no title bar at all,
 * so there was no way to close, minimise or maximise it. A frameless window with our own buttons looks the
 * same everywhere. macOS keeps its own traffic lights, set into the page.
 */
export function frameOptions(platform: NodeJS.Platform = process.platform): BrowserWindowConstructorOptions {
  if (platform === 'darwin') return { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 } };
  return { frame: false };
}

export function windowState(win: BrowserWindow): WindowState {
  return { maximized: win.isMaximized(), fullScreen: win.isFullScreen(), focused: win.isFocused(), ownButtons: process.platform !== 'darwin' };
}

/** Tells the page when the window is maximised, restored, focused or blurred, so the buttons can follow. */
export function watchWindowState(win: BrowserWindow): void {
  const send = () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send(IPC.windowChanged, windowState(win));
  };
  for (const event of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'focus', 'blur', 'restore'] as const) win.on(event as 'focus', send);
}

export function registerWindowIpc(): void {
  const from = (e: Electron.IpcMainInvokeEvent) => BrowserWindow.fromWebContents(e.sender);
  ipcMain.handle(IPC.windowState, (e) => {
    const win = from(e);
    return win ? windowState(win) : null;
  });
  ipcMain.handle(IPC.windowMinimize, (e) => from(e)?.minimize());
  ipcMain.handle(IPC.windowToggleMaximize, (e) => {
    const win = from(e);
    if (!win) return;
    if (win.isFullScreen()) win.setFullScreen(false);
    else if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle(IPC.windowClose, (e) => from(e)?.close());
}
