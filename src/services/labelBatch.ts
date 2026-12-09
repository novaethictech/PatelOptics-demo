import type { Product } from '../types';
import { isInventoryProduct } from './inventoryPolicy';
import { labelParams, readLabelSettings, supportsLabel, type LabelSettings, type LabelTemplate } from './labelSettings';

export interface LabelBatchItem { productId: string; quantity: number }
export const MAX_BATCH_LABELS = 1000;
export const MAX_BATCH_PRODUCTS = 100;

export function validateLabelBatch(items: LabelBatchItem[]) {
  if (!items.length) throw new Error('Choose at least one product.');
  if (items.length > MAX_BATCH_PRODUCTS) throw new Error(`Choose up to ${MAX_BATCH_PRODUCTS} products per print job.`);
  const ids = new Set<string>();
  let total = 0;
  for (const item of items) {
    if (!item || typeof item.productId !== 'string' || !item.productId.trim() || item.productId.length > 1500 || ids.has(item.productId)) throw new Error('The label selection contains an invalid or duplicate product.');
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_BATCH_LABELS) throw new Error(`Enter a whole-number quantity from 1 to ${MAX_BATCH_LABELS} for each product.`);
    ids.add(item.productId); total += item.quantity;
  }
  if (total > MAX_BATCH_LABELS) throw new Error(`Print up to ${MAX_BATCH_LABELS} labels per job. Reduce quantities or print in separate batches.`);
  return total;
}

/** Repeated JSON tuples preserve selection order and survive reload/back navigation. */
export function readLabelBatch(params: URLSearchParams, legacyId = params.get('product') || ''): LabelBatchItem[] {
  if (!params.has('item')) return legacyId ? [{ productId: legacyId, quantity: readLabelSettings(params).count }] : [];
  const entries = params.getAll('item');
  if (entries.length > MAX_BATCH_PRODUCTS) throw new Error(`Choose up to ${MAX_BATCH_PRODUCTS} products per print job.`);
  let items: LabelBatchItem[];
  try {
    items = entries.map(entry => {
      const value: unknown = JSON.parse(entry);
      if (!Array.isArray(value) || value.length !== 2) throw new Error();
      return { productId: value[0], quantity: value[1] } as LabelBatchItem;
    });
  } catch { throw new Error('This label selection could not be read. Choose the products again.'); }
  validateLabelBatch(items);
  return items;
}

export function labelBatchParams(settings: LabelSettings, items: LabelBatchItem[]) {
  const params = labelParams(settings);
  for (const item of items) params.append('item', JSON.stringify([item.productId, item.quantity]));
  return params;
}

export function resolveLabelBatch(products: Product[], items: LabelBatchItem[], template: LabelTemplate) {
  validateLabelBatch(items);
  return items.map(item => {
    const product = products.find(p => p.id === item.productId && !p.archived && isInventoryProduct(p));
    if (!product) throw new Error('A selected product is unavailable or archived. Return to selection and remove it.');
    if (!supportsLabel(product, template)) throw new Error(`${product.name}: the SKU is not supported by this label template. Choose another template or remove the product.`);
    return { product, quantity: item.quantity };
  });
}
