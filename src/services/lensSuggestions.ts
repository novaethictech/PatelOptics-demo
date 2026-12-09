import { useSyncExternalStore } from 'react';

const key = 'patel-optics-demo:lens-suggestions:v1';
const changed = 'patel-optics-demo:lens-suggestions-changed';
const defaults = ['Single vision', 'Bifocal', 'Progressive', 'Blue cut', 'Photochromic', 'Included / plano'];
let cached: string | null | undefined;
let values = defaults;
let memoryOnly = false;
function read() {
  if (memoryOnly) return values;
  try {
    const text = localStorage.getItem(key);
    if (text !== cached) {
      cached = text;
      const parsed: unknown = text === null ? defaults : JSON.parse(text);
      values = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && !!item.trim()).slice(0, 100) : defaults;
    }
  } catch { memoryOnly = true; }
  return values;
}
function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) { cached = undefined; memoryOnly = false; listener(); } };
  window.addEventListener(changed, listener); window.addEventListener('storage', onStorage);
  return () => { window.removeEventListener(changed, listener); window.removeEventListener('storage', onStorage); };
}
export const useLensSuggestions = () => useSyncExternalStore(subscribe, read);
export function setLensSuggestions(next: string[]) {
  values = next; cached = JSON.stringify(next);
  try { localStorage.setItem(key, cached); memoryOnly = false; }
  catch { memoryOnly = true; }
  window.dispatchEvent(new Event(changed));
  return !memoryOnly;
}
