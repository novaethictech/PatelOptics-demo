import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { removeRecord } from './deleteRecords';

describe('deleting linked business records', () => {
  it('preserves customers and products referenced by bills', () => {
    const db = createSeed();
    const bill = db.invoices.find(i => i.customerId && i.items.some(item => item.productId))!;
    expect(() => removeRecord(db, 'customer', bill.customerId!)).toThrow('linked');
    expect(() => removeRecord(db, 'product', bill.items.find(item => item.productId)!.productId!)).toThrow('used in a bill');
  });
  it('removes an unlinked product and its stock movements only', () => {
    const db = createSeed(); const product = db.products.find(p => !db.invoices.some(i => i.items.some(item => item.productId === p.id)))!;
    expect(product).toBeDefined();
    removeRecord(db, 'product', product.id);
    expect(db.products.some(p => p.id === product.id)).toBe(false);
    expect(db.movements.some(m => m.productId === product.id)).toBe(false);
  });
  it('protects completed bills', () => {
    const db = createSeed(); const bill = db.invoices.find(i => i.status === 'final')!;
    expect(() => removeRecord(db, 'draft', bill.id)).toThrow('Only draft');
  });
});
