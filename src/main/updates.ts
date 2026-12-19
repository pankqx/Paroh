/**
 * In-app updates. Off until the person turns them on in Settings, because checking means asking GitHub for the
 * newest release. When on, Paroh checks shortly after it starts and every six hours. With "Update by itself" on
 * (the default once checking is on) a new version downloads in the background, Paroh shows a calm "ready, restart"
 * card, and the AppImage and Windows builds also install it when Paroh closes. The .deb installs only after a click,
 * because Ubuntu asks for the password and a prompt after the window has closed would be a surprise. With it off,
 * downloading and installing wait for a click. The work is done by electron-updater: it reads the
 * release's latest-linux.yml / latest.yml, checks the download against the SHA-512 listed there, and installs it
 * (`dpkg -i` through Ubuntu's password prompt for the .deb, the installer on Windows), then restarts Paroh.
 * Copies from the Snap Store or the Microsoft Store are updated by the store, so the updater stays off there.
 */
import type { UpdatePhase, UpdateStatus } from '../shared/updates';

/** The few parts of electron-updater's AppUpdater that Paroh uses, so tests can pass a stand-in. */
export interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  logger: unknown;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
  // Event payloads differ per event (UpdateInfo, ProgressInfo, Error); each handler below names its own.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(event: string, listener: (...args: any[]) => void): unknown;
}

interface UpdateInfoLike {
  version: string;
  releaseNotes?: string | { note: string | null }[] | null;
  files?: { url: string; size?: number }[];
}

export interface UpdateEnvironment {
  packaged: boolean;
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  windowsStore: boolean;
  /** What electron-builder wrote into resources/package-type ("deb" for the .deb), or null. */
  packageType: string | null;
  /** Whether resources/app-update.yml exists, i.e. this build knows where its releases are. */
  hasFeed: boolean;
}

/** Why this copy can't update itself, or null when it can. */
export function unsupportedReason(e: UpdateEnvironment): string | null {
  if (!e.packaged) return 'Updates work in the installed app. This is a development build; use git pull.';
  if (e.env.SNAP) return 'This copy comes from the Snap Store, which keeps Paroh up to date for you.';
  if (e.windowsStore) return 'This copy comes from the Microsoft Store, which keeps Paroh up to date for you.';
  if (e.env.FLATPAK_ID) return 'This copy comes from Flathub, which keeps Paroh up to date for you.';
  if (e.platform !== 'linux' && e.platform !== 'win32') return 'Updates from inside Paroh are not available on this system yet.';
  if (!e.hasFeed) return 'This build does not know where its releases are, so it can’t update itself.';
  return null;
}

export function installerKind(e: UpdateEnvironment): UpdateStatus['installer'] {
  if (e.platform === 'win32') return 'windows';
  if (e.platform !== 'linux') return null;
  if (e.packageType === 'deb') return 'deb';
  return e.env.APPIMAGE ? 'appimage' : null;
}

/** Release notes as plain text: GitHub sends them as HTML. */
export function plainNotes(notes: UpdateInfoLike['releaseNotes']): string | null {
  const raw = Array.isArray(notes) ? notes.map((n) => n.note ?? '').join('\n\n') : (notes ?? '');
  const text = raw
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text ? text.slice(0, 4000) : null;
}

/** Network and GitHub errors in plain words; the raw message stays at the end for reports. */
export function describeUpdateError(message: string): string {
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|net::ERR_|getaddrinfo|socket hang up/i.test(message)) {
    return 'Paroh couldn’t reach GitHub. Check your internet connection and try again.';
  }
  if (/404|Unable to find latest version|No published versions|Cannot find latest/i.test(message)) {
    return 'There’s no published release to update to yet.';
  }
  if (/sha512 checksum mismatch|checksum/i.test(message)) return 'The download didn’t match its checksum, so it wasn’t installed. Try again.';
  if (/pkexec|authentication|Request dismissed|Not authorized|exit code 126|code 127/i.test(message)) {
    return 'The update wasn’t installed: the password prompt was closed. Your version is unchanged; you can install again.';
  }
  if (/rate limit|403/i.test(message)) return 'GitHub asked Paroh to slow down. Try again in an hour.';
  return `The update stopped: ${message.split('\n')[0].slice(0, 200)}`;
}

const SIX_HOURS = 6 * 60 * 60 * 1000;
const FIRST_CHECK = 30 * 1000;

