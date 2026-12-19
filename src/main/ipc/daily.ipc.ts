import { writeFile } from 'node:fs/promises';
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { boardExportBytes, boardExportName, type BoardExportKind } from '../../shared/boardExport';
import { IPC, type HabitInput, type MoneyInput, type SubtaskChange, type TaskInput } from '../../shared/ipc-contract';
import type { LifeStoryInput } from '../../shared/types/LifeStory';
import { err, ok, type Result } from '../../shared/types/Result';
import { isMediaOwner } from '../../shared/media';
import { aiFeatureEnabled } from '../ai/aiFeatureEnabled';
import type { NudgeAction } from '../../shared/types/Task';
import type { AudioStore } from '../stores/AudioStore';
import type { HabitStore } from '../stores/HabitStore';
import type { Board } from '../../shared/types/Board';
import type { PlanEventInput, PlanGoalInput } from '../../shared/types/Planner';
import type { BoardStore } from '../stores/BoardStore';
import type { PlannerStore } from '../stores/PlannerStore';
import type { HorizonStore } from '../stores/HorizonStore';
import type { MediaStore } from '../stores/MediaStore';
import type { NoteStore } from '../stores/NoteStore';
import type { Note, NoteInput } from '../../shared/types/Note';
import type { TaskStore } from '../stores/TaskStore';
import type { MoneyStore } from '../stores/MoneyStore';
import type { SpendingStore } from '../stores/SpendingStore';
import type { LoanStore } from '../stores/LoanStore';
import type { SpendInput } from '../../shared/types/Spending';
import type { LoanInput, LoanPaymentInput } from '../../shared/types/Loan';
import type { DemoStore } from '../stores/DemoStore';

export interface DailyStores {
  habits: HabitStore;
  tasks: TaskStore;
  money: MoneyStore;
  spending: SpendingStore;
  loans: LoanStore;
  audio: AudioStore;
  horizons: HorizonStore;
  media: MediaStore;
  boards: BoardStore;
  planner: PlannerStore;
  notes: NoteStore;
  demo: DemoStore;
}

