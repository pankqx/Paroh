import { createHash } from 'node:crypto';
import { app, BrowserWindow, Menu, net, protocol, safeStorage, session, shell } from 'electron';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { IPC, type VaultChange } from '../shared/ipc-contract';
import { MODEL_SCHEME } from '../shared/speechModel';
import { aiFeatureEnabled } from './ai/aiFeatureEnabled';
import { ApiKeyStore } from './ai/apiKeyStore';
import { CloudAIProvider } from './ai/CloudAIProvider';
import { EditorsNoteService } from './ai/EditorsNoteService';
import { SpeechModelStore } from './ai/SpeechModelStore';
import { registerAiIpc } from './ipc/ai.ipc';
import { EntryService } from './EntryService';
import { registerDailyIpc, type DailyStores } from './ipc/daily.ipc';
import { registerEntriesIpc } from './ipc/entries.ipc';
import { registerVaultIpc } from './ipc/vault.ipc';
import { appImageNeedsNoSandbox } from './linuxSandbox';
import { attachContextMenu } from './contextMenu';
import { guardIpc, isOwnPage } from './ipcGuard';
import { installCrashGuard, keepPage } from './crashGuard';
import { installDictionaries, NO_DOWNLOADS, spellLanguage } from './spellcheck';
import { UpdateService, type Updater } from './updates';
import { windowIcon } from './windowIcon';
import { frameOptions, registerWindowIpc, watchWindowState } from './windowFrame';
import { registerUpdatesIpc } from './ipc/updates.ipc';
import { ReminderScheduler } from './reminders';
import { readSettings, resolveVaultPath, updateSettings } from './settings';
import { AudioStore } from './stores/AudioStore';
import { MediaStore } from './stores/MediaStore';
import { HabitStore } from './stores/HabitStore';
import { BoardStore } from './stores/BoardStore';
import { PlannerStore } from './stores/PlannerStore';
import { HorizonStore } from './stores/HorizonStore';
import { TaskStore } from './stores/TaskStore';
import { MoneyStore } from './stores/MoneyStore';
import { SpendingStore } from './stores/SpendingStore';
import { LoanStore } from './stores/LoanStore';
import { NoteStore } from './stores/NoteStore';
import { PageStore } from './stores/PageStore';
import { DatabaseStore } from './stores/DatabaseStore';
import { DemoStore } from './stores/DemoStore';
import { registerPagesIpc, type PageStores } from './ipc/pages.ipc';
import { LocalAiService } from './ai/LocalAiService';
import { LocalAiHub } from './ai/LocalAiHub';
import { VOICE_MODEL } from '../shared/voiceModel';
import { MeaningIndex } from './ai/MeaningIndex';
import { vaultSources } from './ai/vaultSources';
import { registerLocalAiIpc } from './ipc/localAi.ipc';
import { broadcastNotesChanged, openQuickNote, registerQuickNote, unregisterQuickNote, wantsQuickNote } from './quickNote';
import { openTodayPanel, registerTopBarIpc, showTray, wantsToday, writeFeed } from './topBar';
import { OllamaClient } from './ai/OllamaClient';

// First of all, so an error anywhere below is logged instead of closing the app (crashGuard.ts).
installCrashGuard();

let service: EntryService;
let stores: DailyStores & PageStores;
let notes: EditorsNoteService;

// AppImage on Ubuntu 24.04+: see linuxSandbox.ts. Must run before the app is ready.
if (appImageNeedsNoSandbox(process.platform, process.env, (path) => readFileSync(path, 'utf8'))) app.commandLine.appendSwitch('no-sandbox');
if (process.platform === 'linux') {
  // Read aloud uses the system voices, which Chromium only reaches on Linux through speech-dispatcher when asked to.
  app.commandLine.appendSwitch('enable-speech-dispatcher');
  // Lets Ctrl+Alt+N reach the app from anywhere on Wayland desktops that offer the global shortcuts portal.
  app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal');
  // Spellcheck dictionaries go where Chromium looks before it starts, so it never fetches them from Google (spellcheck.ts).
  installDictionaries(app.isPackaged ? join(process.resourcesPath, 'dictionaries') : join(app.getAppPath(), 'assets', 'dictionaries'), join(app.getPath('userData'), 'Dictionaries'));
}

// Model files reach the renderer through this read-only scheme; it must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme: MODEL_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

