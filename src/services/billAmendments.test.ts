import { hardDeleteBillTransaction } from './hardDeleteBill';
import { searchWorkspace } from './search';
import { assertRelationships } from '../test-support/legacyMerge';
import { previewImport } from '../test-support/legacyImportValidation';
import { backupPayload } from './exports';
import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { Database, Invoice, LensOrder } from '../types';
import { amendBillTransaction, correctPaymentTransaction } from './billAmendments';
import { calculate, dueFor, paidFor } from './calculations';
import { finalizeTransaction, recordPaymentTransaction } from './transactions';
import { applyOperation, makeOperation } from '../test-support/legacyMerge';
import { assignPermanentBillNumbers, configureBillSeries, seriesInfo, validateManualBillNumber } from './billSeries';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';
import { supplierOrderItems } from './orderItems';

const time = '2026-11-15T10:00:00Z';
function fixture() {
  const seed = createSeed();
  const db: Database = { ...seed, invoices: [], payments: [], movements: [], prescriptions: [], settings: { ...seed.settings, invoiceSequences: { '2026': 622 }, billSeries: undefined } };
  const product = db.products.find(row => row.category === 'Frames')!;
  product.stock = 5;
  const customer = db.customers[0];
  const input: Invoice = { id: 'sale', number: 'Draft', status: 'draft', createdAt: time, customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, bookBy: 'Asha Demo', deliveryDate: '2026-11-15', items: [{ id: 'frame', productId: product.id, name: product.name, sku: product.sku, kind: 'frame', quantity: 1, price: 1000, cost: product.cost, discount: 0, taxRate: 0 }], totals: calculate([]), pendingPaid: 500, method: 'Cash', notes: '' };
  const invoice = finalizeTransaction(db, input, time);
  assignPermanentBillNumbers(db, new Set([invoice.id]));
  return { db, invoice, product };
}
function edit(db: Database, changes: (invoice: Invoice) => void, refund = false) {
  const expected = structuredClone(db.invoices[0]), input = structuredClone(expected);
  input.pendingPaid = paidFor(db, input.id);
  changes(input);
  return amendBillTransaction(db, input, { expected, expectedPayments: structuredClone(db.payments.filter(row => row.invoiceId === input.id)), reason: 'Customer requested a change', paymentAdjustment: refund ? 'refund' : 'correction' }, time);
}
const order = (): LensOrder => ({ brandType: '', frameType: '', orderBy: 'Asha Demo', status: 'delivered', left: { productType: 'Single vision', size: '50', index: '1.5', supplier: 'Lab', fitterName: 'Jay' }, right: { productType: 'Single vision', size: '50', index: '1.5', supplier: 'Lab', fitterName: 'Jay' }, updatedAt: time, processingAt: time, arrivedAt: time, deliveredAt: time });

