import { useSyncExternalStore } from 'react';
import type { ShopSettings } from '../types';
import { allThemes, defaultTheme, resolveTheme, themeModeFor, workspaceTheme } from '../data/themes';

type Preference = Partial<Pick<ShopSettings, 'theme' | 'compact'>>;
const key = 'patel-optics-demo:appearance';
let preference: Preference = {};
let persistenceError = '';
const listeners = new Set<() => void>();
function read(raw: string | null): Preference {
  try { const p = JSON.parse(raw || '{}'); return { ...(p.theme === 'system' || p.theme === 'patel-optics-auto' || allThemes.some(t => t.id === p.theme) ? { theme: p.theme } : {}), ...(typeof p.compact === 'boolean' ? { compact: p.compact } : {}) }; } catch { return {}; }
}
// Every fresh app session starts in Sunlit Cobalt, independent of a previous or OS mode.
try { preference = { ...read(localStorage.getItem(key)), theme: defaultTheme }; localStorage.setItem(key, JSON.stringify(preference)); } catch { preference = { theme: defaultTheme }; }
window.addEventListener('storage', event => { if (event.key === key) { preference = read(event.newValue); listeners.forEach(fn => fn()); } });
/** One resolver is used at startup and for live device appearance changes. */
export function applyDocumentTheme(theme: ShopSettings['theme'], prefersDark: boolean) {
  const resolved = resolveTheme(theme, prefersDark);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = themeModeFor(resolved) || 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', allThemes.find(option => option.id === resolved)!.surface);
  try { localStorage.setItem('patel-optics-demo:last-theme', theme); } catch { /* Appearance works without storage. */ }
}
export function applyStartupAppearance() {
  applyDocumentTheme(preference.theme || defaultTheme, window.matchMedia('(prefers-color-scheme: dark)').matches);
}
export function setDeviceAppearance(change: Preference | null) {
  preference = change === null ? { theme: defaultTheme } : { ...preference, ...change };
  try { if (change === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(preference)); persistenceError = ''; }
  catch { persistenceError = 'Appearance applies for this session. This browser could not save the preference.'; }
  listeners.forEach(fn => fn()); return persistenceError;
}
export function useAppearance(defaults: Pick<ShopSettings, 'theme' | 'compact' | 'appearanceDefaultVersion'>) {
  const overrides = useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => preference);
  return { ...defaults, theme: workspaceTheme(defaults), ...overrides, overridden: Object.keys(overrides).length > 0 };
}
