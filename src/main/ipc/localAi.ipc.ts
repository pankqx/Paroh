import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc-contract';
import { isModelRole, type AskTurn } from '../../shared/localAi';
import { err } from '../../shared/types/Result';
import type { LocalAiHub } from '../ai/LocalAiHub';

const str = (x: unknown) => (typeof x === 'string' ? x : '');

/** Ask Paroh, search by meaning, code help and mind maps. Every handler checks its switch inside the hub. */
export function registerLocalAiIpc(hub: LocalAiHub): void {
  ipcMain.handle(IPC.localAiModels, () => hub.models());
  ipcMain.handle(IPC.localAiSetModel, (_e, role: unknown, name: unknown) => {
    if (!isModelRole(role)) return err('That is not one of the model jobs.');
    if (name !== null && (typeof name !== 'string' || !/^[\w.:/-]{1,120}$/.test(name))) return err('That is not a model name.');
    return hub.setModel(role, name);
  });
  ipcMain.handle(IPC.localAiIndexStatus, () => hub.indexStatus());
  ipcMain.handle(IPC.localAiIndexRefresh, () => hub.refreshIndex());
  ipcMain.handle(IPC.localAiIndexForget, () => hub.forgetIndex());
  ipcMain.handle(IPC.localAiSearch, (_e, query: unknown, limit: unknown) => hub.search(str(query), typeof limit === 'number' ? limit : 12));
  ipcMain.handle(IPC.localAiAsk, (_e, question: unknown, history: unknown) => hub.ask(str(question), Array.isArray(history) ? (history as AskTurn[]) : []));
  ipcMain.handle(IPC.localAiWeek, () => hub.summariseWeek());
  ipcMain.handle(IPC.localAiStop, (_e, askId: unknown) => hub.cancel(typeof askId === 'string' ? askId : undefined));
  ipcMain.handle(IPC.localAiCodeExplain, (_e, code: unknown, language: unknown) => hub.explainCode(str(code), str(language)));
  ipcMain.handle(IPC.localAiCodeFix, (_e, code: unknown, language: unknown) => hub.fixCode(str(code), str(language)));
  ipcMain.handle(IPC.localAiCodeSuggest, (_e, before: unknown, after: unknown, language: unknown) => hub.suggestCode(str(before), str(after), str(language)));
  ipcMain.handle(IPC.localAiMindMap, (_e, idea: unknown) => hub.mindMap(str(idea)));
}
