import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { UpdateStatus } from '../../src/shared/updates';
import { describeUpdateError, installerKind, plainNotes, unsupportedReason, UpdateService, type UpdateEnvironment, type Updater } from '../../src/main/updates';

const deb: UpdateEnvironment = { packaged: true, platform: 'linux', env: {}, windowsStore: false, packageType: 'deb', hasFeed: true };

class FakeUpdater extends EventEmitter implements Updater {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  logger: unknown = console;
  checks = 0;
  downloads = 0;
  installs: [boolean | undefined, boolean | undefined][] = [];
  next: 'none' | 'available' | 'fail' = 'available';
  async checkForUpdates() {
    this.checks++;
    this.emit('checking-for-update');
    if (this.next === 'fail') throw new Error('getaddrinfo ENOTFOUND api.github.com');
    if (this.next === 'none') this.emit('update-not-available', { version: '0.1.0' });
    else this.emit('update-available', { version: '0.2.0', releaseNotes: '<p>Paroh 2.</p><ul><li>Local AI</li><li>Neural voice &amp; more</li></ul>', files: [{ url: 'Paroh-0.2.0-amd64.deb', size: 108_000_000 }, { url: 'Paroh-0.2.0-x86_64.AppImage', size: 150_000_000 }] });
    return null;
  }
  async downloadUpdate() {
    this.downloads++;
    this.emit('download-progress', { percent: 41.6 });
    this.emit('update-downloaded', { version: '0.2.0' });
    return [];
  }
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean) {
    this.installs.push([isSilent, isForceRunAfter]);
  }
}

function setup(env: UpdateEnvironment = deb, enabled = false, autoOn = false) {
  const fake = new FakeUpdater();
  const seen: UpdateStatus[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  let on = enabled;
  let auto = autoOn;
  const loadUpdater = vi.fn(async () => fake);
  const service = new UpdateService({
    current: '0.1.0',
    environment: env,
    loadUpdater,
    isEnabled: async () => on,
    setEnabled: async (v) => {
      on = v;
    },
    isAuto: async () => auto,
    setAuto: async (v) => {
      auto = v;
    },
    onChange: (s) => seen.push(s),
    now: () => new Date('2026-12-14T10:00:00Z'),
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      (t as { cleared: boolean }).cleared = true;
    },
  });
  return { fake, seen, timers, service, loadUpdater, isOn: () => on, isAuto: () => auto };
}

