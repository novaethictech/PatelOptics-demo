import type { Database, ShopSettings } from '../types';

export function savedStaffNames(settings: ShopSettings) {
  return [...new Set(['Asha Demo', ...(settings.bookingStaff || []), ...(settings.orderStaff || [])])];
}
export function removeStaffSuggestion(db: Database, name: string) {
  if (name === 'Asha Demo') throw new Error('Asha Demo is the default name. Other saved names can be removed.');
  db.settings.bookingStaff = (db.settings.bookingStaff || []).filter(value => value !== name);
  db.settings.orderStaff = (db.settings.orderStaff || []).filter(value => value !== name);
}
/** Merge additions/removals while keeping unrelated suggestions saved on other devices. */
export function mergeSuggestions(current: string[], before: string[], after: string[]) {
  const removed = new Set(before.filter(value => !after.includes(value)));
  return [...new Set([...current.filter(value => !removed.has(value)), ...after.filter(value => !before.includes(value))])];
}
