import type { Database, Invoice, Product, ShopSettings } from '../types';
import { productCodes } from './sku';
import { stableBackupJson } from './stableJson';

export const skuKey = (value: string) => value.trim().toUpperCase();
export const provisionalSku = (value: string) => value.startsWith('SKU-OFF-');
export function productSeriesInfo(db: Pick<Database, 'products' | 'settings'>) {
  const series = db.settings.skuSeries || { prefix: 'P', next: 1, digits: 7 };
  const used = new Set(db.products.flatMap(productCodes).map(skuKey));
  let next = series.next;
  while (used.has(series.prefix + String(next).padStart(series.digits, '0'))) next++;
  return { ...series, next, number: series.prefix + String(next).padStart(series.digits, '0') };
}
export function configureProductSeries(db: Database, prefix: string, next: number, digits: number, expected: ShopSettings['skuSeries']) {
  if (stableBackupJson(db.settings.skuSeries ?? null) !== stableBackupJson(expected ?? null)) throw new Error('SKU numbering changed. Reopen this form to load the latest series.');
  prefix = skuKey(prefix);
  if (!/^[A-Z0-9/-]{0,24}$/.test(prefix) || provisionalSku(prefix)) throw new Error('Use up to 24 letters, digits, hyphens or slashes for the prefix.');
  if (!Number.isSafeInteger(next) || next < 1 || next > 99_999_999 || !Number.isInteger(digits) || digits < 1 || digits > 8) throw new Error('Choose a sequence from 1 to 99999999 and 1–8 digits.');
  db.settings.skuSeries = { prefix, next, digits };
}
export function validateProductSku(db: Database, product: Product, code: string) {
  if (!/^[A-Z0-9/-]{1,40}$/.test(code) || provisionalSku(code)) throw new Error('Use 1–40 letters, digits, slashes or hyphens for the SKU.');
  if (db.products.some(row => row.id !== product.id && productCodes(row).some(value => skuKey(value) === code))) throw new Error('This SKU is already used by another product or saved scan code.');
}
export function assignPermanentProductSkus(db: Database, ids: Set<string>) {
  for (const product of db.products) {
    if (!ids.has(product.id) || !product.skuPending) continue;
    const info = productSeriesInfo(db), reference = product.sku;
    product.sku = info.number; product.skuPending = false; product.skuEditable = true;
    product.skuAliases = [...new Set([...(product.skuAliases || []), reference])];
    db.settings.skuSeries = { prefix: info.prefix, next: info.next + 1, digits: info.digits };
    if (/^P\d+$/.test(product.sku)) db.settings.skuSequence = Math.max(db.settings.skuSequence || 0, Number(product.sku.slice(1)));
  }
  for (const invoice of db.invoices) resolveProductReferences(invoice, db.products);
}
/** Only temporary references are replaced. Finalized bills retain their original printed SKU. */
export function resolveProductReferences(invoice: Invoice, products: Product[]) {
  const items = [invoice.items, ...(invoice.revisions || []).map(row => row.previous.items)];
  for (const list of items) for (const item of list) {
    if (!provisionalSku(item.sku)) continue;
    const product = products.find(row => row.id === item.productId);
    if (product && !product.skuPending && product.skuAliases?.includes(item.sku)) { item.originalSku ??= item.sku; item.sku = product.sku; }
  }
}
