import type { MediaOwner } from './media';
import type { UpdateStatus } from './updates';
import type { SpeechModelStatus } from './speechModel';
import type { AudioLog } from './types/AudioLog';
import type { EditorsNote } from './types/EditorsNote';
import type { DateRange, Entry, EntrySummary } from './types/Entry';
import type { Habit, HabitColor, HabitDay, HabitFrequency } from './types/Habit';
import type { HorizonsData, LifeStory, LifeStoryInput } from './types/LifeStory';
import type { PromptLog } from './types/Prompt';
import type { Result } from './types/Result';
import type { Backlink, SearchFilters, SearchResult } from './types/Search';
import type { Board, BoardSummary } from './types/Board';
import type { BoardExportKind } from './boardExport';
import type { Note, NoteInput, NoteListItem } from './types/Note';
import type { Page, PageBacklink, PageInput, PageSummary } from './types/Page';
import type { Database, DatabaseSummary } from './types/Database';
import type { LocalAiStatus, ToolStyle, NoteToolId, NoteToolInput, NoteToolResult } from './noteTools';
import type { AskEvent, AskTurn, CodeFix, IndexStatus, MeaningHit, MindTree, ModelRole, ModelsView } from './localAi';
import type { PlanEvent, PlanEventInput, PlanGoal, PlanGoalInput, PlannerData } from './types/Planner';
import type { NudgeAction, Priority, Recurrence, Subtask, Task } from './types/Task';
import type { MoneyEntry, MoneyKind } from './types/Money';
import type { SpendEntry, SpendInput, SpendingData } from './types/Spending';
import type { Loan, LoanInput, LoanPaymentInput } from './types/Loan';