function broadcast(change: VaultChange): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.vaultChanged, change);
}

async function openVault(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
  const next = await EntryService.open(path);
  next.watch((dates) => broadcast({ dates }));
  const previous = service;
  service = next;
  const base = { habits: new HabitStore(next), tasks: new TaskStore(next.fs), money: new MoneyStore(next.fs), spending: new SpendingStore(next.fs), loans: new LoanStore(next.fs), audio: new AudioStore(next), horizons: new HorizonStore(next.fs), media: new MediaStore(next.fs), boards: new BoardStore(next.fs), planner: new PlannerStore(next.fs), notes: new NoteStore(next.fs), pages: new PageStore(next.fs), databases: new DatabaseStore(next.fs) };
  base.notes.linkFolders(base.pages);
  stores = { ...base, demo: new DemoStore({ fs: next.fs, ...base }) };
  // A new, empty vault starts with the demo, so there is something to explore. It never touches a vault with writing in it.
  await stores.demo.seedIfNew();
  await stores.audio.syncTranscriptIndex();
  previous?.close();
  // Read the notes and pages once, shortly after the window is up, so opening the Notepad or Pages is quick.
  const warm = stores;
  setTimeout(() => {
    if (stores !== warm) return;
    void warm.notes.list().then(() => warm.pages.list());
    refreshFeed();
  }, 1500);
}

/** Writes the plans out for Ubuntu's own calendar again, a moment after the last change. */
let feedTimer: ReturnType<typeof setTimeout> | undefined;
function refreshFeed(): void {
  clearTimeout(feedTimer);
  feedTimer = setTimeout(() => {
    const s = stores;
    const root = service?.root;
    if (!s || !root) return;
    void Promise.all([s.planner.list(), s.tasks.list()]).then(([p, t]) => {
      if (p.ok && t.ok) return writeFeed(root, p.value.events, t.value).catch((e: Error) => console.error('Could not write the calendar file:', e.message));
    });
  }, 600);
}

let mainWindow: BrowserWindow | null = null;
const PRELOAD = join(__dirname, '../preload/index.js');
const RENDERER_FILE = join(__dirname, '../renderer/index.html');
// The dev server's address, set by `npm run dev`. An installed Paroh ignores it, so nobody can start it with this
// variable pointed at another site and have that site load with access to the vault (docs/security.md).
const DEV_URL = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
// Before any handler is registered: only Paroh's own page may call into the main process (ipcGuard.ts).
guardIpc(RENDERER_FILE, DEV_URL);

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: 'Paroh',
    ...windowIcon(),
    // Our own close / minimise / maximise buttons on Linux and Windows (windowFrame.ts).
    ...frameOptions(),
    // Paper, the default palette, so the window never flashes another colour before the first paint.
    backgroundColor: '#F6F4EE',
    // Hides the default File/Edit/View bar on Windows and Linux; Alt still reveals it.
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: PRELOAD,
      // Renderer isolation (architecture.md §IPC & Process Boundary): no Node in the page, ever.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = win;
  watchWindowState(win);
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.once('ready-to-show', () => win.show());
  // External links open in the system browser; the app window never navigates away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => keepPage(win.webContents, e, url));
  attachContextMenu(win.webContents);

  if (DEV_URL) void win.loadURL(DEV_URL);
  else void win.loadFile(RENDERER_FILE);
}

function quickNote(): void {
  openQuickNote(PRELOAD, DEV_URL, RENDERER_FILE);
}

/** The Today panel: the day's calendar and tasks down the right of the screen (`paroh --today`, or the top bar icon). */
function today(): void {
  openTodayPanel(PRELOAD, DEV_URL, RENDERER_FILE);
}

/**
 * Brings the main window to the front, making it if there is none. Used by the tray, the top bar and every second
 * launch (the app grid, the App Center, `snap run paroh`): a window that is hidden, minimised or behind others is
 * shown, not only focused, so a launch never seems to do nothing while Paroh runs in the background.
 */
function focusMain(): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  app.focus({ steal: true });
}

const trayActions = { today: () => today(), openMain: () => focusMain(), quickNote: () => quickNote() };

