import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { labelBatchParams, readLabelBatch, resolveLabelBatch, validateLabelBatch } from './labelBatch';
import { readLabelSettings } from './labelSettings';

describe('multi-product label jobs', () => {
  it('keeps quantities, order, special IDs and printer settings through a URL round trip', () => {
    const settings = readLabelSettings(new URLSearchParams('template=tag&offsetY=-1.25&feedMode=page&count=4'));
    const items = [{ productId: 'product / A:&?#', quantity: 3 }, { productId: 'B', quantity: 7 }];
    const params = new URLSearchParams(labelBatchParams(settings, items).toString());
    expect(readLabelBatch(params)).toEqual(items);
    expect(readLabelSettings(params)).toEqual(settings);
    expect(validateLabelBatch(items)).toBe(10);
  });
  it('supports existing single-product links and rejects malformed batches without falling back', () => {
    expect(readLabelBatch(new URLSearchParams('count=5'), 'legacy-product')).toEqual([{ productId: 'legacy-product', quantity: 5 }]);
    expect(readLabelBatch(new URLSearchParams('product=legacy-product&count=2'))).toEqual([{ productId: 'legacy-product', quantity: 2 }]);
    expect(() => readLabelBatch(new URLSearchParams('item=invalid'), 'legacy-product')).toThrow('could not be read');
    expect(readLabelBatch(new URLSearchParams())).toEqual([]);
  });
  it.each([0, -1, 1.5, NaN, 1001])('rejects invalid quantity %s before creating a print job', quantity => {
    expect(() => validateLabelBatch([{ productId: 'a', quantity }])).toThrow('whole-number');
  });
  it('blocks duplicate selections and oversized jobs instead of silently dropping labels', () => {
    expect(() => validateLabelBatch([{ productId: 'a', quantity: 1 }, { productId: 'a', quantity: 2 }])).toThrow('duplicate');
    expect(() => validateLabelBatch([{ productId: 'a', quantity: 600 }, { productId: 'b', quantity: 401 }])).toThrow('separate batches');
    expect(() => validateLabelBatch(Array.from({ length: 101 }, (_, i) => ({ productId: String(i), quantity: 1 })))).toThrow('100 products');
  });
  it('refuses the entire job if any product is missing, archived or has an unsupported SKU', () => {
    const products = createSeed().products.slice(0, 2);
    const items = products.map((p, i) => ({ productId: p.id, quantity: i + 2 }));
    expect(resolveLabelBatch(products, items, 'standard').map(row => row.quantity)).toEqual([2, 3]);
    expect(() => resolveLabelBatch(products.slice(0, 1), items, 'standard')).toThrow('unavailable');
    expect(() => resolveLabelBatch(products.map((p, i) => ({ ...p, archived: i === 1 })), items, 'standard')).toThrow('archived');
    expect(() => resolveLabelBatch(products.map((p, i) => ({ ...p, sku: i === 1 ? 'અ' : p.sku })), items, 'standard')).toThrow('SKU');
  });
});