/** Channel names, `domain:action` per docs/coding-standards.md. */
export const IPC = {
  entriesSave: 'entries:save',
  entriesLoad: 'entries:load',
  entriesDelete: 'entries:delete',
  entriesList: 'entries:list',
  entriesBacklinks: 'entries:backlinks',
  entriesResolveLink: 'entries:resolveLink',
  searchQuery: 'search:query',
  searchTags: 'search:tags',
  searchRebuildIndex: 'search:rebuildIndex',
  habitsList: 'habits:list',
  habitsCreate: 'habits:create',
  habitsUpdate: 'habits:update',
  habitsSetArchived: 'habits:setArchived',
  habitsToggleToday: 'habits:toggleToday',
  habitsHistory: 'habits:history',
  tasksList: 'tasks:list',
  tasksCreate: 'tasks:create',
  tasksUpdate: 'tasks:update',
  tasksToggle: 'tasks:toggle',
  tasksResolveNudge: 'tasks:resolveNudge',
  tasksRemove: 'tasks:remove',
  tasksComment: 'tasks:comment',
  tasksUncomment: 'tasks:uncomment',
  tasksSubtask: 'tasks:subtask',
  moneyList: 'money:list',
  moneyCreate: 'money:create',
  moneyUpdate: 'money:update',
  moneyToggle: 'money:toggle',
  moneyRemove: 'money:remove',
  spendingList: 'spending:list',
  spendingCreate: 'spending:create',
  spendingUpdate: 'spending:update',
  spendingRemove: 'spending:remove',
  spendingSetBudget: 'spending:setBudget',
  loansList: 'loans:list',
  loansCreate: 'loans:create',
  loansUpdate: 'loans:update',
  loansRemove: 'loans:remove',
  loansSetClosed: 'loans:setClosed',
  loansAddPayment: 'loans:addPayment',
  loansRemovePayment: 'loans:removePayment',
  audioBegin: 'audio:begin',
  audioAppend: 'audio:append',
  audioFinish: 'audio:finish',
  audioList: 'audio:list',
  audioRead: 'audio:read',
  audioRename: 'audio:rename',
  audioSetTranscript: 'audio:setTranscript',
  audioRemove: 'audio:remove',
  audioRestore: 'audio:restore',
  mediaSave: 'media:save',
  mediaRead: 'media:read',
  promptsHistory: 'prompts:history',
  chaptersMonth: 'chapters:month',
  plannerList: 'planner:list',
  plannerSaveEvent: 'planner:saveEvent',
  plannerRemoveEvent: 'planner:removeEvent',
  plannerSaveGoal: 'planner:saveGoal',
  plannerRemoveGoal: 'planner:removeGoal',
  boardsList: 'boards:list',
  boardsLoad: 'boards:load',
  boardsCreate: 'boards:create',
  boardsSave: 'boards:save',
  boardsRemove: 'boards:remove',
  boardsExport: 'boards:export',
  notesList: 'notes:list',
  notesLoad: 'notes:load',
  notesCreate: 'notes:create',
  notesSave: 'notes:save',
  notesRemove: 'notes:remove',
  notesFolders: 'notes:folders',
  notesAddFolder: 'notes:addFolder',
  notesRenameFolder: 'notes:renameFolder',
  notesRemoveFolder: 'notes:removeFolder',
  notesMove: 'notes:move',
  demoStatus: 'demo:status',
  demoSetOn: 'demo:setOn',
  /** main → renderer: a note was added or changed in another window (the quick note). */
  notesChanged: 'notes:changed',
  quickNoteOpen: 'quickNote:open',
  pagesList: 'pages:list',
  pagesLoad: 'pages:load',
  pagesCreate: 'pages:create',
  pagesSave: 'pages:save',
  pagesMove: 'pages:move',
  pagesFavourite: 'pages:favourite',
  pagesSetFolder: 'pages:setFolder',
  pagesTrash: 'pages:trash',
  pagesRestore: 'pages:restore',
  pagesRemove: 'pages:remove',
  pagesDuplicate: 'pages:duplicate',
  pagesRestoreVersion: 'pages:restoreVersion',
  pagesBacklinks: 'pages:backlinks',
  dbList: 'databases:list',
  dbLoad: 'databases:load',
  dbCreate: 'databases:create',
  dbSave: 'databases:save',
  dbRemove: 'databases:remove',
  quickNoteClose: 'quickNote:close',
  quickNoteStatus: 'quickNote:status',
  todayOpen: 'today:open',
  todayClose: 'today:close',
  topBarSetTray: 'topBar:setTray',
  ubuntuCalendarStatus: 'ubuntuCalendar:status',
  ubuntuCalendarConnect: 'ubuntuCalendar:connect',
  ubuntuCalendarDisconnect: 'ubuntuCalendar:disconnect',
  horizonsList: 'horizons:list',
  horizonsSave: 'horizons:save',
  horizonsRemove: 'horizons:remove',
  horizonsAddArea: 'horizons:addArea',
  vaultInfo: 'vault:info',
  vaultChoose: 'vault:choose',
  vaultConfirmChoice: 'vault:confirmChoice',
  vaultReveal: 'vault:reveal',
  vaultExport: 'vault:export',
  vaultImport: 'vault:import',
  /** main → renderer: `{ done, total }` while an export runs. */
  vaultExportProgress: 'vault:exportProgress',
  settingsGet: 'settings:get',
  settingsSetAiFeature: 'settings:setAiFeature',
  settingsSetReminder: 'settings:setReminder',
  updatesStatus: 'updates:status',
  updatesSetEnabled: 'updates:setEnabled',
  updatesSetAuto: 'updates:setAuto',
  updatesCheck: 'updates:check',
  updatesDownload: 'updates:download',
  updatesInstall: 'updates:install',
  /** main → renderer: update checks, downloads and their results. */
  updatesChanged: 'updates:changed',
  windowState: 'window:state',
  windowMinimize: 'window:minimize',
  windowToggleMaximize: 'window:toggleMaximize',
  windowClose: 'window:close',
  /** main → renderer: the window was maximised, restored, focused or blurred. */
  windowChanged: 'window:changed',
  settingsCompleteOnboarding: 'settings:completeOnboarding',
  aiSetApiKey: 'ai:setApiKey',
  aiNoteGenerate: 'ai:noteGenerate',
  aiNoteCancel: 'ai:noteCancel',
  aiNoteLoad: 'ai:noteLoad',
  aiNoteSave: 'ai:noteSave',
  aiNoteRemove: 'ai:noteRemove',
  aiModelStatus: 'ai:modelStatus',
  aiModelDownload: 'ai:modelDownload',
  aiModelRemove: 'ai:modelRemove',
  aiVoiceStatus: 'ai:voiceStatus',
  aiVoiceDownload: 'ai:voiceDownload',
  aiVoiceRemove: 'ai:voiceRemove',
  /** main → renderer: neural voice download progress and state changes. */
  aiVoiceChanged: 'ai:voiceChanged',
  localAiStatus: 'localAi:status',
  localAiRun: 'localAi:run',
  localAiCancel: 'localAi:cancel',
  localAiModels: 'localAi:models',
  localAiSetModel: 'localAi:setModel',
  localAiIndexStatus: 'localAi:indexStatus',
  localAiIndexRefresh: 'localAi:indexRefresh',
  localAiIndexForget: 'localAi:indexForget',
  localAiSearch: 'localAi:search',
  localAiAsk: 'localAi:ask',
  localAiWeek: 'localAi:week',
  localAiStop: 'localAi:stop',
  localAiCodeExplain: 'localAi:codeExplain',
  localAiCodeFix: 'localAi:codeFix',
  localAiCodeSuggest: 'localAi:codeSuggest',
  localAiMindMap: 'localAi:mindMap',
  /** main → renderer: a piece of a streamed answer (Ask, Summarise, Explain). */
  localAiAskEvent: 'localAi:askEvent',
  /** main → renderer: the search-by-meaning index is being built or changed. */
  localAiIndexChanged: 'localAi:indexChanged',
  /** main → renderer: speech model download progress and state changes. */
  aiModelChanged: 'ai:modelChanged',
  /** main → renderer: entry files changed outside the app (or the vault itself was switched). */
  vaultChanged: 'vault:changed',
} as const;

