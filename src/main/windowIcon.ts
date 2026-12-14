import { app } from 'electron';
import { join } from 'node:path';

/** The window icon on Linux, for docks that don't match the window to paroh.desktop. Windows and macOS take it from the app. */
export function windowIcon(): { icon?: string } {
  if (process.platform !== 'linux') return {};
  return { icon: app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build', 'icons', '512x512.png') };
}
