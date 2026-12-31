import type { ParohApi, VaultChange } from '../shared/ipc-contract';
import { err, ok, type Result } from '../shared/types/Result';
import { boardExportBytes, boardExportName } from '../shared/boardExport';
import { MemoryIndex } from '../main/index-db/MemoryIndex';
import { AudioStore } from '../main/stores/AudioStore';
import { HabitStore } from '../main/stores/HabitStore';
import { BoardStore } from '../main/stores/BoardStore';
import { PlannerStore } from '../main/stores/PlannerStore';
import { HorizonStore } from '../main/stores/HorizonStore';
import { MediaStore } from '../main/stores/MediaStore';
import { NoteStore } from '../main/stores/NoteStore';
import { PageStore } from '../main/stores/PageStore';
import { DemoStore } from '../main/stores/DemoStore';
import { DatabaseStore } from '../main/stores/DatabaseStore';
import { collectBacklinks, linkKeys } from '../main/pageLinks';
import { TaskStore } from '../main/stores/TaskStore';
import { MoneyStore } from '../main/stores/MoneyStore';
import { SpendingStore } from '../main/stores/SpendingStore';
import { LoanStore } from '../main/stores/LoanStore';
import { VaultService } from '../main/VaultService';
import { joinPath, type VaultFs } from '../shared/fs/VaultFs';
import { makeZip, type ZipFile } from '../shared/zipBytes';

const DESKTOP_ONLY = 'This is in the desktop app for now.';
const ONBOARDED_KEY = 'paroh.onboarded';

