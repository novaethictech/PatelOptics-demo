import type { Database } from '../types';
import { expandLegacySku, legacySkuPattern, nextSku, productCodes } from './sku';

/** Change only recognized old PO codes. Preserve identifiers, prices and original scan codes. */
export function upgradeLegacySkus(db: Database, limit = 400): number {
  let changed = 0;
  const used = new Set(db.products.flatMap(productCodes).map(code => code.toUpperCase()));
  for (const product of [...db.products].sort((a, b) => a.id.localeCompare(b.id))) {
    if (changed >= limit) break;
    if (!legacySkuPattern.test(product.sku)) continue;
    const old = product.sku;
    const desired = expandLegacySku(old, product.createdAt);
    let next = desired;
    if (used.has(next.toUpperCase())) {
      const prefix = desired.slice(0, desired.lastIndexOf('-') + 1);
      let sequence = Math.max(0, ...[...used].filter(code => code.startsWith(prefix)).map(code => Number(code.slice(prefix.length))).filter(Number.isFinite));
      do { next = `${prefix}${String(++sequence).padStart(3, '0')}`; } while (used.has(next.toUpperCase()));
    }
    product.skuAliases = [...new Set([...(product.skuAliases || []), old])];
    product.sku = next;
    used.add(next.toUpperCase()); changed++;
  }
  const products = new Map(db.products.map(product => [product.id, product]));
  for (const invoice of db.invoices) {
    if (changed >= limit) break;
    let edited = false;
    for (const item of invoice.items) {
      if (!legacySkuPattern.test(item.sku)) continue;
      const product = item.productId ? products.get(item.productId) : undefined;
      // If this product is in the next chunk, wait rather than invent a different code.
      if (product && legacySkuPattern.test(product.sku)) continue;
      const next = product && productCodes(product).some(code => code.toLowerCase() === item.sku.toLowerCase())
        ? product.sku : expandLegacySku(item.sku, product?.createdAt || invoice.createdAt);
      item.originalSku ??= item.sku;
      item.sku = next; edited = true;
    }
    if (edited) changed++;
  }
  return changed;
}
/** Serial format migration: keep historical invoice snapshots and all printed-code aliases. */
export function upgradeProductSerials(db: Database, limit = 400): number {
  let changed = 0;
  let sequence = Math.max(db.settings.skuSequence || 0, Number(nextSku(db.products).slice(1)) - 1);
  for (const product of [...db.products].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id, 'en', { numeric: true }))) {
    if (changed >= limit) break;
    if (product.skuEditable || product.skuPending || /^P\d{7,}$/.test(product.sku)) continue;
    product.skuAliases = [...new Set([...(product.skuAliases || []), product.sku])];
    product.sku = `P${String(++sequence).padStart(7, '0')}`;
    changed++;
  }
  for (const invoice of db.invoices.filter(i => i.status === 'draft')) {
    if (changed >= limit) break;
    let edited = false;
    for (const item of invoice.items) {
      const product = db.products.find(p => p.id === item.productId);
      if (product && /^P\d{7,}$/.test(product.sku) && item.sku !== product.sku && productCodes(product).includes(item.sku)) {
        item.originalSku ??= item.sku; item.sku = product.sku; edited = true;
      }
    }
    if (edited) changed++;
  }
  if (db.settings.skuSequence !== sequence) { db.settings.skuSequence = sequence; changed++; }
  return changed;
}

/** Revision-checked, restartable chunks keep large workspaces within Firestore write limits. */
export async function ensureFullSkus(load: () => Promise<Database>, commit: (before: Database, after: Database) => Promise<void>): Promise<Database> {
  let conflicts = 0;
  for (;;) {
    const before = await load(), after = structuredClone(before);
    if (!upgradeProductSerials(after)) return before;
    after.revision++;
    try { await commit(before, after); conflicts = 0; }
    catch (error) {
      if (error instanceof Error && error.message.includes('workspace changed on another device') && ++conflicts < 4) continue;
      throw error;
    }
  }
}
