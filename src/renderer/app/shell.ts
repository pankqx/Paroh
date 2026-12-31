/** Where this copy of Paroh runs. The mobile build serves Android, iPhone and the web app; Capacitor names which. */
export type AppShell = 'desktop' | 'android' | 'ios' | 'web';

export function appShell(): AppShell {
  if (window.paroh.platform !== 'mobile') return 'desktop';
  const platform = (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  return platform === 'android' || platform === 'ios' ? platform : 'web';
}

/**
 * Voice typing (Whisper) and the quick-note window exist only in the desktop app: the phone and web
 * builds leave the speech runtime out. Screens use this to hide those controls instead of offering a dead end.
 */
export function hasVoiceTyping(): boolean {
  return appShell() === 'desktop';
}

/** Where the journal lives, in words for the sidebar: a folder on desktop and the phone, the browser on the web. */
export function vaultLabel(path: string): string {
  return appShell() === 'web' ? 'Kept in this browser' : path;
}

/** The neural read-aloud voice (Kokoro) downloads its model through the desktop app only. */
export function hasNeuralVoice(): boolean {
  return appShell() === 'desktop';
}
