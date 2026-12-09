import { describe, expect, it } from 'vitest';
import { isBackupChordPrefix, shortcutFor } from './shortcuts';
const event = (key: string, mods = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...mods });
describe('workspace shortcuts', () => {
  it.each([['b', '/quick-billing'], ['h', '/billing'], ['i', '/inventory'], ['l', '/barcode-labels'], ['c', '/customers'], ['o', '/customers/orders'], ['e', '/prescriptions'], ['s', '/settings']])('Alt+%s opens %s', (key, path) => {
    expect(shortcutFor(event(key, { altKey: true }))?.path).toBe(path);
  });
  it('separates full-screen Alt+F from sidebar Ctrl+Alt+F', () => {
    expect(shortcutFor(event('f', { altKey: true }))?.action).toBe('fullscreen');
    expect(shortcutFor(event('f', { ctrlKey: true, altKey: true }))?.action).toBe('sidebar');
  });
  it.each([['1', '/quick-billing'], ['2', '/overview'], ['3', '/inventory'], ['4', '/customers'], ['5', '/prescriptions'], ['6', '/expenses'], ['7', '/reports'], ['8', '/barcode-labels'], ['9', '/settings']])('Alt+%s switches to %s', (key, path) => {
    expect(shortcutFor(event(key, { altKey: true }))?.path).toBe(path);
  });
  it.each([{ altKey: true }, { ctrlKey: true }])('supports independent Alt and Ctrl history/search shortcuts: %o', mods => {
    expect(shortcutFor(event('.', mods))?.path).toBe('/billing');
    expect(shortcutFor(event('0', mods))).toMatchObject({ path: '/customers/orders', action: 'orders-search' });
    expect(isBackupChordPrefix(event('.', mods))).toBe(false);
  });
  it.each([['t', 'themes'], ['n', 'notifications'], ['f', 'sidebar']])('Ctrl+Alt+%s triggers %s', (key, action) => {
    expect(shortcutFor(event(key, { ctrlKey: true, altKey: true }))?.action).toBe(action);
  });
  it('opens scan billing, history and storage directly and recognizes the backup chord prefix', () => {
    expect(shortcutFor(event('q', { ctrlKey: true }))).toMatchObject({ path: '/billing/new?quick=1&scan=1', action: 'scan-bill' });
    expect(shortcutFor(event('h', { ctrlKey: true, altKey: true }))?.path).toBe('/billing');
    expect(shortcutFor(event('d', { ctrlKey: true, altKey: true }))?.path).toBe('/backup');
    expect(isBackupChordPrefix(event('.', { ctrlKey: true }))).toBe(false);
    expect(isBackupChordPrefix(event('.', { ctrlKey: true, altKey: true }))).toBe(true);
    expect(isBackupChordPrefix(event('.', { ctrlKey: true, repeat: true }))).toBe(false);
  });
  it.each([['b', '/quick-billing'], ['l', '/barcode-labels'], ['e', '/prescriptions?new=1'], ['i', '/inventory?new=1']])('Ctrl+%s opens %s', (key, path) => {
    expect(shortcutFor(event(key, { ctrlKey: true }))?.path).toBe(path);
  });
  it.each([['o', '/overview'], ['i', '/inventory'], ['c', '/customers'], ['r', '/reports'], ['s', '/settings'], ['l', '/barcode-labels'], ['e', '/prescriptions']])('Ctrl+Alt+%s opens %s without matching the Ctrl-only command', (key, path) => {
    expect(shortcutFor(event(key.toUpperCase(), { ctrlKey: true, altKey: true }))?.path).toBe(path);
  });
  it('shares the completed bill with an exact Ctrl+Alt+W command', () => {
    expect(shortcutFor(event('w', { ctrlKey: true, altKey: true }))?.action).toBe('share-bill');
    expect(shortcutFor(event('w', { ctrlKey: true }))).toBeUndefined();
  });
  it('keeps F2/F3 and rejects extra modifiers, repeats and composition', () => {
    expect(shortcutFor(event('F2'))?.path).toBe('/quick-billing'); expect(shortcutFor(event('F3'))?.path).toBe('/customers');
    for (const mods of [{ shiftKey: true }, { repeat: true }, { isComposing: true }, { defaultPrevented: true }, { altKey: true }]) expect(shortcutFor(event('F2', mods))).toBeUndefined();
    expect(shortcutFor(event('i'))).toBeUndefined();
  });
});