export interface UpdateServiceOptions {
  current: string;
  environment: UpdateEnvironment;
  /** Loads electron-updater only when it's needed, so a copy with updates off never touches it. */
  loadUpdater: () => Promise<Updater>;
  isEnabled: () => Promise<boolean>;
  setEnabled: (on: boolean) => Promise<void>;
  /** "Update by itself". Read once at start-up and kept in memory. */
  isAuto: () => Promise<boolean>;
  setAuto: (on: boolean) => Promise<void>;
  onChange: (status: UpdateStatus) => void;
  now?: () => Date;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export class UpdateService {
  private phase: UpdatePhase;
  private updater: Updater | null = null;
  private timers: { first: unknown; repeat: unknown } | null = null;
  private readonly reason: string | null;
  private auto = false;

  constructor(private opts: UpdateServiceOptions) {
    this.reason = unsupportedReason(opts.environment);
    this.phase = this.reason ? { phase: 'unsupported', reason: this.reason } : { phase: 'off' };
  }

  status(): UpdateStatus {
    return { ...this.phase, current: this.opts.current, installer: this.reason ? null : installerKind(this.opts.environment), auto: this.auto };
  }

  /** Reads the settings once at start-up; schedules checks when they're on. */
  async start(): Promise<void> {
    if (this.reason) return;
    this.auto = await this.opts.isAuto();
    if (await this.opts.isEnabled()) {
      this.set({ phase: 'idle' });
      this.schedule();
    }
  }

  async setEnabled(on: boolean): Promise<UpdateStatus> {
    if (this.reason) return this.status();
    await this.opts.setEnabled(on);
    this.stopTimers();
    if (on) {
      this.set({ phase: 'idle' });
      this.schedule();
      void this.check();
    } else {
      this.set({ phase: 'off' });
    }
    return this.status();
  }

  /** Turns "Update by itself" on or off. Switching it on with a version already found starts its download. */
  async setAuto(on: boolean): Promise<UpdateStatus> {
    if (this.reason) return this.status();
    await this.opts.setAuto(on);
    this.auto = on;
    if (this.updater) this.updater.autoInstallOnAppQuit = this.installsOnQuit();
    this.opts.onChange(this.status());
    if (on && this.phase.phase === 'available') void this.download();
    return this.status();
  }

  async check(): Promise<UpdateStatus> {
    if (this.reason || !(await this.opts.isEnabled())) return this.status();
    // A check never interrupts a download or throws away one that's ready.
    if (this.phase.phase === 'downloading' || this.phase.phase === 'ready' || this.phase.phase === 'checking') return this.status();
    this.set({ phase: 'checking' });
    try {
      await (await this.ensureUpdater()).checkForUpdates();
    } catch (e) {
      this.fail(e);
    }
    return this.status();
  }

  async download(): Promise<UpdateStatus> {
    if (this.phase.phase !== 'available') return this.status();
    this.set({ phase: 'downloading', version: this.phase.version, percent: 0 });
    try {
      await (await this.ensureUpdater()).downloadUpdate();
    } catch (e) {
      this.fail(e);
    }
    return this.status();
  }

  /** Installs the downloaded version and restarts Paroh. On Ubuntu this asks for the password once. */
  install(): UpdateStatus {
    if (this.phase.phase !== 'ready' || !this.updater) return this.status();
    this.updater.quitAndInstall(false, true);
    return this.status();
  }

  dispose(): void {
    this.stopTimers();
  }

  private async ensureUpdater(): Promise<Updater> {
    if (this.updater) return this.updater;
    const u = await this.opts.loadUpdater();
    if (this.updater) return this.updater;
    // Nothing downloads or installs without a click.
    u.autoDownload = false;
    u.autoInstallOnAppQuit = false;
    u.logger = null;
    u.on('checking-for-update', () => this.set({ phase: 'checking' }));
    u.on('update-not-available', () => this.set({ phase: 'current', checkedAt: (this.opts.now?.() ?? new Date()).toISOString() }));
    u.on('update-available', (info: UpdateInfoLike) => {
      const ext = { windows: '.exe', appimage: '.AppImage', deb: '.deb' }[this.status().installer ?? 'deb'];
      const file = info.files?.find((f) => f.url.endsWith(ext));
      this.set({ phase: 'available', version: info.version, notes: plainNotes(info.releaseNotes), megabytes: file?.size ? Math.round(file.size / 1_000_000) : null });
      if (this.auto) void this.download();
    });
    u.on('download-progress', (p: { percent: number }) => {
      if (this.phase.phase === 'downloading') this.set({ ...this.phase, percent: Math.max(0, Math.min(100, Math.round(p.percent))) });
    });
    u.on('update-downloaded', (info: UpdateInfoLike) => {
      u.autoInstallOnAppQuit = this.installsOnQuit();
      this.set({ phase: 'ready', version: info.version });
    });
    u.on('error', (e: Error) => this.fail(e));
    this.updater = u;
    return u;
  }

  /** Install on close only when updating by itself, and never for the .deb (its password prompt needs a person there). */
  private installsOnQuit(): boolean {
    const kind = this.status().installer;
    return this.auto && (kind === 'windows' || kind === 'appimage');
  }

  private schedule(): void {
    const setTimer = this.opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    const timers = { first: setTimer(() => void this.check(), FIRST_CHECK), repeat: null as unknown };
    const repeat = () => {
      void this.check();
      timers.repeat = setTimer(repeat, SIX_HOURS);
    };
    timers.repeat = setTimer(repeat, SIX_HOURS);
    this.timers = timers;
  }

  private stopTimers(): void {
    const clear = this.opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    if (this.timers) {
      clear(this.timers.first);
      clear(this.timers.repeat);
    }
    this.timers = null;
  }

  private fail(e: unknown): void {
    this.set({ phase: 'error', message: describeUpdateError((e as Error)?.message ?? String(e)) });
  }

  private set(phase: UpdatePhase): void {
    this.phase = phase;
    this.opts.onChange(this.status());
  }
}