export interface VaultInfo {
  path: string;
}

/** Picking a folder that holds unrelated files asks for confirmation before Paroh writes there (§12 Edge Cases). */
export type VaultChoice = { status: 'switched'; path: string } | { status: 'needs-confirm'; path: string; sample: string[] };

export interface SettingsView {
  vaultPath: string;
  onboarded: boolean;
  aiFeatures: Record<string, boolean>;
  reminderTime?: string;
  version: string;
  /** True once an Anthropic API key is stored (encrypted). The key itself never comes back to the renderer. */
  hasApiKey: boolean;
  /** False when the OS has no keyring, so the stored key is only obscured, not encrypted. */
  apiKeyEncrypted: boolean;
  /** Paroh's icon in Ubuntu's top bar (on unless turned off). */
  trayIcon: boolean;
}

/** Whether Ubuntu's own calendar reads Paroh's plans. */
export interface UbuntuCalendarStatus {
  /** null inside a Snap, which can't look in ~/.config. */
  connected: boolean | null;
  /** Inside a Snap: the one command that connects it. */
  command: string | null;
  /** Where Paroh keeps the calendar file. */
  feed: string;
}

/** A draft from Claude, not yet saved anywhere (architecture.md: nothing is written until the person accepts it). */
export interface EditorsNoteDraft {
  month: string;
  text: string;
  model: string;
  entryCount: number;
}

export interface VaultChange {
  dates: string[];
  /** True when the whole vault was swapped for another folder. */
  reset?: boolean;
}

export interface HabitInput {
  name: string;
  frequency: HabitFrequency;
  customDays?: number[];
  color?: HabitColor;
}

export interface DemoStatus {
  on: boolean;
  /** Demo notes you had edited, which switching the demo off keeps. */
  kept?: number;
}

export interface TaskInput {
  text: string;
  dueDate?: string;
  recurring?: Recurrence;
  notes?: string;
  priority?: Priority;
}

/** One change to a task's subtasks. `restore` puts a removed subtask back where it was (for undo). */
export type SubtaskChange =
  | { kind: 'add'; text: string }
  | { kind: 'toggle'; subtaskId: string }
  | { kind: 'rename'; subtaskId: string; text: string }
  | { kind: 'remove'; subtaskId: string }
  | { kind: 'move'; subtaskId: string; to: number }
  | { kind: 'restore'; subtask: Subtask; at: number };

