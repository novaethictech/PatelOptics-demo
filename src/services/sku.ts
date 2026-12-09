import type { Category, Product, ShopSettings } from '../types';
import { dateKey, match } from '../utils/format';

export const months = [
  ['JA', 'January'], ['FE', 'February'], ['MR', 'March'], ['AP', 'April'], ['MY', 'May'], ['JN', 'June'],
  ['JL', 'July'], ['AU', 'August'], ['SE', 'September'], ['OC', 'October'], ['NO', 'November'], ['DE', 'December'],
] as const;
export const categoryCodes: Record<Category, string> = { Frames: 'FR', Lenses: 'LN', Sunglasses: 'SG', 'Contact Lenses': 'CL', Accessories: 'AC' };
export const legacySkuPattern = /^PO-(FR|LN|SG|CL|AC)-(\d+)$/i;
export const productCodes = (product: Pick<Product, 'sku' | 'skuAliases'>) => [product.sku, ...(product.skuAliases || [])];
export const normalizeSkuLookup = (code: string) => /^\d+$/.test(code.trim()) ? `P${code.trim().padStart(7, '0')}` : code.trim().toUpperCase();
export const matchesSku = (product: Product, code: string) => productCodes(product).some(value => value.trim().toUpperCase() === normalizeSkuLookup(code));
export function findProductBySku(products: Product[], code: string, series?: ShopSettings['skuSeries']) {
  const raw = code.trim().toUpperCase();
  const candidates = [raw, ...(series && /^\d+$/.test(raw) ? [series.prefix + raw.padStart(series.digits, '0')] : []), normalizeSkuLookup(raw)];
  for (const key of candidates) { const product = products.find(row => row.sku.trim().toUpperCase() === key); if (product) return product; }
  for (const key of candidates) { const product = products.find(row => row.skuAliases?.some(alias => alias.trim().toUpperCase() === key)); if (product) return product; }
}
export const searchProduct = (product: Product, query: string) => match(query, product.name, product.brand, product.category, ...productCodes(product));
export const skuCodesOverlap = (a: Pick<Product, 'sku' | 'skuAliases'>, b: Pick<Product, 'sku' | 'skuAliases'>) => productCodes(a).some(code => productCodes(b).some(other => code.trim().toLowerCase() === other.trim().toLowerCase()));
export function expandLegacySku(sku: string, createdAt: string): string {
  const parts = legacySkuPattern.exec(sku);
  if (!parts) return sku;
  if (!Number.isFinite(Date.parse(createdAt))) throw new Error('Cannot upgrade a legacy SKU without a valid creation date.');
  const day = dateKey(createdAt);
  return `PO-${day.slice(2, 4)}-${months[Number(day.slice(5, 7)) - 1][0]}-${parts[1].toUpperCase()}-${parts[2].padStart(3, '0')}`;
}
export function nextSku(products: Pick<Product, 'sku' | 'skuAliases'>[], _category?: Category, _date?: Date, counter = 0): string {
  let max = counter;
  for (const sku of products.flatMap(productCodes)) {
    if (/^P\d{7,}$/i.test(sku)) max = Math.max(max, Number(sku.slice(1)));
  }
  return `P${String(max + 1).padStart(7, '0')}`;
}
