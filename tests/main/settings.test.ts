import { describe, expect, it, vi } from 'vitest';

// settings.ts asks Electron for the home folder; a fake one is enough here.
vi.mock('electron', () => ({ app: { getPath: () => '/home/pank/snap/paroh/7' } }));

const { realHome } = await import('../../src/main/settings');

describe('realHome', () => {
  it('uses the real home folder inside the snap, so the vault outlives each snap revision', () => {
    expect(realHome({ SNAP: '/snap/paroh/7', SNAP_REAL_HOME: '/home/pank' })).toBe('/home/pank');
  });
  it('uses the normal home folder outside a snap', () => {
    expect(realHome({ SNAP_REAL_HOME: '/home/pank' })).toBe('/home/pank/snap/paroh/7');
    expect(realHome({})).toBe('/home/pank/snap/paroh/7');
  });
});
