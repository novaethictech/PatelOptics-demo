export type ShortcutAction = 'scan-bill' | 'themes' | 'notifications' | 'sidebar' | 'backup-connect' | 'share-bill' | 'fullscreen' | 'orders-search';
export interface Shortcut { label: string; keys: string; path?: string; action?: ShortcutAction; group: 'tabs' | 'actions' | 'more'; bindings: readonly string[] }
export const shortcuts: readonly Shortcut[] = [
  { label: 'Billing', keys: 'Alt+1 / Alt+B', path: '/quick-billing', group: 'tabs', bindings: ['alt+1', 'alt+b'] },
  { label: 'Overview', keys: 'Alt+2', path: '/overview', group: 'tabs', bindings: ['alt+2'] },
  { label: 'Inventory', keys: 'Alt+3 / Alt+I', path: '/inventory', group: 'tabs', bindings: ['alt+3', 'alt+i'] },
  { label: 'Barcode labels', keys: 'Alt+8 / Alt+L', path: '/barcode-labels', group: 'tabs', bindings: ['alt+8', 'alt+l'] },
  { label: 'Orders · focus search', keys: 'Alt+0 / Ctrl+0 / Alt+O', path: '/customers/orders', action: 'orders-search', group: 'tabs', bindings: ['alt+0', 'ctrl+0', 'alt+o'] },
  { label: 'Bill history', keys: 'Alt+. / Ctrl+. / Alt+H', path: '/billing', group: 'tabs', bindings: ['alt+.', 'ctrl+.', 'alt+h'] },
  { label: 'Customers', keys: 'Alt+4 / Alt+C', path: '/customers', group: 'tabs', bindings: ['alt+4', 'alt+c'] },
  { label: 'Eye prescriptions', keys: 'Alt+5 / Alt+E', path: '/prescriptions', group: 'tabs', bindings: ['alt+5', 'alt+e'] },
  { label: 'Expenses', keys: 'Alt+6', path: '/expenses', group: 'tabs', bindings: ['alt+6'] },
  { label: 'Reports', keys: 'Alt+7', path: '/reports', group: 'tabs', bindings: ['alt+7'] },
  { label: 'Settings', keys: 'Alt+9 / Alt+S', path: '/settings', group: 'tabs', bindings: ['alt+9', 'alt+s'] },
  { label: 'New bill', keys: 'Ctrl+Q', path: '/billing/new?quick=1&scan=1', action: 'scan-bill', group: 'actions', bindings: ['ctrl+q'] },
  { label: 'Record eye test', keys: 'Ctrl+E', path: '/prescriptions?new=1', group: 'actions', bindings: ['ctrl+e'] },
  { label: 'Eye prescriptions tab', keys: 'Ctrl+Alt+E', path: '/prescriptions', group: 'more', bindings: ['ctrl+alt+e'] },
  { label: 'Preview sample bill message', keys: 'Ctrl+Alt+W', action: 'share-bill', group: 'actions', bindings: ['ctrl+alt+w'] },
  { label: 'Add product', keys: 'Ctrl+I', path: '/inventory?new=1', group: 'actions', bindings: ['ctrl+i'] },
  { label: 'Bill history', keys: 'Ctrl+Alt+H', path: '/billing', group: 'actions', bindings: ['ctrl+alt+h'] },
  { label: 'Full screen & collapse sidebar', keys: 'Alt+F', action: 'fullscreen', group: 'actions', bindings: ['alt+f'] },
  { label: 'Color themes', keys: 'Ctrl+Alt+T', action: 'themes', group: 'actions', bindings: ['ctrl+alt+t'] },
  { label: 'Notifications', keys: 'Ctrl+Alt+N', action: 'notifications', group: 'actions', bindings: ['ctrl+alt+n'] },
  { label: 'Collapse / expand sidebar', keys: 'Ctrl+Alt+F', action: 'sidebar', group: 'actions', bindings: ['ctrl+alt+f'] },
  { label: 'Demo & exports', keys: 'Ctrl+Alt+D', path: '/backup', group: 'actions', bindings: ['ctrl+alt+d'] },
  { label: 'Unlisted frame (inside bill)', keys: 'F4', group: 'actions', bindings: [] },
  { label: 'Only lens (inside bill)', keys: 'F5', group: 'actions', bindings: [] },
  { label: 'Service (inside bill)', keys: 'F10', group: 'actions', bindings: [] },
  { label: 'Lens for next frame (inside bill)', keys: 'F6', group: 'actions', bindings: [] },
  { label: 'Payment fields (inside bill)', keys: 'F7', group: 'actions', bindings: [] },
  { label: 'Return to SKU scanner (inside bill)', keys: 'F9', group: 'actions', bindings: [] },
  { label: 'Save customer and continue', keys: 'Ctrl+Enter', group: 'actions', bindings: [] },
  { label: 'Review current bill', keys: 'F8', group: 'actions', bindings: [] },
  { label: 'Billing', keys: 'Ctrl+B / F2', path: '/quick-billing', group: 'more', bindings: ['ctrl+b', 'f2'] },
  { label: 'Barcode labels', keys: 'Ctrl+L / Ctrl+Alt+L', path: '/barcode-labels', group: 'more', bindings: ['ctrl+l', 'ctrl+alt+l'] },
  { label: 'Overview', keys: 'Ctrl+Alt+O', path: '/overview', group: 'more', bindings: ['ctrl+alt+o'] },
  { label: 'Inventory', keys: 'Ctrl+Alt+I', path: '/inventory', group: 'more', bindings: ['ctrl+alt+i'] },
  { label: 'Customers', keys: 'Ctrl+Alt+C / F3', path: '/customers', group: 'more', bindings: ['ctrl+alt+c', 'f3'] },
  { label: 'Business reports', keys: 'Ctrl+Alt+R', path: '/reports', group: 'more', bindings: ['ctrl+alt+r'] },
  { label: 'Settings', keys: 'Ctrl+Alt+S', path: '/settings', group: 'more', bindings: ['ctrl+alt+s'] },
];
type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'isComposing' | 'defaultPrevented'>;
export function validShortcutEvent(event: KeyPress) { return !event.repeat && !event.isComposing && !event.defaultPrevented && !event.shiftKey && !(event.ctrlKey && event.metaKey); }
export function isBackupChordPrefix(event: KeyPress) { return validShortcutEvent(event) && (event.ctrlKey || event.metaKey) && event.altKey && event.key === '.'; }
export function shortcutFor(event: KeyPress) {
  if (!validShortcutEvent(event)) return;
  const binding = `${event.ctrlKey || event.metaKey ? 'ctrl+' : ''}${event.altKey ? 'alt+' : ''}${event.key.toLowerCase()}`;
  return shortcuts.find(shortcut => shortcut.bindings.includes(binding));
}
export function shortcutTitle(path: string) {
  const shortcut = shortcuts.find(shortcut => shortcut.path === path);
  return shortcut ? `${shortcut.label} (${shortcut.keys})` : undefined;
}
