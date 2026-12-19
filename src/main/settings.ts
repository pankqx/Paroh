import { app } from 'electron';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWrite } from './vault/atomicWrite';

/** App-level settings, kept in Electron's userData folder and never in the vault (feature-specifications.md §12). */
export interface AppSettings {
  vaultPath?: string;
  onboarded?: boolean;
  /** Keyed per feature, never one global AI flag; a missing key means off. */
  aiFeatures?: Record<string, boolean>;
  /** The Ollama model picked for each job (chat, embed, quick, code); a missing one means Paroh chooses. */
  aiModels?: Record<string, string>;
  /** Daily reminder, local time `HH:MM`; absent means no reminder. */
  reminderTime?: string;
  /** Ask GitHub for new releases; absent means off. */
  checkForUpdates?: boolean;
  /** Once checking is on, download new versions by themselves and install them on close; absent means on. */
  autoUpdate?: boolean;
  /** Paroh's icon in Ubuntu's top bar; absent means on. */
  trayIcon?: boolean;
}

const settingsPath = () => join(app.getPath('userData'), 'settings.json');

export async function readSettings(): Promise<AppSettings> {
  try {
    return JSON.parse(await readFile(settingsPath(), 'utf8')) as AppSettings;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('settings.json unreadable, using defaults:', (e as Error).message);
    return {};
  }
}

export async function writeSettings(settings: AppSettings): Promise<void> {
  await mkdir(app.getPath('userData'), { recursive: true });
  await atomicWrite(settingsPath(), JSON.stringify(settings, null, 2));
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const next = { ...(await readSettings()), ...patch };
  await writeSettings(next);
  return next;
}

/** PAROH_VAULT overrides everything (dev and tests); otherwise ~/Paroh until the user picks a folder. */
export async function resolveVaultPath(): Promise<string> {
  if (process.env.PAROH_VAULT) return process.env.PAROH_VAULT;
  return (await readSettings()).vaultPath ?? join(realHome(), 'Paroh');
}

/**
 * The person's own home folder. Inside a Snap, HOME points at the snap's private folder
 * (~/snap/paroh/<revision>), which is hidden and tied to one version, so the journal goes in the real one.
 */
export function realHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.SNAP && env.SNAP_REAL_HOME ? env.SNAP_REAL_HOME : app.getPath('home');
}

/** Someone who already picked a folder, or a dev/test run with PAROH_VAULT, skips onboarding. */
export function isOnboarded(settings: AppSettings): boolean {
  return Boolean(process.env.PAROH_VAULT || settings.onboarded || settings.vaultPath);
}
