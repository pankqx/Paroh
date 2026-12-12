/**
 * Ubuntu 24.04 and newer use AppArmor to block unprivileged user namespaces, which Chromium's sandbox needs.
 * The .deb installs an AppArmor profile for Paroh (electron-builder does this), so there the sandbox keeps working.
 * An AppImage cannot install a profile, so on those systems it would close at start with a sandbox error.
 * Only in that one case do we start without Chromium's process sandbox; context isolation stays on.
 */
export const USERNS_RESTRICTION = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns';

export function appImageNeedsNoSandbox(platform: string, env: Record<string, string | undefined>, readFile: (path: string) => string): boolean {
  if (platform !== 'linux' || !env.APPIMAGE) return false;
  try {
    return readFile(USERNS_RESTRICTION).trim() === '1';
  } catch {
    // No such setting (Ubuntu 22.04 and other distributions): the normal sandbox works.
    return false;
  }
}