// One Paroh at a time: a second launch focuses the open window instead of opening the vault twice.
let started = false;
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => {
  // `paroh --quick-note` (a custom keyboard shortcut) opens the floating note, not the main window.
  if (wantsQuickNote(argv)) return quickNote();
  if (wantsToday(argv)) return today();
  // While the first launch is still starting, its own window is on the way, so a quick second click adds nothing.
  if (!started) return;
  focusMain();
});
// Windows only shows notifications (the daily reminder) for apps with an AppUserModelID matching the installer's.
if (process.platform === 'win32') app.setAppUserModelId('org.paroh.app');

app.whenReady().then(async () => {
  // No hidden application menu in an installed Paroh on Linux and Windows: Electron's default one owns Ctrl+W
  // (close the window), Ctrl+R (reload) and others, which would beat Paroh's own shortcuts (keymap.ts).
  if (app.isPackaged && process.platform !== 'darwin') Menu.setApplicationMenu(null);
  if (process.platform === 'linux') {
    // Any dictionary Paroh did not ship is asked of a local address where nothing listens, never of Google.
    session.defaultSession.setSpellCheckerDictionaryDownloadURL(NO_DOWNLOADS);
    session.defaultSession.setSpellCheckerLanguages([spellLanguage(app.getPreferredSystemLanguages())]);
  }
  // The microphone (Audio Logs, dictation), the camera (taking a photo or video into a page, note, day or
  // board) and writing to the clipboard (Copy in the Notepad) are the only permissions the app ever grants,
  // and only to its own pages. The page asks for them only when you press record or open the camera.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const own = isOwnPage(wc.getURL(), RENDERER_FILE, DEV_URL);
    const types = (details as { mediaTypes?: string[] }).mediaTypes ?? [];
    const camOrMic = permission === 'media' && types.every((t) => t === 'audio' || t === 'video');
    callback(own && (camOrMic || permission === 'clipboard-sanitized-write'));
  });
  // The same two permissions, and only for Paroh's own page (the origin the check names).
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin) => (permission === 'media' || permission === 'clipboard-sanitized-write') && isOwnOrigin(origin));

  const keys = new ApiKeyStore(join(app.getPath('userData'), 'secrets.json'), {
    available: () => safeStorage.isEncryptionAvailable(),
    encrypt: (text) => safeStorage.encryptString(text),
    decrypt: (data) => safeStorage.decryptString(data),
    strong: () => process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text',
  });
  const speechModel = new SpeechModelStore({
    root: join(app.getPath('userData'), 'models'),
    fetch: (input, init) => net.fetch(input instanceof Request ? input : String(input), init),
    onChange: (status) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.aiModelChanged, status);
    },
  });
  // The Kokoro voice lives beside the speech model, under the same read-only scheme.
  const voiceModel = new SpeechModelStore({
    root: join(app.getPath('userData'), 'models'),
    fetch: (input, init) => net.fetch(input instanceof Request ? input : String(input), init),
    model: VOICE_MODEL,
    onChange: (status) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.aiVoiceChanged, status);
    },
  });
  protocol.handle(MODEL_SCHEME, async (request) => {
    const url = new URL(request.url);
    const file = url.host === 'models' && request.method === 'GET' ? speechModel.resolveFile(url.pathname.slice(1)) : null;
    const res = file ? await net.fetch(pathToFileURL(file).toString()).catch(() => null) : null;
    // The speech worker runs on the app's own origin, so model files need a CORS header to be readable.
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (!res?.ok) return new Response('Not found', { status: 404, headers });
    const size = file ? (await stat(file)).size : 0;
    return new Response(res.body, { status: 200, headers: { ...headers, 'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream', 'Content-Length': String(size) } });
  });

  await openVault(await resolveVaultPath());
  notes = new EditorsNoteService({
    vaultRoot: () => service.root,
    loadMonth: (month) => service.monthEntries(month),
    enabled: () => aiFeatureEnabled('editors-note'),
    provider: async () => {
      const apiKey = await keys.get();
      // A local stand-in for Anthropic's API, honoured only in development builds (used by the end-to-end checks).
      const baseURL = !app.isPackaged ? process.env.PAROH_ANTHROPIC_BASE_URL : undefined;
      return apiKey ? new CloudAIProvider({ apiKey, baseURL }) : null;
    },
  });
  const ollama = new OllamaClient();
  const localAi = new LocalAiService(ollama, () => aiFeatureEnabled('notepad-ai'));
  registerAiIpc(keys, () => notes, speechModel, localAi, voiceModel);
  // The search-by-meaning index is app data, kept apart for each vault (named by a hash of its path).
  const meaning = new MeaningIndex({
    root: () => join(app.getPath('userData'), 'meaning', createHash('sha256').update(service.root).digest('hex').slice(0, 16)),
    client: ollama,
    onStatus: (status) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.localAiIndexChanged, status);
    },
  });
  const hub = new LocalAiHub({
    client: ollama,
    index: meaning,
    sources: vaultSources(() =>
      service ? { entries: { list: () => service.list(), mtimes: () => service.mtimeSnapshot(), load: (date) => service.load(date) }, notes: stores.notes, pages: stores.pages } : null,
    ),
    enabled: aiFeatureEnabled,
    picked: async () => (await readSettings()).aiModels ?? {},
    setPicked: async (role, name) => {
      const models = { ...((await readSettings()).aiModels ?? {}) };
      if (name) models[role] = name;
      else delete models[role];
      await updateSettings({ aiModels: models });
    },
    send: (event) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.localAiAskEvent, event);
    },
  });
  registerLocalAiIpc(hub);

  // In-app updates from GitHub Releases, only once the person turns them on (updates.ts).
  const updates = new UpdateService({
    current: app.getVersion(),
    environment: {
      packaged: app.isPackaged,
      platform: process.platform,
      env: process.env,
      windowsStore: process.windowsStore === true,
      packageType: readResource('package-type'),
      hasFeed: readResource('app-update.yml') !== null,
    },
    loadUpdater: async () => {
      // electron-updater is CommonJS and defines autoUpdater as a getter, which Node's import() doesn't list as a
      // named export; it is on the module's default export instead.
      const mod = (await import('electron-updater')) as unknown as { autoUpdater?: Updater; default?: { autoUpdater?: Updater } };
      const updater = mod.autoUpdater ?? mod.default?.autoUpdater;
      if (!updater) throw new Error('electron-updater did not load');
      return updater;
    },
    isEnabled: async () => (await readSettings()).checkForUpdates === true,
    setEnabled: async (on) => {
      await updateSettings({ checkForUpdates: on });
    },
    isAuto: async () => (await readSettings()).autoUpdate !== false,
    setAuto: async (on) => {
      await updateSettings({ autoUpdate: on });
    },
    onChange: (status) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.updatesChanged, status);
    },
  });
  registerUpdatesIpc(updates);
  registerWindowIpc();
  void updates.start();

  registerEntriesIpc(() => service);
  registerDailyIpc(() => stores, broadcastNotesChanged, refreshFeed);
  registerPagesIpc(() => stores, (keys) => (service ? service.entriesLinkingTo(keys) : null));
  registerQuickNote(quickNote);
  registerTopBarIpc(
    () => service.root,
    today,
    (on) => {
      void updateSettings({ trayIcon: on });
      showTray(on, trayActions);
    },
  );
  showTray((await readSettings()).trayIcon !== false, trayActions);
  const reminders = new ReminderScheduler();
  reminders.set((await readSettings()).reminderTime);
  registerVaultIpc(
    () => service.root,
    async (path) => {
      await openVault(path);
      broadcast({ dates: [], reset: true });
    },
    reminders,
    keys,
  );

  if (wantsQuickNote(process.argv)) quickNote();
  else if (wantsToday(process.argv)) today();
  else createWindow();
  started = true;
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((e: unknown) => {
  // Paroh could not start (the vault folder can't be opened, say). Quit rather than keep running with no window,
  // which would also stop the next launch, since only one Paroh runs at a time.
  console.error('Paroh could not start:', e);
  if (BrowserWindow.getAllWindows().length === 0) app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/**
 * Whether a permission check's origin is Paroh's own. A page loaded from a file reports a file: origin (or an
 * empty one), since files have no host, and a web page never can; the dev server reports its own address.
 */
function isOwnOrigin(origin: string): boolean {
  if (!origin || origin === 'null' || origin.startsWith('file:')) return true;
  return Boolean(DEV_URL) && origin === new URL(DEV_URL as string).origin;
}

/** A small file electron-builder puts next to the app (package-type, app-update.yml), or null when it isn't there. */
function readResource(name: string): string | null {
  try {
    return readFileSync(join(process.resourcesPath, name), 'utf8').trim();
  } catch {
    return null;
  }
}

app.on('will-quit', () => {
  unregisterQuickNote();
  service?.close();
});
