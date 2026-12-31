/** Where this copy of Paroh runs. The mobile build serves Android, iPhone and the web app; Capacitor names which. */
export type AppShell = 'desktop' | 'android' | 'ios' | 'web';

export function appShell(): AppShell {
  if (window.paroh.platform !== 'mobile') return 'desktop';
  const platform = (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  return platform === 'android' || platform === 'ios' ? platform : 'web';
}
