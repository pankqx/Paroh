import { BrowserWindow, Menu, Tray, app, ipcMain, nativeImage, screen } from 'electron';
import { keepPage } from './crashGuard';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { EVOLUTION_SOURCE_FILE, calendarFeed, evolutionSource } from '../shared/calendarFeed';
import { IPC, type UbuntuCalendarStatus } from '../shared/ipc-contract';
import type { PlanEvent } from '../shared/types/Planner';
import type { Task } from '../shared/types/Task';
import { attachContextMenu } from './contextMenu';
import { realHome } from './settings';
import { atomicWrite } from './vault/atomicWrite';
import { windowIcon } from './windowIcon';

/*
 * Paroh in Ubuntu's top bar: an icon beside Wi-Fi and the battery whose menu opens the Today panel (the
 * day's calendar and tasks, on the right of the screen), and Paroh's plans in Ubuntu's own calendar,
 * the clock menu, through an iCalendar file that GNOME reads.
 *
 * GNOME's clock menu belongs to GNOME: an app can't add to it, but GNOME shows any calendar its calendar
 * service knows, and that is what the file is for.
 */

export const TODAY_FLAG = '--today';
export const wantsToday = (argv: readonly string[]) => argv.includes(TODAY_FLAG);

let panel: BrowserWindow | null = null;
let tray: Tray | null = null;

export function openTodayPanel(preload: string, rendererUrl: string | undefined, rendererFile: string): void {
  if (panel && !panel.isDestroyed()) {
    if (panel.isVisible() && panel.isFocused()) return panel.hide();
    place(panel);
    panel.show();
    panel.focus();
    return;
  }
  panel = new BrowserWindow({
    width: 380,
    height: 640,
    title: 'Today — Paroh',
    ...windowIcon(),
    backgroundColor: '#F6F4EE',
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  place(panel);
  panel.once('ready-to-show', () => panel?.show());
  // Like the clock menu: it steps away when you click elsewhere.
  panel.on('blur', () => panel?.hide());
  const panelContents = panel.webContents;
  panelContents.on('will-navigate', (e, url) => keepPage(panelContents, e, url));
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachContextMenu(panel.webContents);
  panel.on('closed', () => {
    panel = null;
  });
  if (rendererUrl) void panel.loadURL(`${rendererUrl}#today-panel`);
  else void panel.loadFile(rendererFile, { hash: 'today-panel' });
}

/** Down the right edge of the screen the pointer is on, under the top bar. */
function place(win: BrowserWindow): void {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = 380;
  const height = Math.min(760, area.height - 16);
  win.setBounds({ x: Math.round(area.x + area.width - width - 8), y: Math.round(area.y + 8), width, height });
}

interface TrayActions {
  today: () => void;
  openMain: () => void;
  quickNote: () => void;
}

/** The icon in the top bar. On Ubuntu a click opens its menu; Today is the first line. */
export function showTray(on: boolean, actions: TrayActions): void {
  if (!on) {
    tray?.destroy();
    tray = null;
    return;
  }
  if (tray || process.platform !== 'linux') return;
  const file = windowIcon().icon;
  if (!file) return;
  try {
    tray = new Tray(nativeImage.createFromPath(file).resize({ width: 22, height: 22 }));
  } catch {
    tray = null;
    return;
  }
  tray.setToolTip('Paroh');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Today: calendar and tasks', click: actions.today },
      { label: 'Open Paroh', click: actions.openMain },
      { label: 'Quick note', click: actions.quickNote },
      { type: 'separator' },
      { label: 'Quit Paroh', click: () => app.quit() },
    ]),
  );
  // Some desktops send a plain click instead of opening the menu.
  tray.on('click', actions.today);
}

/* Ubuntu's calendar ------------------------------------------------------ */

export const feedPath = (vaultRoot: string) => join(vaultRoot, '.paroh', 'calendar', 'paroh.ics');
const sourcePath = () => join(realHome(), '.config', 'evolution', 'sources', EVOLUTION_SOURCE_FILE);
/** Inside a Snap, Paroh can't write to ~/.config, so the person runs one command instead. */
const inSnap = () => Boolean(process.env.SNAP);

export async function writeFeed(vaultRoot: string, events: readonly PlanEvent[], tasks: readonly Task[]): Promise<void> {
  const file = feedPath(vaultRoot);
  await mkdir(dirname(file), { recursive: true });
  await atomicWrite(file, calendarFeed(events, tasks));
}

/** The command that does the same as Connect, for a Snap: it only writes one small file in ~/.config. */
export function connectCommand(vaultRoot: string): string {
  return `mkdir -p ~/.config/evolution/sources && cat > ~/.config/evolution/sources/${EVOLUTION_SOURCE_FILE} << 'EOF'\n${evolutionSource(feedPath(vaultRoot))}EOF`;
}

async function status(vaultRoot: string): Promise<UbuntuCalendarStatus> {
  if (inSnap()) return { connected: null, command: connectCommand(vaultRoot), feed: feedPath(vaultRoot) };
  const connected = await stat(sourcePath()).then(
    () => true,
    () => false,
  );
  return { connected, command: null, feed: feedPath(vaultRoot) };
}

export function registerTopBarIpc(vaultRoot: () => string, openToday: () => void, tray: (on: boolean) => void): void {
  ipcMain.handle(IPC.todayOpen, () => openToday());
  ipcMain.handle(IPC.todayClose, (e) => BrowserWindow.fromWebContents(e.sender)?.hide());
  ipcMain.handle(IPC.topBarSetTray, (_e, on: boolean) => tray(Boolean(on)));
  ipcMain.handle(IPC.ubuntuCalendarStatus, () => status(vaultRoot()));
  ipcMain.handle(IPC.ubuntuCalendarConnect, async () => {
    if (!inSnap()) {
      await mkdir(dirname(sourcePath()), { recursive: true });
      await writeFile(sourcePath(), evolutionSource(feedPath(vaultRoot())));
    }
    return status(vaultRoot());
  });
  ipcMain.handle(IPC.ubuntuCalendarDisconnect, async () => {
    if (!inSnap()) await rm(sourcePath(), { force: true });
    return status(vaultRoot());
  });
}
