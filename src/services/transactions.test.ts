import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { Database, Invoice } from '../types';
import { calculate, dueFor, paidFor, report } from './calculations';
import { finalizeTransaction, recordPaymentTransaction, saveDraftTransaction } from './transactions';
import { dateKey, periodRange } from '../utils/format';
import { validBackupRecord } from '../test-support/legacyImportValidation';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';
import { supplierOrderItems } from './orderItems';
import { customerAccountStats } from './customerAccounts';
import { correctPaymentTransaction } from './billAmendments';

function makeDraft(db: Database): Invoice {
  const p = db.products[1];
  const c = db.customers[0];
  return {
    id: 'transaction-under-test', number: 'Draft', status: 'draft', customerId: c.id,
    customerName: c.name, customerPhone: c.phone, items: [
      { id: 'test-frame', productId: p.id, name: p.name, sku: p.sku, quantity: 2, price: 2450, cost: p.cost, discount: 10, taxRate: 5 },
      { id: 'test-service', name: 'Fitting service', sku: 'SERVICE', quantity: 1, price: 250, cost: 0, discount: 0, taxRate: 0 }
    ], totals: calculate([]), createdAt: new Date().toISOString(), notes: '', pendingPaid: 2000, method: 'UPI'
  };
}
describe('billing and accounting integrity', () => {
  it('finalizes a partial sale, records stock, preserves snapshots and updates reports together', () => {
    const db = createSeed();
    const draft = makeDraft(db);
    const stockBefore = db.products[1].stock;
    const otherStock = db.products[0].stock;
    const before = report(db, periodRange('Today'));
    const invoice = finalizeTransaction(db, draft);
    expect(invoice.totals).toEqual({ subtotal: 5150, discount: 490, tax: 220.5, total: 4880.5, cost: 1040 });
    expect(db.products[1].stock).toBe(stockBefore - 2);
    expect(db.products[0].stock).toBe(otherStock);
    expect(paidFor(db, invoice.id)).toBe(2000);
    expect(dueFor(db, invoice)).toBe(2880.5);
    expect(db.movements.filter(m => m.invoiceId === invoice.id)).toHaveLength(1);
    expect(report(db, periodRange('Today')).sales).toBe(before.sales + 4880.5);
    expect(db.invoices.filter(i => i.customerId === draft.customerId)).toContain(invoice);
    db.products[1].price = 9999; db.products[1].cost = 9999; db.settings.name = 'New name';
    expect(invoice.items[0].price).toBe(2450);
    expect(invoice.items[0].cost).toBe(520);
    expect(invoice.shop?.name).toBe('Patel Optics - Demo');
  });
  it('saves and replaces drafts without stock, payments or sales side effects', () => {
    const db = createSeed(); const draft = makeDraft(db); const stock = db.products[1].stock;
    const before = report(db, periodRange('Today'));
    const payments = db.payments.length; const movements = db.movements.length;
    saveDraftTransaction(db, draft);
    draft.notes = 'Changed'; saveDraftTransaction(db, draft);
    expect(db.invoices.filter(i => i.id === draft.id)).toHaveLength(1);
    expect(db.products[1].stock).toBe(stock);
    expect(db.payments).toHaveLength(payments);
    expect(db.movements).toHaveLength(movements);
    expect(report(db, periodRange('Today')).sales).toBe(before.sales);
  });
  it('blocks duplicate finalization and preserves a unique invoice sequence', () => {
    const db = createSeed(); const draft = makeDraft(db);
    const first = finalizeTransaction(db, draft);
    const snapshot = JSON.stringify(db);
    expect(() => finalizeTransaction(db, draft)).toThrow('already been finalized');
    expect(JSON.stringify(db)).toBe(snapshot);
    const second = finalizeTransaction(db, { ...draft, id: 'another-sale' });
    expect(second.number).not.toBe(first.number);
    expect(new Set(db.invoices.filter(i => i.status === 'final').map(i => i.number)).size).toBe(db.invoices.filter(i => i.status === 'final').length);
  });
  it('aggregates duplicate product lines when checking stock and makes no changes on rejection', () => {
    const db = createSeed(); const draft = makeDraft(db);
    draft.items = [{ ...draft.items[0], quantity: 8 }, { ...draft.items[0], id: 'second-frame', quantity: 8 }];
    const snapshot = JSON.stringify(db);
    expect(() => finalizeTransaction(db, draft)).toThrow('units available');
    expect(JSON.stringify(db)).toBe(snapshot);
  });
  it.each([NaN, -1, 1.5, Infinity])('rejects invalid physical quantity %s', quantity => {
    const db = createSeed(); const draft = makeDraft(db); draft.items[0].quantity = quantity;
    expect(() => finalizeTransaction(db, draft)).toThrow('Quantity');
  });
  it('rejects overpayments, missing items, archived products and unrelated prescriptions', () => {
    const db = createSeed();
    expect(() => finalizeTransaction(db, { ...makeDraft(db), pendingPaid: 999999 })).toThrow('Amount paid');
    expect(() => finalizeTransaction(db, { ...makeDraft(db), items: [], pendingPaid: 0 })).toThrow('at least one');
    expect(() => finalizeTransaction(db, { ...makeDraft(db), prescriptionId: 'rx-2' })).toThrow('belonging');
    db.products[1].archived = true;
    expect(() => finalizeTransaction(db, makeDraft(db))).toThrow('archived');
  });
  it('receives the remaining balance without changing the original sale or stock', () => {
    const db = createSeed(); const invoice = finalizeTransaction(db, makeDraft(db));
    const stock = db.products[1].stock; const total = invoice.totals.total;
    expect(() => recordPaymentTransaction(db, invoice.id, 2880.51, 'Cash')).toThrow('remaining balance');
    recordPaymentTransaction(db, invoice.id, 2880.5, 'Cash');
    expect(dueFor(db, invoice)).toBe(0);
    expect(paidFor(db, invoice.id)).toBe(total);
    expect(db.products[1].stock).toBe(stock);
    expect(() => recordPaymentTransaction(db, invoice.id, 1, 'Cash')).toThrow('remaining balance');
  });
  it('completes and restores a no-lens counter sale without an expected delivery date', () => {
    const db = createSeed(), draft = makeDraft(db);
    draft.items[0].kind = 'frame'; draft.items[1].kind = 'service';
    draft.bookBy = 'Asha Demo'; draft.pricing = { discountMode: 'amount', discountValue: 0, gstEnabled: false, gstRate: 5 };
    delete draft.deliveryDate;
    const invoice = finalizeTransaction(db, draft);
    expect(invoice.deliveryDate).toBeUndefined(); expect(supplierOrderItems(invoice)).toEqual([]);
    expect(validBackupRecord('invoices', invoice)).toBe(true);
    expect(() => validateRecoveryDatabase(db)).not.toThrow();
  });
  it('requires delivery for lens work before changing stock or collecting money', () => {
    const db = createSeed(), draft = makeDraft(db);
    draft.bookBy = 'Asha Demo'; draft.pricing = { discountMode: 'amount', discountValue: 0, gstEnabled: false, gstRate: 5 };
    draft.items.push({ id: 'lens', kind: 'lens', name: 'Single vision lens', sku: 'LENS', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 });
    const before = JSON.stringify(db);
    expect(() => finalizeTransaction(db, draft)).toThrow('expected delivery date');
    expect(JSON.stringify(db)).toBe(before);
    draft.deliveryDate = dateKey();
    const invoice = finalizeTransaction(db, draft);
    expect(supplierOrderItems(invoice).map(row => row.id)).toEqual(['lens']);
    expect(validBackupRecord('invoices', invoice)).toBe(true);
  });
  it('receives an arrived family order in parts using its current corrected balance exactly once', () => {
    const db = createSeed(), draft = makeDraft(db);
    const [member, head] = db.customers;
    draft.customerId = member.id; draft.accountCustomerId = head.id; draft.accountCustomerName = head.name;
    draft.items = [{ id: 'lens', kind: 'lens', name: 'Blue cut lens', sku: 'LENS', quantity: 1, price: 1000, cost: 0, discount: 0, taxRate: 0 }];
    draft.pendingPaid = 200;
    const invoice = finalizeTransaction(db, draft);
    invoice.order = { brandType: '', frameType: '', orderBy: '', status: 'arrived', updatedAt: new Date().toISOString(), left: { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Jay' }, right: { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Jay' } };
    db.invoices = [invoice]; db.payments = db.payments.filter(row => row.invoiceId === invoice.id);
    const stock = db.products.map(row => row.stock), order = structuredClone(invoice.order), totals = structuredClone(invoice.totals);
    recordPaymentTransaction(db, invoice.id, 300, 'Cash');
    expect(dueFor(db, invoice)).toBe(500);
    correctPaymentTransaction(db, structuredClone(db.payments[0]), 0, 'Cash', 'Advance was entered by mistake');
    db.payments.push({ id: 'refund', invoiceId: invoice.id, amount: 100, kind: 'refund', method: 'Cash', date: new Date().toISOString() });
    expect(paidFor(db, invoice.id)).toBe(200); expect(dueFor(db, invoice)).toBe(800);
    const person = customerAccountStats(db, member.id), account = customerAccountStats(db, head.id);
    expect(person).toMatchObject({ remaining: 0, linkedRemaining: 800 });
    expect(account.remaining).toBe(800);
    expect(person.remaining + account.remaining).toBe(800);
    const before = JSON.stringify(db);
    expect(() => recordPaymentTransaction(db, invoice.id, 800.01, 'Online')).toThrow('remaining balance');
    expect(JSON.stringify(db)).toBe(before);
    recordPaymentTransaction(db, invoice.id, 800, 'Online');
    expect(dueFor(db, invoice)).toBe(0); expect(customerAccountStats(db, head.id).remaining).toBe(0);
    expect(customerAccountStats(db, member.id).linkedRemaining).toBe(0);
    expect(() => recordPaymentTransaction(db, invoice.id, 800, 'Online')).toThrow('remaining balance');
    expect(db.products.map(row => row.stock)).toEqual(stock); expect(invoice.order).toEqual(order); expect(invoice.totals).toEqual(totals);
  });
  it('applies India dates and keeps seed ledgers reconciled', () => {
    const db = createSeed();
    expect(dateKey('2026-10-19T20:00:00Z')).toBe('2026-10-20');
    db.products.forEach(product => {
      const movements = db.movements.filter(m => m.productId === product.id);
      expect(movements.reduce((sum, m) => sum + m.quantity, 0)).toBe(product.stock);
      expect(movements.at(-1)?.balance).toBe(product.stock);
    });
    expect(db.invoices.every(i => new Date(i.createdAt).getTime() <= Date.now())).toBe(true);
  });
});

