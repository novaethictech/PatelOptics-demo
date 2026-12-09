import type { ShopSettings } from '../types';

export function mergeSettings(original: ShopSettings, edited: ShopSettings, current: ShopSettings): ShopSettings {
  const result = { ...current };
  const conflicts: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const key of Object.keys(edited) as (keyof ShopSettings)[]) {
    if (same(edited[key], original[key])) continue;
    if (!same(current[key], original[key]) && !same(current[key], edited[key])) conflicts.push(key);
    else Object.assign(result, { [key]: edited[key] });
  }
  if (conflicts.length) throw new Error(`These settings changed on another device: ${conflicts.join(', ')}. Copy your edits, reload the latest settings, then apply them again.`);
  return result;
}
