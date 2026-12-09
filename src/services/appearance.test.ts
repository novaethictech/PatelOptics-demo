import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
it.each([false, true])('starts Sunlit Cobalt with an old dark preference and OS dark=%s', async dark => {
  const values = new Map([['patel-optics-demo:appearance', JSON.stringify({ theme: 'dark', compact: false })]]);
  const dataset: Record<string, string> = {};
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) });
  vi.stubGlobal('window', { addEventListener: vi.fn(), matchMedia: () => ({ matches: dark }) });
  vi.stubGlobal('document', { documentElement: { dataset }, querySelector: () => null });
  const appearance = await import('./appearance');
  appearance.applyStartupAppearance();
  expect(dataset).toMatchObject({ theme: 'sunlit-cobalt', themeMode: 'light' });
  expect(JSON.parse(values.get('patel-optics-demo:appearance')!)).toMatchObject({ compact: false });
  appearance.setDeviceAppearance({ theme: 'dark' });
  appearance.applyStartupAppearance();
  expect(dataset.theme).toBe('dark');
  appearance.setDeviceAppearance(null);
  appearance.applyStartupAppearance();
  expect(dataset.theme).toBe('sunlit-cobalt');
});