it('keeps an intentional no-date lens bill through drafts, finalization and recovery', () => {
  const db = createSeed(), draft = makeDraft(db);
  draft.bookBy = 'Asha Demo'; draft.pricing = { discountMode: 'amount', discountValue: 0, gstEnabled: false, gstRate: 5 };
  draft.items.push({ id: 'no-date-lens', kind: 'lens', name: 'Single vision', sku: 'LENS', quantity: 1, price: 200, cost: 0, discount: 0, taxRate: 0 });
  draft.noDeliveryDate = true;
  saveDraftTransaction(db, draft);
  const saved = structuredClone(db.invoices.find(row => row.id === draft.id)!);
  expect(saved.noDeliveryDate).toBe(true);
  const invoice = finalizeTransaction(db, saved);
  expect(invoice.deliveryDate).toBeUndefined(); expect(invoice.noDeliveryDate).toBe(true);
  expect(supplierOrderItems(invoice)).toHaveLength(1);
  expect(validBackupRecord('invoices', JSON.parse(JSON.stringify(invoice)))).toBe(true);
  expect(() => validateRecoveryDatabase(JSON.parse(JSON.stringify(db)))).not.toThrow();
  expect(validBackupRecord('invoices', { ...invoice, noDeliveryDate: 'true' })).toBe(false);
  expect(validBackupRecord('invoices', { ...invoice, deliveryDate: dateKey() })).toBe(false);
});
