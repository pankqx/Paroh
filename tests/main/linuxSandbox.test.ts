import { describe, expect, it } from 'vitest';
import { appImageNeedsNoSandbox, USERNS_RESTRICTION } from '../../src/main/linuxSandbox';

const restricted = (path: string) => (path === USERNS_RESTRICTION ? '1\n' : '');
const open = () => '0\n';
const missing = () => {
  throw new Error('ENOENT');
};

describe('AppImage sandbox on Ubuntu 22.04 / 24.04 / 26.04', () => {
  it('keeps the sandbox for the .deb, even where user namespaces are restricted', () => {
    expect(appImageNeedsNoSandbox('linux', {}, restricted)).toBe(false);
  });
  it('drops it only for an AppImage on a system that restricts user namespaces (24.04+)', () => {
    expect(appImageNeedsNoSandbox('linux', { APPIMAGE: '/home/me/Paroh.AppImage' }, restricted)).toBe(true);
  });
  it('keeps it for an AppImage on 22.04, where the setting is off or missing', () => {
    expect(appImageNeedsNoSandbox('linux', { APPIMAGE: '/x.AppImage' }, open)).toBe(false);
    expect(appImageNeedsNoSandbox('linux', { APPIMAGE: '/x.AppImage' }, missing)).toBe(false);
  });
  it('never touches Windows or macOS', () => {
    expect(appImageNeedsNoSandbox('win32', { APPIMAGE: 'x' }, restricted)).toBe(false);
  });
});