function desktopOnly<T>(): Promise<Result<T>> {
  return Promise.resolve(err(DESKTOP_ONLY));
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/**
 * The phone's `window.paroh`: the same vault services the desktop's main process runs, called
 * directly instead of over IPC, on Capacitor's filesystem with an in-memory search index.
 * Signatures match `ParohApi` exactly, so the React app runs unchanged.
 */
export interface MobileOptions {
  /**
   * Running as the web app in a plain browser, where the vault is in IndexedDB: files the person saves
   * (an export, a board picture) are handed to the browser as downloads, since they could not reach them otherwise.
   */
  download?: (name: string, bytes: Uint8Array, mime: string) => void;
}

const TEXT_FILE = /\.(md|markdown|json|ics|txt|ya?ml|csv)$/i;

/** Every file in the vault, for an export; leaves out half-written `.tmp` files like the desktop export does. */
export async function collectVaultFiles(fs: VaultFs, dir = ''): Promise<ZipFile[]> {
  const out: ZipFile[] = [];
  for (const name of (await fs.list(dir)).sort()) {
    const path = joinPath(dir, name);
    if (name.endsWith('.tmp') || name === '.DS_Store') continue;
    const s = await fs.stat(path);
    if (s.isDirectory) out.push(...(await collectVaultFiles(fs, path)));
    // Text files are read as text: in a browser, Capacitor hands back files written as UTF-8 as plain text, not bytes.
    else out.push({ name: path, data: TEXT_FILE.test(name) ? new TextEncoder().encode(await fs.readText(path)) : await fs.readBytes(path), modified: new Date(s.mtimeMs || Date.now()) });
  }
  return out;
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export async function createMobileApi(fs: VaultFs, version: string, options: MobileOptions = {}): Promise<ParohApi> {
  const { download } = options;
  await fs.mkdir('');
  const service = await VaultService.create(fs, new MemoryIndex());
  const habits = new HabitStore(service);
  const tasks = new TaskStore(fs);
  const money = new MoneyStore(fs);
  const spending = new SpendingStore(fs);
  const loans = new LoanStore(fs);
  const audio = new AudioStore(service);
  const horizons = new HorizonStore(fs);
  const boards = new BoardStore(fs);
  const planner = new PlannerStore(fs);
  const media = new MediaStore(fs);
  const notes = new NoteStore(fs);
  const pages = new PageStore(fs);
  notes.linkFolders(pages);
  const databases = new DatabaseStore(fs);
  const demo = new DemoStore({ fs, pages, notes, tasks, habits, boards, money, spending, loans });
  await audio.syncTranscriptIndex();
  await demo.seedIfNew();

  // A sync app may have changed files while Paroh was in the background; catch up when it returns.
  const listeners = new Set<(change: VaultChange) => void>();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const before = service.mtimeSnapshot();
    void service.sync().then(() => {
      const after = service.mtimeSnapshot();
      const dates = [...new Set([...before.keys(), ...after.keys()])].filter((d) => before.get(d) !== after.get(d));
      if (dates.length) for (const l of listeners) l({ dates });
    });
  });

  return {
    platform: 'mobile',
    entries: {
      save: (entry) => service.save(entry),
      load: (date) => service.load(date),
      delete: (date) => service.delete(date),
      list: async (range) => service.list(range),
      backlinks: async (date) => service.backlinks(date),
      resolveLink: async (target) => service.resolveLink(String(target)),
    },
    search: {
      query: async (text, filters) => service.search(String(text ?? ''), filters),
      tags: async () => service.tags(),
      rebuildIndex: () => service.rebuildIndex(),
    },
    demo: {
      status: () => demo.status(),
      setOn: (on) => demo.setOn(Boolean(on)),
    },
    habits: {
      list: () => habits.list(),
      create: (input) => habits.create(input),
      update: (id, input) => habits.update(id, input),
      setArchived: (id, archived) => habits.setArchived(id, Boolean(archived)),
      toggleToday: (id) => habits.toggleToday(id),
      history: async () => service.habitHistory(),
    },
    tasks: {
      list: () => tasks.list(),
      create: (input) => tasks.create(input),
      update: (id, input) => tasks.update(id, input),
      toggle: (id) => tasks.toggle(id),
      resolveNudge: (id, action, reflection) => tasks.resolveNudge(id, action, reflection),
      comment: (id, text) => tasks.comment(id, text),
      uncomment: (id, commentId) => tasks.uncomment(id, commentId),
      subtask: (id, change) => tasks.subtask(id, change),
      remove: (id) => tasks.remove(id),
    },
    money: {
      list: () => money.list(),
      create: (input) => money.create(input),
      update: (id, input) => money.update(String(id ?? ''), input),
      toggle: (id) => money.toggle(String(id ?? '')),
      remove: (id) => money.remove(String(id ?? '')),
    },
    spending: {
      list: () => spending.list(),
      create: (input) => spending.create(input),
      update: (id, input) => spending.update(String(id ?? ''), input),
      remove: (id) => spending.remove(String(id ?? '')),
      setBudget: (amount) => spending.setBudget(amount ?? null),
    },
    loans: {
      list: () => loans.list(),
      create: (input) => loans.create(input),
      update: (id, input) => loans.update(String(id ?? ''), input),
      remove: (id) => loans.remove(String(id ?? '')),
      setClosed: (id, closed) => loans.setClosed(String(id ?? ''), Boolean(closed)),
      addPayment: (id, input) => loans.addPayment(String(id ?? ''), input),
      removePayment: (id, paymentId) => loans.removePayment(String(id ?? ''), String(paymentId ?? '')),
    },
    audio: {
      begin: () => audio.begin(),
      append: (id, chunk) => audio.append(id, chunk),
      finish: (id, seconds) => audio.finish(id, Number(seconds) || 0),
      list: () => audio.list(),
      read: (id) => audio.read(id),
      rename: (id, title) => audio.rename(id, String(title ?? '')),
      // Transcribing is desktop-only, but a transcript can still be removed here.
      setTranscript: (id, text) => (String(text ?? '').trim() ? desktopOnly() : audio.setTranscript(id, '')),
      remove: (id) => audio.remove(String(id ?? '')),
      restore: (id) => audio.restore(String(id ?? '')),
    },
    media: {
      save: (fileName, bytes, owner) => media.save(String(fileName ?? ''), bytes, owner),
      read: (path) => media.read(String(path ?? '')),
    },
    prompts: { history: async () => service.promptHistory() },
    chapters: { month: (month) => service.monthEntries(month) },
    planner: {
      list: () => planner.list(),
      saveEvent: (input, id) => planner.saveEvent(input, id ?? undefined),
      removeEvent: (id) => planner.removeEvent(String(id ?? '')),
      saveGoal: (input, id) => planner.saveGoal(input, id ?? undefined),
      removeGoal: (id) => planner.removeGoal(String(id ?? '')),
    },
    boards: {
      list: () => boards.list(),
      load: (id) => boards.load(String(id ?? '')),
      create: (title) => boards.create(String(title ?? '')),
      save: (board) => boards.save(board),
      remove: (id) => boards.remove(String(id ?? '')),
      // No save dialog on the phone: the drawing goes into the vault's exports folder, where a sync app can carry it.
      exportFile: async (title, kind, data) => {
        const bytes = boardExportBytes(kind, data);
        if (!bytes.ok) return bytes;
        if (download) {
          const name = boardExportName(String(title ?? ''), kind);
          download(name, bytes.value, kind === 'svg' ? 'image/svg+xml' : kind === 'png' ? 'image/png' : 'application/octet-stream');
          return ok({ path: `Downloads/${name}` });
        }
        try {
          const path = `exports/${boardExportName(String(title ?? ''), kind)}`;
          await fs.mkdir('exports');
          await fs.remove(path);
          await fs.appendBytes(path, bytes.value);
          return ok({ path });
        } catch (e) {
          return err(`The board was not saved: ${(e as Error).message}`);
        }
      },
    },
    notes: {
      list: () => notes.list(),
      load: (id) => notes.load(String(id ?? '')),
      create: (input) => notes.create(input ?? {}),
      save: (note) => notes.save(note),
      remove: (id) => notes.remove(String(id ?? '')),
      folders: () => notes.folders(),
      addFolder: (path) => notes.addFolder(String(path ?? '')),
      renameFolder: (from, to) => notes.renameFolder(String(from ?? ''), String(to ?? '')),
      removeFolder: (path) => notes.removeFolder(String(path ?? '')),
      move: (id, folder) => notes.move(String(id ?? ''), String(folder ?? '')),
      onChanged: () => () => {},
    },
    pages: {
      list: () => pages.list(),
      load: (id) => pages.load(String(id ?? '')),
      create: (input) => pages.create(input ?? {}),
      save: (page) => pages.save(page),
      move: (id, parent, index) => pages.move(String(id ?? ''), typeof parent === 'string' ? parent : null, Number.isFinite(index) ? Math.trunc(index) : 0),
      setFavourite: (id, favourite) => pages.setFavourite(String(id ?? ''), favourite === true),
      setFolder: (id, folder) => pages.setFolder(String(id ?? ''), String(folder ?? '')),
      trash: (id) => pages.trash(String(id ?? '')),
      restore: (id) => pages.restore(String(id ?? '')),
      remove: (id) => pages.remove(String(id ?? '')),
      duplicate: (id, asTemplate) => pages.duplicate(String(id ?? ''), asTemplate === true),
      restoreVersion: (id, at) => pages.restoreVersion(String(id ?? ''), String(at ?? '')),
      backlinks: async (id) => {
        const all = await pages.list();
        if (!all.ok) return all;
        const page = all.value.find((p) => p.id === id);
        if (!page) return { ok: false, error: 'That page does not exist' };
        const list = await notes.list();
        const entries = service.entriesLinkingTo(linkKeys(page));
        return { ok: true, value: collectBacklinks(page, all.value, list.ok ? list.value : [], entries.ok ? entries.value : []) };
      },
    },
    databases: {
      list: () => databases.list(),
      load: (id) => databases.load(String(id ?? '')),
      create: (title) => databases.create(typeof title === 'string' ? title : undefined),
      save: (db) => databases.save(db),
      remove: (id) => databases.remove(String(id ?? '')),
    },
    quickNote: {
      open: async () => {},
      close: async () => {},
      status: async () => ({ shortcut: false }),
    },
    // The phone has no top bar to sit in.
    topBar: {
      openToday: async () => {},
      closeToday: async () => {},
      setTray: async () => {},
      calendarStatus: async () => ({ connected: false, command: null, feed: '' }),
      connectCalendar: async () => ({ connected: false, command: null, feed: '' }),
      disconnectCalendar: async () => ({ connected: false, command: null, feed: '' }),
    },
    horizons: {
      list: () => horizons.list(),
      save: (input, id) => horizons.save(input, id ?? undefined),
      remove: (id) => horizons.remove(id),
      addArea: (name) => horizons.addArea(name),
    },
    settings: {
      get: async () => ({ vaultPath: fs.root, onboarded: readFlag(ONBOARDED_KEY), aiFeatures: {}, version, hasApiKey: false, apiKeyEncrypted: false, trayIcon: false }),
      setAiFeature: () => desktopOnly(),
      setReminder: () => desktopOnly(),
      completeOnboarding: async () => {
        try {
          localStorage.setItem(ONBOARDED_KEY, '1');
        } catch {
          // Private storage unavailable: onboarding simply shows again next time.
        }
      },
    },
    updates: (() => {
      // The phone gets new versions from wherever Paroh was installed.
      const status = async () => ({ phase: 'unsupported' as const, reason: 'On the phone and the web, new versions come from wherever you got Paroh.', current: version, installer: null, auto: false });
      return { status, setEnabled: status, setAuto: status, check: status, download: status, install: status, onChanged: () => () => {} };
    })(),
    ai: {
      setApiKey: () => desktopOnly(),
      note: {
        generate: () => desktopOnly(),
        cancel: async () => {},
        load: async () => ok(null),
        save: () => desktopOnly(),
        remove: () => desktopOnly(),
      },
      model: {
        status: async () => ({ state: 'missing' }),
        download: () => desktopOnly(),
        remove: () => desktopOnly(),
        onChanged: () => () => {},
      },
      voice: {
        status: async () => ({ state: 'missing' }),
        download: () => desktopOnly(),
        remove: () => desktopOnly(),
        onChanged: () => () => {},
      },
    },
    localAi: {
      status: async () => ({ enabled: false, reachable: false, models: [], model: null, error: DESKTOP_ONLY }),
      run: () => desktopOnly(),
      cancel: async () => {},
      // Ollama runs on a computer, not the phone.
      models: async () => ({ reachable: false, error: DESKTOP_ONLY, installed: [], roles: { chat: null, embed: null, quick: null, code: null }, picked: {} }),
      setModel: () => desktopOnly(),
      index: {
        status: async () => ({ state: 'off', model: null, done: 0, total: 0, passages: 0 }),
        refresh: () => desktopOnly(),
        forget: () => desktopOnly(),
        onChanged: () => () => {},
      },
      search: () => desktopOnly(),
      ask: () => desktopOnly(),
      summariseWeek: () => desktopOnly(),
      stop: async () => {},
      onAsk: () => () => {},
      code: { explain: () => desktopOnly(), fix: () => desktopOnly(), suggest: () => desktopOnly() },
      mindMap: () => desktopOnly(),
    },
    vault: {
      info: async () => ({ path: fs.root }),
      choose: async () => null,
      confirmChoice: async () => null,
      reveal: async () => fs.root,
      // The web app: one .zip of the whole vault, handed to the browser as a download. The phone keeps its
      // files in Documents/Paroh, where a sync app or the Files app already reaches them.
      export: async () => {
        if (!download) return desktopOnly();
        try {
          const files = await collectVaultFiles(fs);
          const zip = makeZip(files);
          const name = `Paroh-export-${stamp()}.zip`;
          download(name, zip, 'application/zip');
          return ok({ path: `Downloads/${name}`, files: files.length, bytes: zip.length });
        } catch (e) {
          return err(`Export did not finish: ${(e as Error).message}. Your journal itself is untouched.`);
        }
      },
      import: () => desktopOnly(),
      onExportProgress: () => () => {},
      onChanged: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
}
