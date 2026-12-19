import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { on: vi.fn() } }));
const { keepPage, shouldReload } = await import('../../src/main/crashGuard');

describe('shouldReload (a dead page comes back instead of a blank window)', () => {
  it('reloads a page that crashed or ran out of memory', () => {
    expect(shouldReload('crashed', [], 10_000)).toBe(true);
    expect(shouldReload('oom', [], 10_000)).toBe(true);
  });
  it('leaves a page alone when it closed on purpose', () => {
    expect(shouldReload('clean-exit', [], 10_000)).toBe(false);
    expect(shouldReload('killed', [], 10_000)).toBe(false);
  });
  it('stops after three reloads in a minute, so a page that keeps dying never loops', () => {
    const now = 100_000;
    expect(shouldReload('crashed', [now - 3000, now - 2000, now - 1000], now)).toBe(false);
    expect(shouldReload('crashed', [now - 90_000, now - 80_000, now - 1000], now)).toBe(true);
  });
});

describe('keepPage (the window never leaves its page, but may reload it)', () => {
  const contents = (url: string) => ({ isDestroyed: () => false, getURL: () => url }) as unknown as Electron.WebContents;
  const run = (current: string, next: string) => {
    let stopped = false;
    keepPage(contents(current), { preventDefault: () => (stopped = true) }, next);
    return stopped;
  };
  it('lets a reload of the same page through', () => {
    expect(run('file:///app/index.html', 'file:///app/index.html')).toBe(false);
    expect(run('file:///app/index.html#today-panel', 'file:///app/index.html#today-panel')).toBe(false);
  });
  it('stops any other address', () => {
    expect(run('file:///app/index.html', 'https://example.com/')).toBe(true);
    expect(run('file:///app/index.html', 'file:///etc/passwd')).toBe(true);
  });
});