describe('completed bill amendments', () => {
  it('keeps the bill ID, number and payment while adjusting only stock differences', () => {
    const { db, invoice, product } = fixture();
    const changed = edit(db, row => { row.items[0].quantity = 2; });
    expect(changed.id).toBe(invoice.id); expect(changed.number).toBe('20260001');
    expect(db.invoices).toHaveLength(1); expect(product.stock).toBe(3);
    expect(db.movements.map(row => row.quantity)).toEqual([-1, -1]);
    expect(paidFor(db, changed.id)).toBe(500); expect(dueFor(db, changed)).toBe(1500);
    expect(changed.revisions?.[0].previous.items[0].quantity).toBe(1);
    edit(db, row => { row.notes = 'No stock change'; }); expect(db.movements).toHaveLength(2);
  });
  it('returns exchanged frames to stock and preserves historical unit cost', () => {
    const { db, product } = fixture(), replacement = db.products.find(row => row.category === 'Frames' && row.id !== product.id)!;
    const available = replacement.stock;
    edit(db, row => { row.items = [{ ...row.items[0], id: 'replacement', productId: replacement.id, name: replacement.name }]; });
    expect(product.stock).toBe(5); expect(replacement.stock).toBe(available - 1);
    expect(db.invoices[0].items[0].cost).toBe(replacement.cost);
    replacement.cost = 12345;
    edit(db, row => { row.items[0].price = 2000; }); expect(db.invoices[0].items[0].cost).not.toBe(12345);
  });
  it('corrects a mistaken paid entry to unpaid without deleting its history', () => {
    const { db, invoice } = fixture();
    correctPaymentTransaction(db, structuredClone(db.payments[0]), 0, 'Cash', 'Payment entered by mistake', time);
    expect(paidFor(db, invoice.id)).toBe(0); expect(dueFor(db, invoice)).toBe(1000);
    expect(db.payments[0].voidedAt).toBe(time); expect(db.payments).toHaveLength(1);
    expect(() => correctPaymentTransaction(db, db.payments[0], 10, 'Cash', 'Again', time)).toThrow('changed');
  });
  it('records a refund as a separate negative contribution and survives full recovery validation', () => {
    const { db } = fixture();
    const changed = edit(db, row => { row.items[0].price = 300; row.pendingPaid = 300; }, true);
    expect(db.payments).toHaveLength(2); expect(db.payments[1]).toMatchObject({ kind: 'refund', amount: 200 });
    expect(paidFor(db, changed.id)).toBe(300); expect(dueFor(db, changed)).toBe(0);
    expect(() => validateRecoveryDatabase(db)).not.toThrow();
  });
  it('rejects insufficient stock or a lower total than received before mutating anything', () => {
    const { db } = fixture(), original = JSON.stringify(db);
    expect(() => edit(db, row => { row.items[0].quantity = 100; })).toThrow('available');
    expect(JSON.stringify(db)).toBe(original);
    expect(() => edit(db, row => { row.items[0].price = 100; })).toThrow('Amount paid');
    expect(JSON.stringify(db)).toBe(original);
  });
  it('preserves unchanged supplier orders and makes changed or added frames Pending', () => {
    const { db } = fixture(); db.invoices[0].order = order();
    db.invoices[0].items.push({ id: 'lens', name: 'Single vision', sku: 'LENS', kind: 'lens', parentFrameId: 'frame', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 });
    const first = edit(db, row => { row.items.push({ ...row.items[0], id: 'second' }, { ...row.items[1], id: 'second-lens', parentFrameId: 'second' }); });
    expect(first.frameOrders?.frame.status).toBe('delivered'); expect(first.frameOrders?.second).toBeUndefined();
    expect(supplierOrderItems(first).map(row => row.id)).toEqual(['frame', 'second']);
    expect(first.order).toBeUndefined();
    const second = edit(db, row => { row.items[0].name = 'Replaced frame'; });
    expect(second.frameOrders?.frame.status).toBe('pending'); expect(second.frameOrders?.frame.deliveredAt).toBeUndefined();
    expect(second.frameOrders?.second).toBeUndefined();
  });
  it('does not reset supplier progress when only an unlisted frame or service is added', () => {
    const { db } = fixture(); db.invoices[0].order = order();
    db.invoices[0].items.push({ id: 'lens', name: 'Single vision', sku: 'LENS', kind: 'lens', parentFrameId: 'frame', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 });
    const changed = edit(db, row => { row.items.push({ ...row.items[0], id: 'counter-frame', productId: undefined }, { ...row.items[0], id: 'repair', kind: 'service', productId: undefined }); });
    expect(changed.frameOrders?.frame.status).toBe('delivered');
    expect(changed.orderReviewRequired).toBeUndefined();
    expect(supplierOrderItems(changed).map(row => row.id)).toEqual(['frame']);
  });
  it('keeps a lens-only order after an edit and removes obsolete supplier work from a bill-only sale', () => {
    const { db, product } = fixture(); db.invoices[0].order = order();
    const lens = edit(db, row => { row.items = [{ ...row.items[0], id: 'only-lens', kind: 'lens', productId: undefined, lensCategory: 'Blue cut' }]; });
    expect(product.stock).toBe(5); expect(supplierOrderItems(lens).map(row => row.id)).toEqual(['only-lens']);
    expect(lens.orderReviewRequired).toBe(true); expect(paidFor(db, lens.id)).toBe(500);
    const counter = edit(db, row => { row.items[0].kind = 'frame'; });
    expect(supplierOrderItems(counter)).toHaveLength(0);
    expect(counter.frameOrders).toBeUndefined(); expect(counter.order).toBeUndefined(); expect(counter.orderReviewRequired).toBeUndefined();
    expect(counter.revisions?.at(-1)?.previous.items[0].kind).toBe('lens');
  });
  it('returns a frame to counter-sale billing when its last lens is removed, retaining the previous supplier details in history', () => {
    const { db } = fixture(); db.invoices[0].order = order();
    db.invoices[0].items.push({ id: 'lens', name: 'Single vision', sku: 'LENS', kind: 'lens', parentFrameId: 'frame', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 });
    const changed = edit(db, row => { row.items = row.items.filter(item => item.kind !== 'lens'); delete row.deliveryDate; });
    expect(supplierOrderItems(changed)).toEqual([]); expect(changed.order).toBeUndefined(); expect(changed.frameOrders).toBeUndefined();
    expect(changed.revisions?.at(-1)?.previous.order).toMatchObject({ status: 'delivered' });
    expect(changed.revisions?.at(-1)?.previous.items.some(item => item.kind === 'lens')).toBe(true);
    expect(() => validateRecoveryDatabase(db)).not.toThrow();
  });
  it('stops an offline amendment when another device recorded a payment or edited the bill', () => {
    const { db } = fixture(), local = structuredClone(db); edit(local, row => { row.items[0].price = 1500; });
    const operation = makeOperation(db, local, 'pc'), remote = structuredClone(db);
    recordPaymentTransaction(remote, 'sale', 50, 'Cash');
    expect(() => applyOperation(remote, operation)).toThrow('changed on another device');
    const other = structuredClone(db); other.invoices[0].notes = 'Mobile correction';
    expect(() => applyOperation(other, operation)).toThrow('changed on another device');
    expect(applyOperation(db, operation).invoices[0].totals.total).toBe(1500);
  });
});