/** Habits, tasks, audio (feature-specifications.md §6–8) and Horizons (§10): the stores beside the entries. */
export function registerDailyIpc(stores: () => DailyStores, onNotesChanged: (senderId: number) => void = () => {}, onPlansChanged: () => void = () => {}): void {
  // Plans and dated tasks also live in Ubuntu's calendar file, which is written again after each change.
  const plans = <T>(p: Promise<T>): Promise<T> => p.then((r) => (onPlansChanged(), r));
  ipcMain.handle(IPC.habitsList, () => stores().habits.list());
  ipcMain.handle(IPC.habitsCreate, (_e, input: HabitInput) => stores().habits.create(input));
  ipcMain.handle(IPC.habitsUpdate, (_e, id: string, input: HabitInput) => stores().habits.update(id, input));
  ipcMain.handle(IPC.habitsSetArchived, (_e, id: string, archived: boolean) => stores().habits.setArchived(id, Boolean(archived)));
  ipcMain.handle(IPC.habitsToggleToday, (_e, id: string) => stores().habits.toggleToday(id));

  ipcMain.handle(IPC.horizonsList, () => stores().horizons.list());
  ipcMain.handle(IPC.horizonsSave, (_e, input: LifeStoryInput, id?: string) => stores().horizons.save(input, id ?? undefined));
  ipcMain.handle(IPC.horizonsRemove, (_e, id: string) => stores().horizons.remove(id));
  ipcMain.handle(IPC.horizonsAddArea, (_e, name: string) => stores().horizons.addArea(name));

  ipcMain.handle(IPC.tasksList, () => stores().tasks.list());
  ipcMain.handle(IPC.tasksCreate, (_e, input: TaskInput) => plans(stores().tasks.create(input)));
  ipcMain.handle(IPC.tasksUpdate, (_e, id: string, input: TaskInput) => plans(stores().tasks.update(id, input)));
  ipcMain.handle(IPC.tasksToggle, (_e, id: string) => plans(stores().tasks.toggle(id)));
  ipcMain.handle(IPC.tasksResolveNudge, (_e, id: string, action: NudgeAction, reflection?: string) => plans(stores().tasks.resolveNudge(id, action, reflection)));
  ipcMain.handle(IPC.tasksComment, (_e, id: string, text: string) => stores().tasks.comment(id, text));
  ipcMain.handle(IPC.tasksUncomment, (_e, id: string, commentId: string) => stores().tasks.uncomment(id, commentId));
  ipcMain.handle(IPC.tasksSubtask, (_e, id: string, change: SubtaskChange) => stores().tasks.subtask(id, change));
  ipcMain.handle(IPC.tasksRemove, (_e, id: string) => plans(stores().tasks.remove(id)));

  ipcMain.handle(IPC.moneyList, () => stores().money.list());
  ipcMain.handle(IPC.moneyCreate, (_e, input: MoneyInput) => stores().money.create(input));
  ipcMain.handle(IPC.moneyUpdate, (_e, id: string, input: MoneyInput) => stores().money.update(String(id ?? ''), input));
  ipcMain.handle(IPC.moneyToggle, (_e, id: string) => stores().money.toggle(String(id ?? '')));
  ipcMain.handle(IPC.moneyRemove, (_e, id: string) => stores().money.remove(String(id ?? '')));

  ipcMain.handle(IPC.spendingList, () => stores().spending.list());
  ipcMain.handle(IPC.spendingCreate, (_e, input: SpendInput) => stores().spending.create(input));
  ipcMain.handle(IPC.spendingUpdate, (_e, id: string, input: SpendInput) => stores().spending.update(String(id ?? ''), input));
  ipcMain.handle(IPC.spendingRemove, (_e, id: string) => stores().spending.remove(String(id ?? '')));
  ipcMain.handle(IPC.spendingSetBudget, (_e, amount: number | null) => stores().spending.setBudget(amount ?? null));

  ipcMain.handle(IPC.loansList, () => stores().loans.list());
  ipcMain.handle(IPC.loansCreate, (_e, input: LoanInput) => stores().loans.create(input));
  ipcMain.handle(IPC.loansUpdate, (_e, id: string, input: LoanInput) => stores().loans.update(String(id ?? ''), input));
  ipcMain.handle(IPC.loansRemove, (_e, id: string) => stores().loans.remove(String(id ?? '')));
  ipcMain.handle(IPC.loansSetClosed, (_e, id: string, closed: boolean) => stores().loans.setClosed(String(id ?? ''), Boolean(closed)));
  ipcMain.handle(IPC.loansAddPayment, (_e, id: string, input: LoanPaymentInput) => stores().loans.addPayment(String(id ?? ''), input));
  ipcMain.handle(IPC.loansRemovePayment, (_e, id: string, paymentId: string) => stores().loans.removePayment(String(id ?? ''), String(paymentId ?? '')));

  ipcMain.handle(IPC.plannerList, () => stores().planner.list());
  ipcMain.handle(IPC.plannerSaveEvent, (_e, input: PlanEventInput, id?: string) => plans(stores().planner.saveEvent(input, id ?? undefined)));
  ipcMain.handle(IPC.plannerRemoveEvent, (_e, id: string) => plans(stores().planner.removeEvent(String(id ?? ''))));
  ipcMain.handle(IPC.plannerSaveGoal, (_e, input: PlanGoalInput, id?: string) => stores().planner.saveGoal(input, id ?? undefined));
  ipcMain.handle(IPC.plannerRemoveGoal, (_e, id: string) => stores().planner.removeGoal(String(id ?? '')));
  ipcMain.handle(IPC.boardsList, () => stores().boards.list());
  ipcMain.handle(IPC.boardsLoad, (_e, id: string) => stores().boards.load(String(id ?? '')));
  ipcMain.handle(IPC.boardsCreate, (_e, title: string) => stores().boards.create(String(title ?? '')));
  ipcMain.handle(IPC.boardsSave, (_e, board: Board) => stores().boards.save(board));
  ipcMain.handle(IPC.boardsRemove, (_e, id: string) => stores().boards.remove(String(id ?? '')));
  ipcMain.handle(IPC.boardsExport, async (event, title: string, kind: BoardExportKind, data: string): Promise<Result<{ path: string } | null>> => {
    const bytes = boardExportBytes(kind, data);
    if (!bytes.ok) return bytes;
    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const options = { title: 'Export the board', defaultPath: boardExportName(String(title ?? ''), kind), filters: [kind === 'png' ? { name: 'PNG picture', extensions: ['png'] } : { name: 'SVG drawing', extensions: ['svg'] }] };
    const choice = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (choice.canceled || !choice.filePath) return ok(null);
    try {
      await writeFile(choice.filePath, bytes.value);
      return ok({ path: choice.filePath });
    } catch (e) {
      return err(`The board was not saved: ${(e as Error).message}`);
    }
  });
  ipcMain.handle(IPC.notesList, () => stores().notes.list());
  ipcMain.handle(IPC.notesLoad, (_e, id: string) => stores().notes.load(String(id ?? '')));
  // Other windows (the main window and the quick note) hear about every change, so their lists stay true.
  const tell = <T>(e: IpcMainInvokeEvent, r: Result<T>): Result<T> => {
    if (r.ok) onNotesChanged(e.sender.id);
    return r;
  };
  ipcMain.handle(IPC.notesCreate, async (e, input?: NoteInput) => tell(e, await stores().notes.create(input ?? {})));
  ipcMain.handle(IPC.notesSave, async (e, note: Note) => tell(e, await stores().notes.save(note)));
  ipcMain.handle(IPC.notesRemove, async (e, id: string) => tell(e, await stores().notes.remove(String(id ?? ''))));
  ipcMain.handle(IPC.notesFolders, () => stores().notes.folders());
  ipcMain.handle(IPC.notesAddFolder, async (e, path: string) => tell(e, await stores().notes.addFolder(String(path ?? ''))));
  ipcMain.handle(IPC.notesRenameFolder, async (e, from: string, to: string) => tell(e, await stores().notes.renameFolder(String(from ?? ''), String(to ?? ''))));
  ipcMain.handle(IPC.notesRemoveFolder, async (e, path: string) => tell(e, await stores().notes.removeFolder(String(path ?? ''))));
  ipcMain.handle(IPC.notesMove, async (e, id: string, folder: string) => tell(e, await stores().notes.move(String(id ?? ''), String(folder ?? ''))));
  ipcMain.handle(IPC.demoStatus, () => stores().demo.status());
  // Adding or removing the demo changes notes, so other windows reload their lists.
  ipcMain.handle(IPC.demoSetOn, async (e, on: boolean) => tell(e, await stores().demo.setOn(Boolean(on))));
  ipcMain.handle(IPC.mediaSave, (_e, fileName: string, bytes: Uint8Array, owner?: unknown) => (owner == null ? stores().media.save(String(fileName ?? ''), bytes) : isMediaOwner(owner) ? stores().media.save(String(fileName ?? ''), bytes, owner) : err('That is not somewhere Paroh can keep a file.')));
  ipcMain.handle(IPC.mediaRead, (_e, path: string) => stores().media.read(String(path ?? '')));
  ipcMain.handle(IPC.audioBegin, () => stores().audio.begin());
  ipcMain.handle(IPC.audioAppend, (_e, id: string, chunk: Uint8Array) => stores().audio.append(id, chunk));
  ipcMain.handle(IPC.audioFinish, (_e, id: string, seconds: number) => stores().audio.finish(id, Number(seconds) || 0));
  ipcMain.handle(IPC.audioList, () => stores().audio.list());
  ipcMain.handle(IPC.audioRead, (_e, id: string) => stores().audio.read(id));
  ipcMain.handle(IPC.audioRename, (_e, id: string, title: string) => stores().audio.rename(id, String(title ?? '')));
  ipcMain.handle(IPC.audioRemove, (_e, id: string) => stores().audio.remove(String(id ?? '')));
  ipcMain.handle(IPC.audioRestore, (_e, id: string) => stores().audio.restore(String(id ?? '')));
  ipcMain.handle(IPC.audioSetTranscript, async (_e, id: string, text: string) => {
    const clean = String(text ?? '');
    // Removing a transcript is always allowed; adding one only while transcription is switched on.
    if (clean.trim() && !(await aiFeatureEnabled('transcription'))) return err('Transcription is switched off in Settings.');
    return stores().audio.setTranscript(id, clean);
  });
}
