import { categories, type Database } from '../types';
export type SuggestionGroup = 'brand' | 'frame' | 'supplier' | 'fitter' | 'category';
export const suggestionKey = { brand: 'orderBrands', frame: 'orderFrameTypes', supplier: 'orderSuppliers', fitter: 'orderFitters', category: 'productCategories' } as const;
const key = (text: string) => text.trim().toLocaleLowerCase();
export function suggestionsFor(db: Database, group: SuggestionGroup) {
  const orders = db.invoices.flatMap(bill => [bill.order, ...Object.values(bill.frameOrders || {})]).filter(row => !!row);
  const history = group === 'category' ? [...categories, ...db.products.map(row => row.category)] : group === 'brand' ? [...db.products.map(row => row.brand), ...orders.map(row => row.brandType)] : group === 'frame' ? orders.map(row => row.frameType) : orders.flatMap(row => [row.left[group === 'supplier' ? 'supplier' : 'fitterName'], row.right[group === 'supplier' ? 'supplier' : 'fitterName']]);
  const hidden = new Set((db.settings.hiddenSuggestions?.[group] || []).map(key));
  const seen = new Set<string>();
  return [...(db.settings[suggestionKey[group]] || []), ...history].map(text => text.trim()).filter(text => !!text && !hidden.has(key(text)) && !seen.has(key(text)) && !!seen.add(key(text)));
}
export function addSuggestion(db: Database, group: SuggestionGroup, text: string) {
  const name = text.trim(), max = group === 'category' ? 60 : 150;
  if (!name || name.length > max) throw new Error(`Enter a suggestion with 1–${max} characters.`);
  const setting = suggestionKey[group];
  db.settings[setting] = [...(db.settings[setting] || []).filter(value => key(value) !== key(name)), name];
  db.settings.hiddenSuggestions = { ...db.settings.hiddenSuggestions, [group]: (db.settings.hiddenSuggestions?.[group] || []).filter(value => key(value) !== key(name)) };
}
export function removeSuggestion(db: Database, group: SuggestionGroup, text: string) {
  const setting = suggestionKey[group];
  db.settings[setting] = (db.settings[setting] || []).filter(value => key(value) !== key(text));
  // Hide history-derived suggestions too, without changing a saved order or product.
  db.settings.hiddenSuggestions = { ...db.settings.hiddenSuggestions, [group]: [...new Set([...(db.settings.hiddenSuggestions?.[group] || []), text.trim()])] };
}