describe('shared bill numbering', () => {
  it('reuses unused gaps despite legacy reservations and skips issued numbers', () => {
    const { db } = fixture(); expect(seriesInfo(db, '2026').number).toBe('20260002');
    configureBillSeries(db, '2026', 1, '2026'); expect(seriesInfo(db, '2026').number).toBe('20260002');
    configureBillSeries(db, '2026', 19, '2026'); expect(seriesInfo(db, '2026').number).toBe('20260019');
    configureBillSeries(db, 'PO26-', 1, '2026'); expect(seriesInfo(db, '2026').number).toBe('PO26-0001');
  });
  it('assigns different permanent numbers to offline bills from two devices using the latest remote state', () => {
    const { db, invoice } = fixture(), pc = structuredClone(db), mobile = structuredClone(db);
    const draft = { ...invoice, id: 'pc', status: 'draft' as const, pendingPaid: 0 };
    finalizeTransaction(pc, draft, time); finalizeTransaction(mobile, { ...draft, id: 'mobile' }, time);
    const first = applyOperation(db, makeOperation(db, pc, 'pc'), true);
    const second = applyOperation(first, makeOperation(db, mobile, 'mobile'), true);
    expect(second.invoices.map(row => row.number)).toEqual(['20260001', '20260002', '20260003']);
    expect(second.invoices[2].numberAliases?.[0]).toMatch(/^OFF-2026-/);
  });
});

it('allows an unused bill number while editing and blocks numbers owned by other bills', () => {
  const { db, invoice } = fixture();
  expect(() => validateManualBillNumber(db, invoice, '20260019')).not.toThrow();
  const changed = edit(db, row => { row.number = '20260019'; });
  expect(changed.number).toBe('20260019'); expect(changed.numberAliases).toContain('20260001');
  db.invoices.push({ ...structuredClone(changed), id: 'other', number: '20260020', numberAliases: [] });
  expect(() => validateManualBillNumber(db, changed, '20260020')).toThrow('already used');
  configureBillSeries(db, '2026', 19, '2026'); expect(seriesInfo(db, '2026').number).toBe('20260021');
  configureBillSeries(db, 'B/26/', 2, '2026', 6); expect(seriesInfo(db, '2026').number).toBe('B/26/000002');
});

