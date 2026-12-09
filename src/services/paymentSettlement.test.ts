import { describe, expect, it, vi } from 'vitest';
vi.mock('../store', () => ({ updateDatabase: vi.fn() }));
import type { Invoice, LensOrder } from '../types';
import { createSeed } from '../data/seed';
import { calculate, dueFor, paidFor } from './calculations';
import { finalizeTransaction, recordPaymentTransaction } from './transactions';
import { discountedBill, settlePaymentTransaction, type PaymentSettlement } from './paymentSettlement';
import { emptyOrderEye, orderStatus } from './orders';
import { applyOperation, assertRelationships, makeOperation } from '../test-support/legacyMerge';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';
import { assignPermanentBillNumbers } from './billSeries';
const time = '2026-12-05T10:00:00Z';
function fixture(paid = 1000) {
  const db = createSeed(); db.invoices = []; db.payments = []; db.movements = []; db.prescriptions = [];
  const customer = db.customers[0], product = db.products[0]; product.stock = 5;
  const order: LensOrder = { brandType: '', frameType: '', orderBy: '', left: emptyOrderEye(), right: emptyOrderEye(), status: 'arrived', updatedAt: time };
  const items: Invoice['items'] = [{ id: 'frame', productId: product.id, kind: 'frame', name: product.name, sku: product.sku, quantity: 1, price: 2000, cost: product.cost, discount: 0, taxRate: 0 }, { id: 'lens', kind: 'lens', parentFrameId: 'frame', name: 'Blue cut', sku: 'LENS', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 }];
  const bill = finalizeTransaction(db, { id: 'bill', number: '', status: 'draft', items, totals: calculate(items), customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, bookBy: 'Jay', deliveryDate: '2026-12-06', pricing: { discountMode: 'amount', discountValue: 0, gstEnabled: false, gstRate: 5 }, order, createdAt: time, notes: '', pendingPaid: paid, method: 'Cash' }, time);
  const input: PaymentSettlement = { expected: structuredClone(bill), expectedPayments: structuredClone(db.payments), amount: 800, method: 'Cash', discountMode: 'amount', discountValue: 200, reason: 'Delivery discount', deliver: true, refundConfirmed: false };
  return { db, bill, input };
}
describe('quick payment and delivery discount', () => {
  it('updates discount, payment, delivery and revision together without changing stock', () => {
    const { db, input } = fixture(), stock = structuredClone(db.products), movements = structuredClone(db.movements);
    settlePaymentTransaction(db, input, time);
    const bill = db.invoices[0];
    expect(bill.totals.total).toBe(1800); expect(paidFor(db, bill.id)).toBe(1800); expect(dueFor(db, bill)).toBe(0);
    expect(orderStatus(bill)).toBe('delivered'); expect(db.payments.map(row => row.amount)).toEqual([1000, 800]);
    expect(bill.revisions?.[0]).toMatchObject({ reason: 'Delivery discount', previous: { totals: { total: 2000 }, pendingPaid: 1000 } });
    expect(db.products).toEqual(stock); expect(db.movements).toEqual(movements); expect(() => validateRecoveryDatabase(db)).not.toThrow();
    expect(() => settlePaymentTransaction(db, input, time)).toThrow('changed'); expect(db.payments).toHaveLength(2);
  });
  it('preserves GST settings and adds percent discount after the existing discount', () => {
    const { bill } = fixture(); bill.pricing!.discountValue = 100; bill.pricing!.gstEnabled = true; bill.totals = calculate(bill.items, bill.pricing);
    const next = discountedBill(bill, 'percent', 10);
    expect(next.pricing).toMatchObject({ discountMode: 'amount', discountValue: 290, gstEnabled: true, gstRate: 5 });
    expect(next.totals).toMatchObject({ subtotal: 2000, discount: 290, tax: 85.5, total: 1795.5 });
    expect(bill.pricing!.discountValue).toBe(100);
  });
  it('retains legacy per-item tax rates when allocating an extra discount', () => {
    const { bill } = fixture(); delete bill.pricing;
    bill.items = [{ ...bill.items[0], price: 100, discount: 10, taxRate: 5 }, { ...bill.items[1], price: 100, discount: 10, taxRate: 18 }];
    bill.totals = calculate(bill.items);
    const next = discountedBill(bill, 'amount', 30);
    expect(next.pricing).toBeUndefined(); expect(next.items.map(row => row.taxRate)).toEqual([5, 18]);
    expect(next.totals).toMatchObject({ subtotal: 200, discount: 50, tax: 17.25, total: 167.25 });
  });
  it('records a real refund only after explicit confirmation', () => {
    const { db, input } = fixture(2000); input.amount = 0;
    const before = JSON.stringify(db);
    expect(() => settlePaymentTransaction(db, input, time)).toThrow('Confirm the refund'); expect(JSON.stringify(db)).toBe(before);
    input.refundConfirmed = true; settlePaymentTransaction(db, input, time);
    expect(db.payments[1]).toMatchObject({ amount: 200, kind: 'refund' }); expect(paidFor(db, 'bill')).toBe(1800);
  });
  it('supports a discount without collecting money or altering order progress', () => {
    const { db, input } = fixture(); input.amount = 0; input.deliver = false;
    settlePaymentTransaction(db, input, time);
    expect(db.payments).toHaveLength(1); expect(dueFor(db, db.invoices[0])).toBe(800); expect(orderStatus(db.invoices[0])).toBe('arrived');
  });
  it('records a plain partial payment without adding a bill revision', () => {
    const { db, input } = fixture(); input.amount = 200; input.discountValue = 0; input.deliver = false;
    settlePaymentTransaction(db, input, time);
    expect(paidFor(db, 'bill')).toBe(1200); expect(db.invoices[0].revisions).toEqual([]); expect(db.invoices[0].paymentMode).toBe('partial');
  });
  it('delivers an already paid bill without creating a zero-value payment', () => {
    const { db, input } = fixture(2000); input.amount = 0; input.discountValue = 0;
    settlePaymentTransaction(db, input, time);
    expect(orderStatus(db.invoices[0])).toBe('delivered'); expect(db.payments).toHaveLength(1);
    expect(dueFor(db, db.invoices[0])).toBe(0);
  });
  it('rejects stale payments, invalid amounts and invalid status transitions without partial writes', () => {
    const { db, input } = fixture(); recordPaymentTransaction(db, 'bill', 100, 'Cash');
    let before = JSON.stringify(db); expect(() => settlePaymentTransaction(db, input, time)).toThrow('Payments changed'); expect(JSON.stringify(db)).toBe(before);
    input.expectedPayments = structuredClone(db.payments); input.amount = 900;
    expect(() => settlePaymentTransaction(db, input, time)).toThrow('revised remaining'); expect(JSON.stringify(db)).toBe(before);
    db.invoices[0].order!.status = 'process'; input.expected = structuredClone(db.invoices[0]); input.amount = 0;
    before = JSON.stringify(db); expect(() => settlePaymentTransaction(db, input, time)).toThrow('Only an arrived'); expect(JSON.stringify(db)).toBe(before);
  });
  it('syncs the complete handover once, retaining money and supplier consistency', () => {
    const { db, input } = fixture(), before = structuredClone(db);
    settlePaymentTransaction(db, input, time); const op = makeOperation(before, db, 'offline-device');
    expect(op.billGuards).toHaveLength(1);
    const synced = applyOperation(before, op, true);
    expect(paidFor(synced, 'bill')).toBe(1800); expect(orderStatus(synced.invoices[0])).toBe('delivered');
    expect(() => assertRelationships(synced)).not.toThrow();
    const remote = structuredClone(before); recordPaymentTransaction(remote, 'bill', 50, 'Online');
    expect(() => applyOperation(remote, op, true)).toThrow('payments changed');
  });
  it('accepts a server-assigned number while the payment dialog is open without renumbering the bill', () => {
    const { db, input } = fixture();
    assignPermanentBillNumbers(db, new Set(['bill']));
    const issued = db.invoices[0].number;
    settlePaymentTransaction(db, input, time);
    expect(db.invoices[0].number).toBe(issued); expect(db.invoices[0].numberPending).toBe(false);
    expect(paidFor(db, 'bill')).toBe(1800);
  });
});
