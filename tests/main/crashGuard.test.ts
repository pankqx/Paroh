import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { on: vi.fn() } }));
const { shouldReload } = await import('../../src/main/crashGuard');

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
