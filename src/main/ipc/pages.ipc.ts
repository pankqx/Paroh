import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-contract';
import type { Database } from '../../shared/types/Database';
import type { Page, PageInput } from '../../shared/types/Page';
import { err, ok, type Result } from '../../shared/types/Result';
import type { Backlink } from '../../shared/types/Search';
import { collectBacklinks, linkKeys } from '../pageLinks';
import type { DatabaseStore } from '../stores/DatabaseStore';
import type { NoteStore } from '../stores/NoteStore';
import type { PageStore } from '../stores/PageStore';

export interface PageStores {
  pages: PageStore;
  databases: DatabaseStore;
  notes: NoteStore;
}

/** Pages and databases. Backlinks also read notes and the journal index (`entries` is null before a vault is open). */
export function registerPagesIpc(stores: () => PageStores, entriesLinkingTo: (keys: string[]) => Result<Backlink[]> | null): void {
  const s = stores;
  const id = (v: unknown) => String(v ?? '');
  ipcMain.handle(IPC.pagesList, () => s().pages.list());
  ipcMain.handle(IPC.pagesLoad, (_e, pid: string) => s().pages.load(id(pid)));
  ipcMain.handle(IPC.pagesCreate, (_e, input?: PageInput) => s().pages.create(input ?? {}));
  ipcMain.handle(IPC.pagesSave, (_e, page: Page) => s().pages.save(page));
  ipcMain.handle(IPC.pagesMove, (_e, pid: string, parent: string | null, index: number) => s().pages.move(id(pid), typeof parent === 'string' ? parent : null, Number.isFinite(index) ? Math.trunc(index) : 0));
  ipcMain.handle(IPC.pagesFavourite, (_e, pid: string, favourite: boolean) => s().pages.setFavourite(id(pid), favourite === true));
  ipcMain.handle(IPC.pagesSetFolder, (_e, pid: string, folder: string) => s().pages.setFolder(id(pid), String(folder ?? '')));
  ipcMain.handle(IPC.pagesTrash, (_e, pid: string) => s().pages.trash(id(pid)));
  ipcMain.handle(IPC.pagesRestore, (_e, pid: string) => s().pages.restore(id(pid)));
  ipcMain.handle(IPC.pagesRemove, (_e, pid: string) => s().pages.remove(id(pid)));
  ipcMain.handle(IPC.pagesDuplicate, (_e, pid: string, asTemplate: boolean) => s().pages.duplicate(id(pid), asTemplate === true));
  ipcMain.handle(IPC.pagesRestoreVersion, (_e, pid: string, at: string) => s().pages.restoreVersion(id(pid), String(at ?? '')));
  ipcMain.handle(IPC.pagesBacklinks, async (_e, pid: string) => {
    const pages = await s().pages.list();
    if (!pages.ok) return pages;
    const page = pages.value.find((p) => p.id === id(pid));
    if (!page) return err('That page does not exist');
    const notes = await s().notes.list();
    const entries = entriesLinkingTo(linkKeys(page));
    return ok(collectBacklinks(page, pages.value, notes.ok ? notes.value : [], entries?.ok ? entries.value : []));
  });

  ipcMain.handle(IPC.dbList, () => s().databases.list());
  ipcMain.handle(IPC.dbLoad, (_e, dbId: string) => s().databases.load(id(dbId)));
  ipcMain.handle(IPC.dbCreate, (_e, title?: string) => s().databases.create(typeof title === 'string' ? title : undefined));
  ipcMain.handle(IPC.dbSave, (_e, db: Database) => s().databases.save(db));
  ipcMain.handle(IPC.dbRemove, (_e, dbId: string) => s().databases.remove(id(dbId)));
}
