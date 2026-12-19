import type { UpdateStatus } from '../shared/updates';
import type { AskEvent, IndexStatus } from '../shared/localAi';
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type ParohApi, type VaultChange, type WindowState } from '../shared/ipc-contract';
import type { SpeechModelStatus } from '../shared/speechModel';

// The renderer's only door to the vault: explicit methods, no generic invoke (docs/api.md).
const api: ParohApi = {
  platform: 'desktop',
  window: {
    state: () => ipcRenderer.invoke(IPC.windowState),
    minimize: () => ipcRenderer.invoke(IPC.windowMinimize),
    toggleMaximize: () => ipcRenderer.invoke(IPC.windowToggleMaximize),
    close: () => ipcRenderer.invoke(IPC.windowClose),
    onChanged: (listener) => {
      const handler = (_e: IpcRendererEvent, state: WindowState) => listener(state);
      ipcRenderer.on(IPC.windowChanged, handler);
      return () => ipcRenderer.removeListener(IPC.windowChanged, handler);
    },
  },
  entries: {
    save: (entry) => ipcRenderer.invoke(IPC.entriesSave, entry),
    load: (date) => ipcRenderer.invoke(IPC.entriesLoad, date),
    delete: (date) => ipcRenderer.invoke(IPC.entriesDelete, date),
    list: (range) => ipcRenderer.invoke(IPC.entriesList, range),
    backlinks: (date) => ipcRenderer.invoke(IPC.entriesBacklinks, date),
    resolveLink: (target) => ipcRenderer.invoke(IPC.entriesResolveLink, target),
  },
  search: {
    query: (text, filters) => ipcRenderer.invoke(IPC.searchQuery, text, filters),
    tags: () => ipcRenderer.invoke(IPC.searchTags),
    rebuildIndex: () => ipcRenderer.invoke(IPC.searchRebuildIndex),
  },
  demo: {
    status: () => ipcRenderer.invoke(IPC.demoStatus),
    setOn: (on) => ipcRenderer.invoke(IPC.demoSetOn, on),
  },
  habits: {
    list: () => ipcRenderer.invoke(IPC.habitsList),
    create: (input) => ipcRenderer.invoke(IPC.habitsCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.habitsUpdate, id, input),
    setArchived: (id, archived) => ipcRenderer.invoke(IPC.habitsSetArchived, id, archived),
    toggleToday: (id) => ipcRenderer.invoke(IPC.habitsToggleToday, id),
    history: () => ipcRenderer.invoke(IPC.habitsHistory),
  },
  tasks: {
    list: () => ipcRenderer.invoke(IPC.tasksList),
    create: (input) => ipcRenderer.invoke(IPC.tasksCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.tasksUpdate, id, input),
    toggle: (id) => ipcRenderer.invoke(IPC.tasksToggle, id),
    resolveNudge: (id, action, reflection) => ipcRenderer.invoke(IPC.tasksResolveNudge, id, action, reflection),
    comment: (id, text) => ipcRenderer.invoke(IPC.tasksComment, id, text),
    uncomment: (id, commentId) => ipcRenderer.invoke(IPC.tasksUncomment, id, commentId),
    subtask: (id, change) => ipcRenderer.invoke(IPC.tasksSubtask, id, change),
    remove: (id) => ipcRenderer.invoke(IPC.tasksRemove, id),
  },
  money: {
    list: () => ipcRenderer.invoke(IPC.moneyList),
    create: (input) => ipcRenderer.invoke(IPC.moneyCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.moneyUpdate, id, input),
    toggle: (id) => ipcRenderer.invoke(IPC.moneyToggle, id),
    remove: (id) => ipcRenderer.invoke(IPC.moneyRemove, id),
  },
  spending: {
    list: () => ipcRenderer.invoke(IPC.spendingList),
    create: (input) => ipcRenderer.invoke(IPC.spendingCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.spendingUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.spendingRemove, id),
    setBudget: (amount) => ipcRenderer.invoke(IPC.spendingSetBudget, amount),
  },
  loans: {
    list: () => ipcRenderer.invoke(IPC.loansList),
    create: (input) => ipcRenderer.invoke(IPC.loansCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.loansUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.loansRemove, id),
    setClosed: (id, closed) => ipcRenderer.invoke(IPC.loansSetClosed, id, closed),
    addPayment: (id, input) => ipcRenderer.invoke(IPC.loansAddPayment, id, input),
    removePayment: (id, paymentId) => ipcRenderer.invoke(IPC.loansRemovePayment, id, paymentId),
  },
  audio: {
    begin: () => ipcRenderer.invoke(IPC.audioBegin),
    append: (id, chunk) => ipcRenderer.invoke(IPC.audioAppend, id, chunk),
    finish: (id, durationSeconds) => ipcRenderer.invoke(IPC.audioFinish, id, durationSeconds),
    list: () => ipcRenderer.invoke(IPC.audioList),
    read: (id) => ipcRenderer.invoke(IPC.audioRead, id),
    rename: (id, title) => ipcRenderer.invoke(IPC.audioRename, id, title),
    setTranscript: (id, text) => ipcRenderer.invoke(IPC.audioSetTranscript, id, text),
    remove: (id) => ipcRenderer.invoke(IPC.audioRemove, id),
    restore: (id) => ipcRenderer.invoke(IPC.audioRestore, id),
  },
  media: {
    save: (fileName, bytes, owner) => ipcRenderer.invoke(IPC.mediaSave, fileName, bytes, owner),
    read: (path) => ipcRenderer.invoke(IPC.mediaRead, path),
  },
  prompts: {
    history: () => ipcRenderer.invoke(IPC.promptsHistory),
  },
  chapters: {
    month: (month) => ipcRenderer.invoke(IPC.chaptersMonth, month),
  },
  planner: {
    list: () => ipcRenderer.invoke(IPC.plannerList),
    saveEvent: (input, id) => ipcRenderer.invoke(IPC.plannerSaveEvent, input, id),
    removeEvent: (id) => ipcRenderer.invoke(IPC.plannerRemoveEvent, id),
    saveGoal: (input, id) => ipcRenderer.invoke(IPC.plannerSaveGoal, input, id),
    removeGoal: (id) => ipcRenderer.invoke(IPC.plannerRemoveGoal, id),
  },
  boards: {
    list: () => ipcRenderer.invoke(IPC.boardsList),
    load: (id) => ipcRenderer.invoke(IPC.boardsLoad, id),
    create: (title) => ipcRenderer.invoke(IPC.boardsCreate, title),
    save: (board) => ipcRenderer.invoke(IPC.boardsSave, board),
    remove: (id) => ipcRenderer.invoke(IPC.boardsRemove, id),
    exportFile: (title, kind, data) => ipcRenderer.invoke(IPC.boardsExport, title, kind, data),
  },
  notes: {
    list: () => ipcRenderer.invoke(IPC.notesList),
    load: (id) => ipcRenderer.invoke(IPC.notesLoad, id),
    create: (input) => ipcRenderer.invoke(IPC.notesCreate, input),
    save: (note) => ipcRenderer.invoke(IPC.notesSave, note),
    remove: (id) => ipcRenderer.invoke(IPC.notesRemove, id),
    folders: () => ipcRenderer.invoke(IPC.notesFolders),
    addFolder: (path) => ipcRenderer.invoke(IPC.notesAddFolder, path),
    renameFolder: (from, to) => ipcRenderer.invoke(IPC.notesRenameFolder, from, to),
    removeFolder: (path) => ipcRenderer.invoke(IPC.notesRemoveFolder, path),
    move: (id, folder) => ipcRenderer.invoke(IPC.notesMove, id, folder),
    onChanged: (listener) => {
      const handler = () => listener();
      ipcRenderer.on(IPC.notesChanged, handler);
      return () => ipcRenderer.removeListener(IPC.notesChanged, handler);
    },
  },
  pages: {
    list: () => ipcRenderer.invoke(IPC.pagesList),
    load: (id) => ipcRenderer.invoke(IPC.pagesLoad, id),
    create: (input) => ipcRenderer.invoke(IPC.pagesCreate, input),
    save: (page) => ipcRenderer.invoke(IPC.pagesSave, page),
    move: (id, parent, index) => ipcRenderer.invoke(IPC.pagesMove, id, parent, index),
    setFavourite: (id, favourite) => ipcRenderer.invoke(IPC.pagesFavourite, id, favourite),
    setFolder: (id, folder) => ipcRenderer.invoke(IPC.pagesSetFolder, id, folder),
    trash: (id) => ipcRenderer.invoke(IPC.pagesTrash, id),
    restore: (id) => ipcRenderer.invoke(IPC.pagesRestore, id),
    remove: (id) => ipcRenderer.invoke(IPC.pagesRemove, id),
    duplicate: (id, asTemplate) => ipcRenderer.invoke(IPC.pagesDuplicate, id, asTemplate === true),
    restoreVersion: (id, at) => ipcRenderer.invoke(IPC.pagesRestoreVersion, id, at),
    backlinks: (id) => ipcRenderer.invoke(IPC.pagesBacklinks, id),
  },
  databases: {
    list: () => ipcRenderer.invoke(IPC.dbList),
    load: (id) => ipcRenderer.invoke(IPC.dbLoad, id),
    create: (title) => ipcRenderer.invoke(IPC.dbCreate, title),
    save: (db) => ipcRenderer.invoke(IPC.dbSave, db),
    remove: (id) => ipcRenderer.invoke(IPC.dbRemove, id),
  },
  quickNote: {
    open: () => ipcRenderer.invoke(IPC.quickNoteOpen),
    close: () => ipcRenderer.invoke(IPC.quickNoteClose),
    status: () => ipcRenderer.invoke(IPC.quickNoteStatus),
  },
  topBar: {
    openToday: () => ipcRenderer.invoke(IPC.todayOpen),
    closeToday: () => ipcRenderer.invoke(IPC.todayClose),
    setTray: (on) => ipcRenderer.invoke(IPC.topBarSetTray, on),
    calendarStatus: () => ipcRenderer.invoke(IPC.ubuntuCalendarStatus),
    connectCalendar: () => ipcRenderer.invoke(IPC.ubuntuCalendarConnect),
    disconnectCalendar: () => ipcRenderer.invoke(IPC.ubuntuCalendarDisconnect),
  },
  horizons: {
    list: () => ipcRenderer.invoke(IPC.horizonsList),
    save: (input, id) => ipcRenderer.invoke(IPC.horizonsSave, input, id),
    remove: (id) => ipcRenderer.invoke(IPC.horizonsRemove, id),
    addArea: (name) => ipcRenderer.invoke(IPC.horizonsAddArea, name),
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    setAiFeature: (id, on) => ipcRenderer.invoke(IPC.settingsSetAiFeature, id, on),
    setReminder: (time) => ipcRenderer.invoke(IPC.settingsSetReminder, time),
    completeOnboarding: () => ipcRenderer.invoke(IPC.settingsCompleteOnboarding),
  },
  updates: {
    status: () => ipcRenderer.invoke(IPC.updatesStatus),
    setEnabled: (on) => ipcRenderer.invoke(IPC.updatesSetEnabled, on),
    setAuto: (on) => ipcRenderer.invoke(IPC.updatesSetAuto, on),
    check: () => ipcRenderer.invoke(IPC.updatesCheck),
    download: () => ipcRenderer.invoke(IPC.updatesDownload),
    install: () => ipcRenderer.invoke(IPC.updatesInstall),
    onChanged: (listener) => {
      const handler = (_e: IpcRendererEvent, status: UpdateStatus) => listener(status);
      ipcRenderer.on(IPC.updatesChanged, handler);
      return () => ipcRenderer.removeListener(IPC.updatesChanged, handler);
    },
  },
  ai: {
    setApiKey: (key) => ipcRenderer.invoke(IPC.aiSetApiKey, key),
    note: {
      generate: (month) => ipcRenderer.invoke(IPC.aiNoteGenerate, month),
      cancel: () => ipcRenderer.invoke(IPC.aiNoteCancel),
      load: (month) => ipcRenderer.invoke(IPC.aiNoteLoad, month),
      save: (draft) => ipcRenderer.invoke(IPC.aiNoteSave, draft),
      remove: (month) => ipcRenderer.invoke(IPC.aiNoteRemove, month),
    },
    model: {
      status: () => ipcRenderer.invoke(IPC.aiModelStatus),
      download: () => ipcRenderer.invoke(IPC.aiModelDownload),
      remove: () => ipcRenderer.invoke(IPC.aiModelRemove),
      onChanged: (listener) => {
        const handler = (_e: IpcRendererEvent, status: SpeechModelStatus) => listener(status);
        ipcRenderer.on(IPC.aiModelChanged, handler);
        return () => ipcRenderer.removeListener(IPC.aiModelChanged, handler);
      },
    },
    voice: {
      status: () => ipcRenderer.invoke(IPC.aiVoiceStatus),
      download: () => ipcRenderer.invoke(IPC.aiVoiceDownload),
      remove: () => ipcRenderer.invoke(IPC.aiVoiceRemove),
      onChanged: (listener) => {
        const handler = (_e: IpcRendererEvent, status: SpeechModelStatus) => listener(status);
        ipcRenderer.on(IPC.aiVoiceChanged, handler);
        return () => ipcRenderer.removeListener(IPC.aiVoiceChanged, handler);
      },
    },
  },
  localAi: {
    status: (model) => ipcRenderer.invoke(IPC.localAiStatus, model ?? null),
    run: (tool, input, tone, model) => ipcRenderer.invoke(IPC.localAiRun, tool, input, tone, model ?? null),
    cancel: () => ipcRenderer.invoke(IPC.localAiCancel),
    models: () => ipcRenderer.invoke(IPC.localAiModels),
    setModel: (role, name) => ipcRenderer.invoke(IPC.localAiSetModel, role, name),
    index: {
      status: () => ipcRenderer.invoke(IPC.localAiIndexStatus),
      refresh: () => ipcRenderer.invoke(IPC.localAiIndexRefresh),
      forget: () => ipcRenderer.invoke(IPC.localAiIndexForget),
      onChanged: (listener) => {
        const handler = (_e: IpcRendererEvent, status: IndexStatus) => listener(status);
        ipcRenderer.on(IPC.localAiIndexChanged, handler);
        return () => ipcRenderer.removeListener(IPC.localAiIndexChanged, handler);
      },
    },
    search: (query, limit) => ipcRenderer.invoke(IPC.localAiSearch, query, limit ?? 12),
    ask: (question, history) => ipcRenderer.invoke(IPC.localAiAsk, question, history ?? []),
    summariseWeek: () => ipcRenderer.invoke(IPC.localAiWeek),
    stop: (askId) => ipcRenderer.invoke(IPC.localAiStop, askId ?? null),
    onAsk: (listener) => {
      const handler = (_e: IpcRendererEvent, event: AskEvent) => listener(event);
      ipcRenderer.on(IPC.localAiAskEvent, handler);
      return () => ipcRenderer.removeListener(IPC.localAiAskEvent, handler);
    },
    code: {
      explain: (code, language) => ipcRenderer.invoke(IPC.localAiCodeExplain, code, language),
      fix: (code, language) => ipcRenderer.invoke(IPC.localAiCodeFix, code, language),
      suggest: (before, after, language) => ipcRenderer.invoke(IPC.localAiCodeSuggest, before, after, language),
    },
    mindMap: (idea) => ipcRenderer.invoke(IPC.localAiMindMap, idea),
  },
  vault: {
    info: () => ipcRenderer.invoke(IPC.vaultInfo),
    choose: () => ipcRenderer.invoke(IPC.vaultChoose),
    confirmChoice: () => ipcRenderer.invoke(IPC.vaultConfirmChoice),
    reveal: () => ipcRenderer.invoke(IPC.vaultReveal),
    export: () => ipcRenderer.invoke(IPC.vaultExport),
    import: () => ipcRenderer.invoke(IPC.vaultImport),
    onExportProgress: (listener) => {
      const handler = (_e: IpcRendererEvent, p: { done: number; total: number }) => listener(p);
      ipcRenderer.on(IPC.vaultExportProgress, handler);
      return () => ipcRenderer.removeListener(IPC.vaultExportProgress, handler);
    },
    onChanged: (listener) => {
      const handler = (_e: IpcRendererEvent, change: VaultChange) => listener(change);
      ipcRenderer.on(IPC.vaultChanged, handler);
      return () => ipcRenderer.removeListener(IPC.vaultChanged, handler);
    },
  },
};

contextBridge.exposeInMainWorld('paroh', api);
