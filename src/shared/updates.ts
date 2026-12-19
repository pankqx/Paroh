/** In-app updates from the repository's GitHub Releases. Off until the person turns them on. */

export type UpdatePhase =
  /** This copy can't update itself: a development build, or a store that updates Paroh for you. */
  | { phase: 'unsupported'; reason: string }
  | { phase: 'off' }
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'current'; checkedAt: string }
  | { phase: 'available'; version: string; notes: string | null; megabytes: number | null }
  | { phase: 'downloading'; version: string; percent: number }
  | { phase: 'ready'; version: string }
  | { phase: 'error'; message: string };

export type UpdateStatus = UpdatePhase & {
  /** The version running now. */
  current: string;
  /** How the update is put in place, so the page can say what will happen. */
  installer: 'deb' | 'appimage' | 'windows' | null;
  /**
   * Update by itself: a new version downloads in the background as soon as it is found, and (except for the .deb,
   * which needs Ubuntu's password) installs when Paroh closes. Off means every step waits for a click.
   */
  auto: boolean;
};

/** Where Paroh looks: the same public repository its code lives in. */
export const RELEASES_URL = 'https://github.com/pankqx/Paroh/releases';
