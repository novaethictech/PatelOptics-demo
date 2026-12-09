import type { Database, Product } from '../types';
import { now, uid } from '../utils/format';
import { ensure, finite } from './transactions';
import { isInventoryProduct } from './inventoryPolicy';
import { assignPermanentProductSkus, skuKey, validateProductSku } from './productSeries';
import { stableBackupJson } from './stableJson';

export interface ProductSaveOptions { automaticSku?: boolean; expected?: Product }
export function saveProductRecord(db: Database, input: Product, options: ProductSaveOptions = {}) {
  const existing = db.products.find(row => row.id === input.id);
  if (options.expected) {
    ensure(existing, 'This product was removed. Reopen inventory before saving.');
    // Stock may change while billing; product details and SKU must still match the opened version.
    const details = (row: Product) => { const copy = { ...row }; delete (copy as Partial<Product>).stock; return stableBackupJson(copy); };
    ensure(details(existing) === details(options.expected), 'This product changed. Reopen it to load the latest details.');
  }
  ensure(isInventoryProduct(input), 'Enter a category with 1–60 characters.');
  const automatic = !existing && options.automaticSku !== false;
  const code = automatic ? `SKU-OFF-${input.id}` : existing?.skuPending && skuKey(input.sku) === skuKey(existing.sku) ? existing.sku : skuKey(input.sku);
  ensure(input.name.trim(), 'Product name is required.');
  if (!automatic && !(existing?.skuPending && code === existing.sku)) validateProductSku(db, input, code);
  ensure([input.cost, input.price].every(value => finite(value) && value >= 0 && value <= 1e8), 'Prices must be valid positive amounts or zero.');
  ensure([input.stock, input.minStock].every(value => Number.isInteger(value) && value >= 0 && value <= 1e7), 'Stock and minimum quantity must be non-negative whole numbers.');
  // A renamed current code is released, rather than retained as an invisible reservation.
  const aliases = (existing?.skuAliases || []).filter(value => skuKey(value) !== code && (!existing || skuKey(value) !== skuKey(existing.sku)));
  const saved: Product = { ...input, sku: code, name: input.name.trim(), category: input.category.trim(), skuAliases: aliases, skuEditable: true, skuPending: automatic || (existing?.skuPending === true && code === existing.sku), stock: existing?.stock ?? input.stock };
  if (existing) Object.assign(existing, saved);
  else {
    db.products.push(saved);
    db.movements.push({ id: uid(), productId: input.id, type: 'Opening', quantity: input.stock, balance: input.stock, date: now(), note: 'Opening stock' });
    if (!db.localNumbers && automatic) assignPermanentProductSkus(db, new Set([input.id]));
  }
  return saved;
}
