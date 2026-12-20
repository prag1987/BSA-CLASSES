// "Install app" on Android: Chrome offers to install the web app (it becomes a real app icon, opens
// full screen, no browser bar). We keep Chrome's prompt and show it when the parent taps our button.
type PromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let saved: PromptEvent | null = null;
const subs = new Set<() => void>();

export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as PromptEvent; subs.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { saved = null; subs.forEach((f) => f()); });
}
export const canInstall = () => !!saved;
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export function onInstallChange(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
export async function installApp() {
  if (!saved) return false;
  await saved.prompt();
  const { outcome } = await saved.userChoice;
  saved = null; subs.forEach((f) => f());
  return outcome === 'accepted';
}