/** The desktop window, for Paroh's own close / minimise / maximise buttons. */
export interface WindowState {
  maximized: boolean;
  fullScreen: boolean;
  focused: boolean;
  /** False on macOS, which keeps its own traffic lights. */
  ownButtons: boolean;
}

/** Which shell is running the renderer. The phone app has no folder picker, export, reminders or AI yet. */
export type Platform = 'desktop' | 'mobile';

/** The typed surface the renderer sees as `window.paroh` (docs/api.md). */
export interface ParohApi {
  platform: Platform;
  /** The desktop window's buttons. Missing on the phone. */
  window?: {
    state(): Promise<WindowState | null>;
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
    onChanged(listener: (state: WindowState) => void): () => void;
  };
  entries: {
    save(entry: Entry): Promise<Result<Entry>>;
    load(date: string): Promise<Result<Entry | null>>;
    delete(date: string): Promise<Result<void>>;
    list(range?: DateRange): Promise<Result<EntrySummary[]>>;
    backlinks(date: string): Promise<Result<Backlink[]>>;
    resolveLink(target: string): Promise<Result<string | null>>;
  };
  search: {
    query(text: string, filters?: SearchFilters): Promise<Result<SearchResult[]>>;
    tags(): Promise<Result<{ tag: string; count: number }[]>>;
    rebuildIndex(): Promise<Result<void>>;
  };
  /** The demo content (a page, a note, tasks, a habit and a board) that Settings can switch off. */
  demo: {
    status(): Promise<Result<DemoStatus>>;
    setOn(on: boolean): Promise<Result<DemoStatus>>;
  };
  habits: {
    list(): Promise<Result<Habit[]>>;
    create(input: HabitInput): Promise<Result<Habit>>;
    update(id: string, input: HabitInput): Promise<Result<Habit>>;
    setArchived(id: string, archived: boolean): Promise<Result<Habit>>;
    /** Only ever today; returns today's completed habit ids. */
    toggleToday(id: string): Promise<Result<string[]>>;
    history(): Promise<Result<HabitDay[]>>;
  };
  tasks: {
    list(): Promise<Result<Task[]>>;
    create(input: TaskInput): Promise<Result<Task>>;
    update(id: string, input: TaskInput): Promise<Result<Task>>;
    toggle(id: string): Promise<Result<Task>>;
    resolveNudge(id: string, action: NudgeAction, reflection?: string): Promise<Result<Task>>;
    remove(id: string): Promise<Result<void>>;
    comment(id: string, text: string): Promise<Result<Task>>;
    uncomment(id: string, commentId: string): Promise<Result<Task>>;
    /** Adds, ticks, renames, removes or moves one subtask; returns the whole task. */
    subtask(id: string, change: SubtaskChange): Promise<Result<Task>>;
  };
  /** Money to take and to give, kept in `Money.md` in the vault. */
  money: {
    list(): Promise<Result<MoneyEntry[]>>;
    create(input: MoneyInput): Promise<Result<MoneyEntry>>;
    update(id: string, input: MoneyInput): Promise<Result<MoneyEntry>>;
    /** Ticks an entry settled, or opens it again. */
    toggle(id: string): Promise<Result<MoneyEntry>>;
    remove(id: string): Promise<Result<void>>;
  };
  /** What you spent, kept in `Spending.md` in the vault, with an optional monthly budget. */
  spending: {
    list(): Promise<Result<SpendingData>>;
    create(input: SpendInput): Promise<Result<SpendEntry>>;
    update(id: string, input: SpendInput): Promise<Result<SpendEntry>>;
    remove(id: string): Promise<Result<void>>;
    /** Null or 0 clears the budget. */
    setBudget(amount: number | null): Promise<Result<SpendingData>>;
  };
  /** Loans and their payments, kept in `Loans.md` in the vault. */
  loans: {
    list(): Promise<Result<Loan[]>>;
    create(input: LoanInput): Promise<Result<Loan>>;
    update(id: string, input: LoanInput): Promise<Result<Loan>>;
    remove(id: string): Promise<Result<void>>;
    setClosed(id: string, closed: boolean): Promise<Result<Loan>>;
    addPayment(id: string, input: LoanPaymentInput): Promise<Result<Loan>>;
    removePayment(id: string, paymentId: string): Promise<Result<Loan>>;
  };
  audio: {
    begin(): Promise<Result<{ id: string }>>;
    append(id: string, chunk: Uint8Array): Promise<Result<void>>;
    finish(id: string, durationSeconds: number): Promise<Result<AudioLog>>;
    list(): Promise<Result<AudioLog[]>>;
    read(id: string): Promise<Result<Uint8Array>>;
    rename(id: string, title: string): Promise<Result<void>>;
    /** Stores text the renderer transcribed on-device; an empty string removes it. */
    setTranscript(id: string, text: string): Promise<Result<AudioLog>>;
    /** Moves a recording to `.paroh/trash/audio/`; `restore` brings it back. */
    remove(id: string): Promise<Result<void>>;
    restore(id: string): Promise<Result<AudioLog>>;
  };
  media: {
    /**
     * Copies a photo, video or sound file into the vault and returns its vault-relative path: into the
     * folder of the page, note, day or board it belongs to, or `media/YYYY-MM/` when it belongs to none.
     */
    save(fileName: string, bytes: Uint8Array, owner?: MediaOwner): Promise<Result<{ path: string }>>;
    read(path: string): Promise<Result<Uint8Array>>;
  };
  prompts: {
    /** Answered and skipped healing prompts, newest first, read from entry frontmatter. */
    history(): Promise<Result<PromptLog[]>>;
  };
  chapters: {
    /** That month's entries with full bodies, read from the files (Chapters is computed in the renderer). */
    month(month: string): Promise<Result<Entry[]>>;
  };
  planner: {
    list(): Promise<Result<PlannerData>>;
    /** Creates a plan, or replaces the one with `id`. */
    saveEvent(input: PlanEventInput, id?: string): Promise<Result<PlanEvent>>;
    removeEvent(id: string): Promise<Result<void>>;
    saveGoal(input: PlanGoalInput, id?: string): Promise<Result<PlanGoal>>;
    removeGoal(id: string): Promise<Result<void>>;
  };
  boards: {
    list(): Promise<Result<BoardSummary[]>>;
    load(id: string): Promise<Result<Board>>;
    create(title: string): Promise<Result<Board>>;
    /** Replaces the whole board; returns it with the new `updatedAt`. */
    save(board: Board): Promise<Result<Board>>;
    remove(id: string): Promise<Result<void>>;
    /** Saves a drawing of the board. Desktop asks where; the phone puts it in the vault's `exports/`. Null if cancelled. */
    exportFile(title: string, kind: BoardExportKind, data: string): Promise<Result<{ path: string } | null>>;
  };
  notes: {
    /** Every note, newest first, with its plain text for searching. */
    list(): Promise<Result<NoteListItem[]>>;
    load(id: string): Promise<Result<Note>>;
    create(input?: NoteInput): Promise<Result<Note>>;
    /** Replaces the whole note; returns it with the new `updatedAt`. */
    save(note: Note): Promise<Result<Note>>;
    /** Deletes the note and its history for good. */
    remove(id: string): Promise<Result<void>>;
    /** Every folder notes can be filed in, as paths like `Uni/Semester 3`. */
    folders(): Promise<Result<string[]>>;
    addFolder(path: string): Promise<Result<string[]>>;
    /** Renames or moves a folder with everything in it. */
    renameFolder(from: string, to: string): Promise<Result<string[]>>;
    /** Removes a folder; its notes and folders move up a level, nothing is deleted. */
    removeFolder(path: string): Promise<Result<string[]>>;
    /** Files a note in a folder; empty for the top level. */
    move(id: string, folder: string): Promise<Result<NoteListItem>>;
    /** Called when a note changes in another window; returns an unsubscribe function. */
    onChanged(listener: () => void): () => void;
  };
  pages: {
    /** Every page (trashed and templates included), in tree order, with its links and a little text. */
    list(): Promise<Result<PageSummary[]>>;
    load(id: string): Promise<Result<Page>>;
    create(input?: PageInput): Promise<Result<Page>>;
    /** Writes title, body, cover and properties. Tree position and trash state change only through the calls below. */
    save(page: Page): Promise<Result<Page>>;
    /** Puts a page under `parent` (null for the top) at `index` among its siblings. */
    move(id: string, parent: string | null, index: number): Promise<Result<void>>;
    setFavourite(id: string, favourite: boolean): Promise<Result<void>>;
    /** Files a page in a Notes folder; empty for the top level. */
    setFolder(id: string, folder: string): Promise<Result<PageSummary>>;
    /** Moves the page and everything under it to the trash. */
    trash(id: string): Promise<Result<void>>;
    restore(id: string): Promise<Result<void>>;
    /** Deletes a trashed page and everything under it for good. */
    remove(id: string): Promise<Result<void>>;
    /** A copy next to it, or with `asTemplate` a new template. */
    duplicate(id: string, asTemplate?: boolean): Promise<Result<Page>>;
    /** Puts an earlier version back; the current text is kept as a version first. */
    restoreVersion(id: string, at: string): Promise<Result<Page>>;
    /** Pages, notes and journal entries that link here with `[[this page's title]]`. */
    backlinks(id: string): Promise<Result<PageBacklink[]>>;
  };
  databases: {
    list(): Promise<Result<DatabaseSummary[]>>;
    load(id: string): Promise<Result<Database>>;
    create(title?: string): Promise<Result<Database>>;
    save(db: Database): Promise<Result<Database>>;
    remove(id: string): Promise<Result<void>>;
  };
  quickNote: {
    /** Opens the small floating note window (Ctrl+Alt+N does the same from anywhere). */
    open(): Promise<void>;
    /** Closes the floating note window this is called from. */
    close(): Promise<void>;
    /** Whether Ctrl+Alt+N could be claimed for the whole desktop. */
    status(): Promise<{ shortcut: boolean }>;
  };
  /** Paroh in Ubuntu's top bar: the Today panel, the icon, and plans in Ubuntu's own calendar. */
  topBar: {
    /** Opens the Today panel on the right of the screen (or hides it if it is in front). */
    openToday(): Promise<void>;
    /** Hides the Today panel this is called from. */
    closeToday(): Promise<void>;
    setTray(on: boolean): Promise<void>;
    calendarStatus(): Promise<UbuntuCalendarStatus>;
    connectCalendar(): Promise<UbuntuCalendarStatus>;
    disconnectCalendar(): Promise<UbuntuCalendarStatus>;
  };
  horizons: {
    list(): Promise<Result<HorizonsData>>;
    /** Creates a story, or updates the one with `id`. */
    save(input: LifeStoryInput, id?: string): Promise<Result<LifeStory>>;
    remove(id: string): Promise<Result<void>>;
    /** Returns the new area's folder name. */
    addArea(name: string): Promise<Result<string>>;
  };
  settings: {
    get(): Promise<SettingsView>;
    setAiFeature(id: string, on: boolean): Promise<Result<void>>;
    /** `null` turns the reminder off. */
    setReminder(time: string | null): Promise<Result<void>>;
    completeOnboarding(): Promise<void>;
  };
  /** New versions from GitHub Releases. Nothing is asked of GitHub until `setEnabled(true)`. */
  updates: {
    status(): Promise<UpdateStatus>;
    setEnabled(on: boolean): Promise<UpdateStatus>;
    /** Download new versions by themselves and install them when Paroh closes (see UpdateStatus.auto). */
    setAuto(on: boolean): Promise<UpdateStatus>;
    check(): Promise<UpdateStatus>;
    download(): Promise<UpdateStatus>;
    /** Installs and restarts Paroh; on Ubuntu the system asks for the password first. */
    install(): Promise<UpdateStatus>;
    onChanged(listener: (status: UpdateStatus) => void): () => void;
  };
  ai: {
    /** Stores the key encrypted with the OS keyring; `null` forgets it. */
    setApiKey(key: string | null): Promise<Result<void>>;
    note: {
      /** Asks Claude for a draft. Refused unless the Editor's Note switch is on and a key is stored. */
      generate(month: string): Promise<Result<EditorsNoteDraft>>;
      cancel(): Promise<void>;
      load(month: string): Promise<Result<EditorsNote | null>>;
      save(draft: EditorsNoteDraft): Promise<Result<EditorsNote>>;
      remove(month: string): Promise<Result<void>>;
    };
    model: {
      status(): Promise<SpeechModelStatus>;
      /** Refused unless the transcription switch is on. Progress arrives through `onChanged`. */
      download(): Promise<Result<void>>;
      remove(): Promise<Result<void>>;
      onChanged(listener: (status: SpeechModelStatus) => void): () => void;
    };
    /** The Kokoro voice for Read aloud: same shape as the speech model. */
    voice: {
      status(): Promise<SpeechModelStatus>;
      /** Refused unless the Read aloud switch is on. */
      download(): Promise<Result<void>>;
      remove(): Promise<Result<void>>;
      onChanged(listener: (status: SpeechModelStatus) => void): () => void;
    };
  };
  localAi: {
    /** Whether Ollama runs here and which models it has. `model` asks for that model if it is installed. */
    status(model?: string | null): Promise<LocalAiStatus>;
    /** Refused unless the Notepad AI switch is on. Sends only the note's title and lines to Ollama on 127.0.0.1. */
    run(tool: NoteToolId, input: NoteToolInput, tone?: ToolStyle, model?: string | null): Promise<Result<NoteToolResult>>;
    cancel(): Promise<void>;
    /** Which model does which job (chat, embeddings, quick suggestions, code), and what Ollama has. */
    models(): Promise<ModelsView>;
    /** Picks the model for a job; `null` lets Paroh choose. */
    setModel(role: ModelRole, name: string | null): Promise<Result<void>>;
    index: {
      status(): Promise<IndexStatus>;
      /** Reads anything new or changed. Refused unless the Ask switch is on. */
      refresh(): Promise<Result<IndexStatus>>;
      /** Deletes the index for this vault. */
      forget(): Promise<Result<void>>;
      onChanged(listener: (status: IndexStatus) => void): () => void;
    };
    /** Journal entries, notes and pages closest in meaning to the query. */
    search(query: string, limit?: number): Promise<Result<MeaningHit[]>>;
    /** Starts an answer from your notes; returns its id. Sources, text and the end arrive through `onAsk`. */
    ask(question: string, history?: AskTurn[]): Promise<Result<string>>;
    /** Starts a summary of the last seven days; returns its id, like `ask`. */
    summariseWeek(): Promise<Result<string>>;
    /** Stops one streamed answer, or all of them. */
    stop(askId?: string): Promise<void>;
    onAsk(listener: (event: AskEvent) => void): () => void;
    code: {
      /** Streams an explanation through `onAsk`; returns its id. */
      explain(code: string, language: string): Promise<Result<string>>;
      fix(code: string, language: string): Promise<Result<CodeFix>>;
      /** A few lines to put at the cursor, from the quick model. */
      suggest(before: string, after: string, language: string): Promise<Result<string>>;
    };
    /** A mind map for an idea, for Boards. */
    mindMap(idea: string): Promise<Result<MindTree>>;
  };
  vault: {
    info(): Promise<VaultInfo>;
    choose(): Promise<VaultChoice | null>;
    /** Switches to the folder the last `choose()` asked about. */
    confirmChoice(): Promise<VaultChoice | null>;
    reveal(): Promise<string>;
    export(): Promise<Result<{ path: string; files: number; bytes: number } | null>>;
    import(): Promise<Result<{ path: string; files: number } | null>>;
    onExportProgress(listener: (p: { done: number; total: number }) => void): () => void;
    /** Returns an unsubscribe function. */
    onChanged(listener: (change: VaultChange) => void): () => void;
  };
}

export interface MoneyInput {
  kind: MoneyKind;
  person: string;
  amount: number;
  note?: string;
  date: string;
  dueDate?: string;
}
