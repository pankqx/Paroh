import { Capacitor } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { CapacitorVaultFs } from './CapacitorVaultFs';
import { createMobileApi } from './mobileApi';

declare const __APP_VERSION__: string;

/**
 * In a plain browser (the web app) the vault lives in IndexedDB. Ask the browser to keep it when space runs low,
 * and install the offline cache so Paroh opens without a connection. Neither step is needed in the native apps.
 */
function startWebApp(): void {
  void navigator.storage?.persist?.().catch(() => undefined);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

// The phone has no main process: install `window.paroh` first, then start the same React app as the desktop.
async function start(): Promise<void> {
  try {
    // Android 9 and older ask for storage access at runtime; newer versions need nothing for our own files.
    if (Capacitor.isNativePlatform()) await Filesystem.requestPermissions().catch(() => undefined);
    else startWebApp();
    window.paroh = await createMobileApi(new CapacitorVaultFs(), __APP_VERSION__);
  } catch (e) {
    document.getElementById('root')!.textContent = `Paroh could not open its folder: ${(e as Error).message}`;
    return;
  }
  await import('../renderer/main');
}

void start();
