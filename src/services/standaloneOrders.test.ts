import { describe, expect, it, vi } from 'vitest';
import type { Database, LensOrder } from '../types';
import { createSeed } from '../data/seed';
const state = vi.hoisted(() => ({ db: undefined as Database | undefined }));
vi.mock('../store', () => ({ updateDatabase: async (action: (db: Database) => void) => action(state.db!) }));
import { beginOrderBillingTransaction, removeOrderTransaction, saveStandaloneOrderTransaction, type StandaloneOrderInput } from './standaloneOrders';
import { finalizeTransaction } from './transactions';
import { assignPermanentBillNumbers } from './billSeries';
import { dueFor, paidFor, report } from './calculations';
import { emptyOrderEye, orderStatus, saveLensOrder, sortedOrders } from './orders';
import { applyOperation, assertRelationships, makeOperation } from '../test-support/legacyMerge';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';
import { backupPayload, datasetRows } from './exports';
import { previewImport } from '../test-support/legacyImportValidation';
import { supplierOrderItems } from './orderItems';
const time = '2026-12-06T10:00:00Z';
function fixture() {
  const db = createSeed(); db.invoices = []; db.payments = []; db.movements = []; db.prescriptions = [];
  const customer = db.customers[0];
  const input: StandaloneOrderInput = { customer, existingCustomer: true, deliveryDate: '2026-12-07', notes: 'Supplier request', items: [{ id: 'request-frame', kind: 'frame', name: 'Supplier frame', sku: 'UNLISTED', quantity: 1, price: 800, cost: 0, discount: 0, taxRate: 0 }, { id: 'request-lens', kind: 'lens', parentFrameId: 'request-frame', name: 'Blue cut', sku: 'LENS', quantity: 1, price: 1200, cost: 0, discount: 0, taxRate: 0 }] };
  return { db, input };
}
function orderDetails(status: LensOrder['status']): LensOrder { return { brandType: '', frameType: '', orderBy: '', left: emptyOrderEye(), right: emptyOrderEye(), status, updatedAt: time }; }
describe('standalone supplier orders', () => {
  it('creates a request with no invoice sequence, sales, stock or remaining-payment impact', () => {
    const { db, input } = fixture(), original = structuredClone(db);
    const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    expect(order).toMatchObject({ status: 'draft', orderOnly: true, pendingPaid: 0 });
    expect(order.number).toMatch(/^ORD-20261206-/); expect(order.orderReference).toBe(order.number);
    expect(db.settings).toEqual(original.settings); expect(db.products).toEqual(original.products);
    expect(db.payments).toEqual([]); expect(db.movements).toEqual([]); expect(dueFor(db, order)).toBe(0);
    expect(report(db, { from: '', to: '' }).sales).toBe(0); expect(sortedOrders(db.invoices)).toHaveLength(1);
    expect(() => assertRelationships(db)).not.toThrow();
  });
  it('round-trips requests through recovery, backup import and the supplier export', () => {
    const { db, input } = fixture(), empty = structuredClone(db);
    const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    expect(validateRecoveryDatabase(db).invoices[0].orderReference).toBe(order.orderReference);
    const preview = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
    expect(preview.conflicts).toEqual([]); expect(preview.selected.invoices[0]).toMatchObject({ orderOnly: true, orderReference: order.number });
    expect(datasetRows(db, { from: '', to: '' }).Orders[0]).toMatchObject({ Unbilled: true, Order_Reference: order.number });
  });
  it('processes a request without billing and preserves it through offline merge', async () => {
    const { db, input } = fixture(), before = structuredClone(db);
    const order = saveStandaloneOrderTransaction(db, input, undefined, time); state.db = db;
    await saveLensOrder(order.id, orderDetails('pending'), undefined, 'request-frame');
    expect(orderStatus(order)).toBe('process');
    const merged = applyOperation(before, makeOperation(before, db, 'offline-device'), true);
    expect(merged.invoices[0].number).toBe(order.number); expect(orderStatus(merged.invoices[0])).toBe('process');
    expect(merged.payments).toEqual([]);
  });
  it('converts the same record into one bill while retaining the order reference and supplier progress', () => {
    const { db, input } = fixture(); const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    order.frameOrders = { 'request-frame': orderDetails('arrived') };
    expect(beginOrderBillingTransaction(db, structuredClone(order))).toBe(order.id);
    const draft = structuredClone(db.invoices[0]); draft.pendingPaid = 500;
    const bill = finalizeTransaction(db, draft, time); assignPermanentBillNumbers(db, new Set([bill.id]));
    expect(db.invoices).toHaveLength(1); expect(bill.number).not.toBe(order.number);
    expect(bill.orderReference).toBe(order.orderReference); expect(bill.orderOnly).toBeUndefined();
    expect(orderStatus(bill)).toBe('arrived'); expect(paidFor(db, bill.id)).toBe(500);
    expect(() => beginOrderBillingTransaction(db, structuredClone(bill))).toThrow('already billed');
    expect(() => finalizeTransaction(db, draft, time)).toThrow('already been finalized');
  });
  it('deletes only an unbilled request and refuses stale deletion after billing', () => {
    const { db, input } = fixture(); const order = saveStandaloneOrderTransaction(db, input, undefined, time), expected = structuredClone(order);
    order.notes = 'Changed later'; expect(() => removeOrderTransaction(db, expected)).toThrow('changed');
    removeOrderTransaction(db, structuredClone(order)); expect(db.invoices).toEqual([]); expect(db.customers).toContain(input.customer);
    const second = saveStandaloneOrderTransaction(db, input, undefined, time), stale = structuredClone(second);
    beginOrderBillingTransaction(db, structuredClone(second)); finalizeTransaction(db, structuredClone(second), time);
    expect(() => removeOrderTransaction(db, stale)).toThrow('changed'); expect(db.invoices).toHaveLength(1);
  });
  it('cancels and restores a billed supplier order without changing the bill or payment ledger', () => {
    const { db, input } = fixture(); const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    beginOrderBillingTransaction(db, structuredClone(order)); const bill = finalizeTransaction(db, { ...structuredClone(order), pendingPaid: 500 }, time);
    const payments = structuredClone(db.payments), stock = structuredClone(db.products);
    removeOrderTransaction(db, structuredClone(bill), false, time);
    expect(sortedOrders(db.invoices)).toEqual([]); expect(sortedOrders(db.invoices, true)).toHaveLength(1);
    expect(db.invoices[0].totals.total).toBe(2000); expect(db.payments).toEqual(payments); expect(db.products).toEqual(stock);
    removeOrderTransaction(db, structuredClone(bill), true); expect(sortedOrders(db.invoices)).toHaveLength(1);
  });
  it('restarts supplier review when unbilled item descriptions change', () => {
    const { db, input } = fixture(); const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    order.frameOrders = { 'request-frame': orderDetails('arrived') };
    const changed = { ...input, items: input.items.map(item => ({ ...item, name: item.name + ' updated' })) };
    const result = saveStandaloneOrderTransaction(db, changed, structuredClone(order), time);
    expect(result.orderReviewRequired).toBe(true); expect(orderStatus(result)).toBe('pending');
    expect(result.frameOrders?.['request-frame']).toMatchObject({ status: 'pending', left: emptyOrderEye() });
  });
  it('rejects invalid requests before changing customers or invoices', () => {
    const { db, input } = fixture(), original = JSON.stringify(db);
    expect(() => saveStandaloneOrderTransaction(db, { ...input, existingCustomer: false, customer: { ...input.customer, id: 'new', phone: 'bad' } }, undefined, time)).toThrow();
    expect(JSON.stringify(db)).toBe(original);
    expect(() => saveStandaloneOrderTransaction(db, { ...input, items: [] }, undefined, time)).toThrow();
    expect(JSON.stringify(db)).toBe(original);
  });
  it('keeps a later counter-only frame out of the original supplier request', () => {
    const { db, input } = fixture(); const order = saveStandaloneOrderTransaction(db, input, undefined, time);
    beginOrderBillingTransaction(db, structuredClone(order));
    const draft = structuredClone(order); draft.items.push({ ...draft.items[0], id: 'counter-only', name: 'Take-away frame' });
    const bill = finalizeTransaction(db, draft, time);
    expect(supplierOrderItems(bill).map(item => item.id)).toEqual(['request-frame']);
  });
});