describe('renamed bill number release', () => {
  it('reuses Munabhai’s released 20260012 for Parshottam without changing stock, payments or search identity', () => {
    const { db } = fixture(); db.invoices[0].number = '20260012'; db.invoices[0].customerName = 'Munabhai';
    const second = finalizeTransaction(db, { ...structuredClone(db.invoices[0]), id: 'parshottam', customerName: 'PARSHOTTAM DOSHANI', status: 'draft' }, time);
    second.number = '20260015'; second.numberPending = false;
    const base = structuredClone(db), stock = db.products.map(row => row.stock), payments = structuredClone(db.payments);
    edit(db, row => { row.number = '20260010'; });
    const firstOperation = makeOperation(base, db, 'pc'), afterFirst = structuredClone(db);
    configureBillSeries(db, '2026', 12, '2026'); expect(seriesInfo(db, '2026').number).toBe('20260012');
    expect(searchWorkspace(db, '20260012').invoices).toHaveLength(0);
    const expected = structuredClone(second), input = { ...structuredClone(second), number: '20260012' };
    amendBillTransaction(db, input, { expected, expectedPayments: structuredClone(db.payments.filter(row => row.invoiceId === second.id)), reason: 'Correct bill sequence', paymentAdjustment: 'correction' }, time);
    expect(db.invoices.map(row => row.number)).toEqual(['20260010', '20260012']);
    expect(searchWorkspace(db, '20260012').invoices.map(row => row.customerName)).toEqual(['PARSHOTTAM DOSHANI']);
    expect(db.invoices[0].revisions?.[0].previous.number).toBe('20260012');
    expect(db.products.map(row => row.stock)).toEqual(stock); expect(db.payments).toEqual(payments);
    expect(() => assertRelationships(db)).not.toThrow();
    const remoteFirst = applyOperation(base, firstOperation, true);
    const remoteSecond = applyOperation(remoteFirst, makeOperation(afterFirst, db, 'pc'), true);
    expect(remoteSecond.invoices.map(row => row.number)).toEqual(['20260010', '20260012']);
    expect(() => validateRecoveryDatabase(remoteSecond)).not.toThrow();
    const empty = structuredClone(db); empty.invoices = []; empty.payments = []; empty.movements = [];
    expect(previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' }).selected.invoices).toHaveLength(2);
  });
  it('automatically assigns a number even when it appears in another bill’s old aliases', () => {
    const { db } = fixture(); edit(db, row => { row.number = '20260010'; });
    configureBillSeries(db, '2026', 1, '2026');
    const next = finalizeTransaction(db, { ...structuredClone(db.invoices[0]), id: 'new-sale', status: 'draft', pendingPaid: 0 }, time);
    assignPermanentBillNumbers(db, new Set([next.id])); expect(next.number).toBe('20260001');
    expect(() => assertRelationships(db)).not.toThrow();
  });
  it('blocks stale simultaneous renumbering even when item and payment details did not change', () => {
    const { db } = fixture(), before = structuredClone(db), local = structuredClone(db);
    edit(local, row => { row.notes = 'PC edit'; });
    const operation = makeOperation(before, local, 'pc');
    db.invoices[0].number = '20260099';
    expect(() => applyOperation(db, operation)).toThrow('changed on another device');
    expect(() => amendBillTransaction(db, { ...before.invoices[0], number: '20260020' }, { expected: before.invoices[0], expectedPayments: before.payments, reason: 'Stale number edit', paymentAdjustment: 'correction' }, time)).toThrow('changed on another device');
  });
  it('rejects current numbers with different letter case or surrounding whitespace', () => {
    const { db, invoice } = fixture(); db.invoices.push({ ...structuredClone(invoice), id: 'other', number: ' po/12 ', numberAliases: [] });
    expect(() => validateManualBillNumber(db, invoice, 'PO/12')).toThrow('already used');
    db.invoices[0].number = 'PO/12'; expect(() => assertRelationships(db)).toThrow('already in use');
  });
});


describe('permanent bill deletion', () => {
  it('requires exact confirmation and leaves records untouched on a stale payment or bill', () => {
    const { db, invoice } = fixture(), expected = structuredClone(invoice), payments = structuredClone(db.payments), before = JSON.stringify(db);
    expect(() => hardDeleteBillTransaction(db, expected, payments, 'delete')).toThrow('Type Delete');
    expect(JSON.stringify(db)).toBe(before);
    db.invoices[0].notes = 'Changed elsewhere';
    expect(() => hardDeleteBillTransaction(db, expected, payments, 'Delete')).toThrow('changed');
    db.invoices[0].notes = expected.notes; db.payments[0].amount++;
    expect(() => hardDeleteBillTransaction(db, expected, payments, 'Delete')).toThrow('Payments changed');
  });
  it('removes the bill, linked order, versions and payments while restoring stock once', () => {
    const { db, product } = fixture();
    db.invoices[0].order = order(); edit(db, row => { row.items[0].quantity = 2; });
    const before = structuredClone(db), next = structuredClone(db);
    hardDeleteBillTransaction(next, structuredClone(next.invoices[0]), structuredClone(next.payments), 'Delete');
    expect(next.invoices).toHaveLength(0); expect(next.payments).toHaveLength(0); expect(next.movements).toHaveLength(0);
    expect(next.products.find(row => row.id === product.id)!.stock).toBe(5);
    expect(next.customers).toEqual(before.customers); expect(next.prescriptions).toEqual(before.prescriptions);
    const op = makeOperation(before, next, 'pc');
    expect(applyOperation(before, op)).toMatchObject({ invoices: [], payments: [], movements: [] });
    expect(applyOperation(before, op).products.find(row => row.id === product.id)!.stock).toBe(5);
    expect(() => applyOperation(next, op)).toThrow('changed on another device');
    expect(() => validateRecoveryDatabase(next)).not.toThrow();
  });
  it('preserves later sales and rebases remaining movement balances', () => {
    const { db, invoice, product } = fixture();
    const second = structuredClone(invoice); second.id='other-sale'; second.number='Draft'; second.status='draft'; second.pendingPaid=0;
    finalizeTransaction(db, second, '2026-11-16T10:00:00Z'); assignPermanentBillNumbers(db, new Set([second.id]));
    const before=structuredClone(db), next=structuredClone(db);
    hardDeleteBillTransaction(next, structuredClone(next.invoices[0]), structuredClone(next.payments.filter(row=>row.invoiceId===invoice.id)), 'Delete');
    expect(next.invoices.map(row=>row.id)).toEqual(['other-sale']);
    expect(next.products.find(row=>row.id===product.id)!.stock).toBe(4);
    expect(next.movements).toHaveLength(1); expect(next.movements[0].balance).toBe(4);
    const remote=structuredClone(before); remote.products.find(row=>row.id===product.id)!.stock+=2;
    remote.movements.push({id:'restock',productId:product.id,type:'Adjustment',quantity:2,balance:5,date:'2026-11-17T00:00:00Z',note:'Restock'});
    const merged=applyOperation(remote,makeOperation(before,next,'pc'));
    expect(merged.products.find(row=>row.id===product.id)!.stock).toBe(6);
    expect(merged.movements.map(row=>row.balance)).toEqual([4,6]); assertRelationships(merged);
  });
  it('rejects deletion if a new payment arrived on another device', () => {
    const {db}=fixture(), next=structuredClone(db);
    hardDeleteBillTransaction(next,structuredClone(next.invoices[0]),structuredClone(next.payments),'Delete');
    const remote=structuredClone(db); recordPaymentTransaction(remote,'sale',50,'Cash');
    expect(()=>applyOperation(remote,makeOperation(db,next,'pc'))).toThrow('changed on another device');
  });
  it('reconciles imported sales with missing stock movements', () => {
    const {db,product}=fixture(); db.movements=[];
    const next=structuredClone(db); hardDeleteBillTransaction(next,structuredClone(next.invoices[0]),structuredClone(next.payments),'Delete');
    const merged=applyOperation(db,makeOperation(db,next,'pc'));
    expect(merged.products.find(row=>row.id===product.id)!.stock).toBe(5);
    expect(merged.movements[0]).toMatchObject({quantity:1,balance:5});
  });
  it('syncs deletion of a just-created offline bill after the server assigns its number', () => {
    const {db}=fixture(); db.invoices[0].number='OFF-2026-sale'; db.invoices[0].numberPending=true; db.invoices[0].numberAliases=[];
    db.movements.forEach(row=>{row.note='OFF-2026-sale';});
    const next=structuredClone(db); hardDeleteBillTransaction(next,structuredClone(next.invoices[0]),structuredClone(next.payments),'Delete');
    const remote=structuredClone(db); assignPermanentBillNumbers(remote,new Set(['sale']));
    const merged=applyOperation(remote,makeOperation(db,next,'pc'));
    expect(merged.invoices).toHaveLength(0); expect(merged.movements).toHaveLength(0); expect(merged.payments).toHaveLength(0);
  });

});