describe('in-app updates', () => {
  it('says why a copy cannot update itself', () => {
    expect(unsupportedReason({ ...deb, packaged: false })).toMatch(/development build/);
    expect(unsupportedReason({ ...deb, env: { SNAP: '/snap/paroh/1' } })).toMatch(/Snap Store/);
    expect(unsupportedReason({ ...deb, platform: 'win32', windowsStore: true })).toMatch(/Microsoft Store/);
    expect(unsupportedReason({ ...deb, hasFeed: false })).toMatch(/does not know where its releases are/);
    expect(unsupportedReason(deb)).toBeNull();
    expect(installerKind(deb)).toBe('deb');
    expect(installerKind({ ...deb, packageType: null, env: { APPIMAGE: '/home/me/Paroh.AppImage' } })).toBe('appimage');
    expect(installerKind({ ...deb, platform: 'win32', packageType: null })).toBe('windows');
  });

  it('stays off, and never loads the updater, until it is switched on', async () => {
    const { service, loadUpdater, timers, fake } = setup();
    await service.start();
    expect(service.status()).toMatchObject({ phase: 'off', current: '0.1.0', installer: 'deb' });
    await service.check();
    expect(loadUpdater).not.toHaveBeenCalled();
    expect(timers).toHaveLength(0);
    expect(fake.checks).toBe(0);
  });

  it('checks when switched on, then shortly after start and every six hours', async () => {
    const { service, timers, fake, isOn } = setup();
    await service.setEnabled(true);
    await vi.waitFor(() => expect(fake.checks).toBe(1));
    expect(isOn()).toBe(true);
    expect(fake.autoDownload).toBe(false);
    expect(fake.autoInstallOnAppQuit).toBe(false);
    expect(fake.logger).toBeNull();
    expect(timers.map((t) => t.ms)).toEqual([30_000, 6 * 60 * 60 * 1000]);
    timers[1].fn();
    await vi.waitFor(() => expect(fake.checks).toBe(2));
    expect(timers).toHaveLength(3);
    await service.setEnabled(false);
    // The first check and the next six-hourly one are cancelled; the one that already ran is gone anyway.
    expect([timers[0].cleared, timers[2].cleared]).toEqual([true, true]);
    expect(service.status().phase).toBe('off');
  });

  it('downloads and installs only when asked, with plain release notes and size', async () => {
    const { service, fake, seen } = setup(deb, true);
    await service.start();
    await service.check();
    expect(service.status()).toMatchObject({ phase: 'available', version: '0.2.0', megabytes: 108, notes: 'Paroh 2.\n• Local AI\n• Neural voice & more' });
    expect(fake.downloads).toBe(0);
    await service.download();
    expect(seen.some((s) => s.phase === 'downloading' && s.percent === 42)).toBe(true);
    expect(service.status()).toMatchObject({ phase: 'ready', version: '0.2.0' });
    // A check while an update is ready leaves it ready.
    await service.check();
    expect(fake.checks).toBe(1);
    service.install();
    expect(fake.installs).toEqual([[false, true]]);
  });

  it('updates by itself: downloads as soon as a version is found, and installs on close where no password is needed', async () => {
    const appImage: UpdateEnvironment = { ...deb, packageType: null, env: { APPIMAGE: '/home/me/Paroh.AppImage' } };
    const { service, fake } = setup(appImage, true, true);
    await service.start();
    expect(service.status().auto).toBe(true);
    await service.check();
    await vi.waitFor(() => expect(service.status()).toMatchObject({ phase: 'ready', version: '0.2.0', installer: 'appimage' }));
    expect(fake.downloads).toBe(1);
    expect(fake.autoInstallOnAppQuit).toBe(true);
    // Switching it off keeps the downloaded version but stops the install on close.
    await service.setAuto(false);
    expect(fake.autoInstallOnAppQuit).toBe(false);
    expect(service.status()).toMatchObject({ phase: 'ready', auto: false });
  });

  it('never installs the .deb on close, because Ubuntu would ask for the password after the window has gone', async () => {
    const { service, fake } = setup(deb, true, true);
    await service.start();
    await service.check();
    await vi.waitFor(() => expect(service.status().phase).toBe('ready'));
    expect(fake.autoInstallOnAppQuit).toBe(false);
    expect(fake.installs).toEqual([]);
  });

  it('switching "update by itself" on starts the download of a version already found', async () => {
    const { service, fake, isAuto } = setup(deb, true, false);
    await service.start();
    await service.check();
    expect(service.status().phase).toBe('available');
    expect(fake.downloads).toBe(0);
    await service.setAuto(true);
    expect(isAuto()).toBe(true);
    await vi.waitFor(() => expect(service.status().phase).toBe('ready'));
    expect(fake.downloads).toBe(1);
  });

  it('reports "up to date" and errors in plain words', async () => {
    const { service, fake } = setup(deb, true);
    await service.start();
    fake.next = 'none';
    await service.check();
    expect(service.status()).toMatchObject({ phase: 'current', checkedAt: '2026-12-14T10:00:00.000Z' });
    fake.next = 'fail';
    await service.check();
    expect(service.status()).toMatchObject({ phase: 'error', message: 'Paroh couldn’t reach GitHub. Check your internet connection and try again.' });
    expect(describeUpdateError('Command failed: pkexec ... Request dismissed')).toMatch(/password prompt was closed/);
    expect(describeUpdateError('sha512 checksum mismatch, expected abc')).toMatch(/didn’t match its checksum/);
    expect(describeUpdateError('Unable to find latest version on GitHub')).toMatch(/no published release/);
  });

  it('does nothing for copies a store keeps up to date', async () => {
    const { service, loadUpdater } = setup({ ...deb, env: { SNAP: '/snap/paroh/3' } }, true);
    await service.start();
    await service.setEnabled(true);
    await service.check();
    expect(service.status()).toMatchObject({ phase: 'unsupported', installer: null });
    expect(loadUpdater).not.toHaveBeenCalled();
  });

  it('turns GitHub release notes into plain text', () => {
    expect(plainNotes('<h2>New</h2><p>One &lt;two&gt;</p>')).toBe('New\nOne <two>');
    expect(plainNotes([{ note: '<p>a</p>' }, { note: null }])).toBe('a');
    expect(plainNotes(null)).toBeNull();
  });
});
