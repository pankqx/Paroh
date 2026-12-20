import { describe, expect, it, vi } from 'vitest';

const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, listener: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(channel, listener),
  },
}));
const { ipcMain } = await import('electron');
const { guardIpc, isOwnPage } = await import('../../src/main/ipcGuard');
const { resolve } = await import('node:path');
const { pathToFileURL } = await import('node:url');

// Real paths for whichever system runs the tests (C:\… on Windows, /… elsewhere).
const FILE = resolve('snap', 'paroh', '4', 'resources', 'app.asar', 'out', 'renderer', 'index.html');
const SPACED = resolve('home', 'me', 'My Apps', 'out', 'renderer', 'index.html');
const url = (path: string, hash = '') => pathToFileURL(path).href + hash;

describe('isOwnPage (only Paroh’s own page may call into the main process)', () => {
  it('accepts the app’s own page, with or without a #hash (quick note, Today panel)', () => {
    expect(isOwnPage(url(FILE), FILE)).toBe(true);
    expect(isOwnPage(url(FILE, '#quick-note'), FILE)).toBe(true);
    expect(isOwnPage(url(SPACED, '#today-panel'), SPACED)).toBe(true);
  });
  it('refuses any other file, any web page and a missing address', () => {
    expect(isOwnPage(url(resolve('tmp', 'evil.html')), FILE)).toBe(false);
    expect(isOwnPage('https://example.com/', FILE)).toBe(false);
    expect(isOwnPage('data:text/html,hi', FILE)).toBe(false);
    expect(isOwnPage(undefined, FILE)).toBe(false);
    expect(isOwnPage('not a url', FILE)).toBe(false);
  });
  it('trusts the dev server only when one is given (never in an installed app)', () => {
    expect(isOwnPage('http://localhost:5173/#quick-note', FILE, 'http://localhost:5173')).toBe(true);
    expect(isOwnPage('http://localhost:5173/', FILE)).toBe(false);
    expect(isOwnPage('http://localhost:9999/', FILE, 'http://localhost:5173')).toBe(false);
  });
});

describe('guardIpc', () => {
  it('runs a handler for Paroh’s page and refuses one from anywhere else', async () => {
    guardIpc(FILE);
    const listener = vi.fn(() => 'answer');
    ipcMain.handle('test:channel', listener);
    const handler = handlers.get('test:channel')!;
    expect(await handler({ senderFrame: { url: url(FILE) } }, 1)).toBe('answer');
    expect(listener).toHaveBeenCalledWith(expect.anything(), 1);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => handler({ senderFrame: { url: 'https://example.com/' } })).toThrow(/not a Paroh page/);
    expect(() => handler({ senderFrame: null })).toThrow(/not a Paroh page/);
    expect(listener).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });
});
