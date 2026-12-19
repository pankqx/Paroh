import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ BrowserWindow: class {}, ipcMain: { handle: vi.fn() } }));
const { frameOptions } = await import('../../src/main/windowFrame');

describe('frameOptions (Paroh draws its own window buttons)', () => {
  it('drops the system frame on Linux and Windows, where Paroh shows its own lights', () => {
    expect(frameOptions('linux')).toEqual({ frame: false });
    expect(frameOptions('win32')).toEqual({ frame: false });
  });
  it('keeps the native traffic lights on macOS, set into the page', () => {
    expect(frameOptions('darwin')).toMatchObject({ titleBarStyle: 'hiddenInset' });
  });
});
