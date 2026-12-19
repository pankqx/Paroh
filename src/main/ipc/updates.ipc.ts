import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-contract';
import type { UpdateService } from '../updates';

/** Settings → Updates. Every call is safe to repeat; the service ignores ones that don't fit its state. */
export function registerUpdatesIpc(updates: UpdateService): void {
  ipcMain.handle(IPC.updatesStatus, () => updates.status());
  ipcMain.handle(IPC.updatesSetEnabled, (_e, on: unknown) => updates.setEnabled(on === true));
  ipcMain.handle(IPC.updatesSetAuto, (_e, on: unknown) => updates.setAuto(on === true));
  ipcMain.handle(IPC.updatesCheck, () => updates.check());
  ipcMain.handle(IPC.updatesDownload, () => updates.download());
  ipcMain.handle(IPC.updatesInstall, () => updates.install());
}
