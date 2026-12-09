import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { BillItem, Invoice } from '../types';
import { calculate, report } from './calculations';
import { discountError, lineDiscount, normalizeDiscount, withDiscountAmount } from './discounts';
import { finalizeTransaction, saveDraftTransaction } from './transactions';
import { invoiceFieldErrors } from './invoiceFields';
import { applyImportToDraft, previewImport } from '../test-support/legacyImportValidation';
import { backupPayload, datasetRows } from './exports';

const line: BillItem = withDiscountAmount({ id: 'discount-item', name: 'Fitting', sku: 'SERVICE', quantity: 3, price: 199.99, cost: 0, discount: 0, taxRate: 5 }, 100);
function draft(): Invoice {
  return { id: 'fixed-discount-bill', number: 'Draft', status: 'draft', customerName: 'Walk-in customer', customerPhone: '', items: [{ ...line }], totals: calculate([line]), createdAt: new Date().toISOString(), notes: '', pendingPaid: 0, method: 'Cash' };
}
describe('percentage and line amount discounts', () => {
  it('deducts a fixed amount once for all units and taxes the discounted amount', () => {
    expect(calculate([line])).toMatchObject({ subtotal: 599.97, discount: 100, tax: 25, total: 524.97 });
    expect(calculate([withDiscountAmount({ ...line, quantity: 6 }, 100)]).discount).toBe(100);
  });
  it('keeps legacy percentage semantics and cent rounding', () => {
    const legacy = { ...line, discountType: undefined, discount: 10.5 };
    expect(calculate([legacy])).toMatchObject({ discount: 63, tax: 26.85, total: 563.82 });
    expect(lineDiscount({ ...line, discountType: 'percent', discount: 100 })).toBe(599.97);
  });
  it.each([
    { discountAmount: -1 }, { discountAmount: 600 }, { discountAmount: 1.001 }, { discountAmount: NaN }, { discountAmount: Infinity },
    { discountType: 'percent' as const, discount: 101 }, { discountType: 'unexpected' as 'percent', discount: 1 },
  ])('rejects invalid discounts consistently: %j', change => {
    const invoice = draft(); invoice.items[0] = { ...line, ...change };
    expect(discountError(invoice.items[0])).toBeTruthy();
    expect(() => finalizeTransaction(createSeed(), invoice)).toThrow();
    expect(Object.keys(invoiceFieldErrors(createSeed(), invoice, true)).some(key => key.includes('discount'))).toBe(true);
  });
  it('allows a free line and rejects amounts above a reduced line subtotal', () => {
    expect(calculate([withDiscountAmount(line, 599.97)]).total).toBe(0);
    expect(discountError({ ...line, price: 10 })).toContain('subtotal');
  });
  it('keeps legacy readers numerically compatible and drops stale mode hints from old-client edits', () => {
    expect(Math.round(line.quantity * line.price * line.discount) / 100).toBe(100);
    expect(normalizeDiscount({ ...line, discount: 5 }).discountType).toBe('percent');
    expect(calculate([normalizeDiscount({ ...line, discount: 5 })]).discount).toBe(30);
  });
  it('preserves mode through draft/final snapshots, reports, export and add-only restore', () => {
    const db = createSeed(); const invoice = draft();
    saveDraftTransaction(db, invoice);
    expect(db.invoices.find(i => i.id === invoice.id)?.items[0].discountType).toBe('amount');
    const saved = finalizeTransaction(db, invoice);
    expect(saved.totals.total).toBe(524.97);
    expect(report(db, { from: '', to: '' }).products.find(p => p.name === 'Fitting')?.sales).toBe(524.97);
    const row = datasetRows(db, { from: '', to: '' }).Invoice_Items.find(row => row.Invoice_ID === saved.id)!;
    expect(row).toMatchObject({ Discount_Type: 'amount', Discount_Percent: line.discount, Discount_Amount: 100 });
    const target = createSeed();
    const result = applyImportToDraft(target, backupPayload(db, { from: '', to: '' }, 'All available records'), { from: '', to: '' });
    expect(result.selected.invoices.some(i => i.id === saved.id)).toBe(true);
    expect(target.invoices.find(i => i.id === saved.id)?.items).toEqual(saved.items);
    db.invoices.find(i => i.id === saved.id)!.items[0].discountAmount = 999;
    expect(() => previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), target, { from: '', to: '' })).toThrow('invalid invoices');
  });
});
