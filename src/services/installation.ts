import { useSyncExternalStore } from 'react';
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let event: InstallEvent | null = null;
let state: 'unavailable' | 'available' | 'dismissed' | 'installing' | 'installed' = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone ? 'installed' : 'unavailable';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(fn => fn());
const setState = (next: typeof state) => { state = next; emit(); };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); event = e as InstallEvent; state = 'available'; emit(); });
window.addEventListener('appinstalled', () => { event = null; state = 'installed'; emit(); });
export function useInstallation() { return useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => state); }
export async function promptInstallation() {
  const captured = event;
  if (!captured) return state;
  event = null;
  setState('installing');
  let choice: { outcome: string };
  try { await captured.prompt(); choice = await captured.userChoice; }
  catch (reason) { state = 'unavailable'; emit(); throw reason; }
  // Prompt acceptance is a request; only appinstalled confirms installation.
  if (state !== 'installed') state = choice.outcome === 'accepted' ? 'installing' : 'dismissed';
  emit(); return state;
}
