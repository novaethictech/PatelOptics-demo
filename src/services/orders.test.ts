import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database, Invoice, LensOrder } from '../types';
import { createSeed } from '../data/seed';

const state = vi.hoisted(() => ({ db: undefined as Database | undefined }));
vi.mock('../store', () => ({ updateDatabase: async (operation: (db: Database) => void) => operation(state.db!) }));
import { changeOrderStatus, orderStatus, revertOrderStatus, saveLensOrder, sortedOrders } from './orders';
import { calculate } from './calculations';
import { applyOperation, makeOperation } from '../test-support/legacyMerge';
import { backupPayload } from './exports';
import { previewImport } from '../test-support/legacyImportValidation';

function attachLens(invoice: Invoice) {
  delete invoice.noDeliveryDate; invoice.deliveryDate = invoice.createdAt.slice(0, 10);
  invoice.items[0].kind = 'frame';
  invoice.items.push({ id: 'attached-lens', name: 'Single vision lens', sku: 'LENS', kind: 'lens', parentFrameId: invoice.items[0].id, quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0 });
}

describe('optional order header fields', () => {
  beforeEach(() => { state.db = createSeed(); });
  it('processes blank lens details and restores them after delivery', async () => {
    const db = state.db!, invoice = db.invoices.find(bill => bill.status === 'final')!;
    attachLens(invoice);
    const eye = { productType: '', size: '', index: '', supplier: '', fitterName: '' };
    await saveLensOrder(invoice.id, { brandType: '', frameType: '', orderBy: '', left: { ...eye }, right: { ...eye }, status: 'pending', updatedAt: '' }, undefined, invoice.items[0].id);
    expect(orderStatus(invoice)).toBe('process');
    await changeOrderStatus(invoice.id, 'arrived', undefined, structuredClone(invoice.frameOrders));
    await changeOrderStatus(invoice.id, 'delivered', undefined, structuredClone(invoice.frameOrders));
    expect(orderStatus(invoice)).toBe('delivered');
    const empty = createSeed(); empty.invoices = []; empty.payments = []; empty.movements = [];
    const preview = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
    expect(preview.selected.invoices).toEqual(expect.arrayContaining([expect.objectContaining({ id: invoice.id, frameOrders: invoice.frameOrders })]));
  });
  it('saves and imports a complete lens order with blank brand, frame type and order by', async () => {
    const db = state.db!, invoice = db.invoices.find(bill => bill.status === 'final')!;
    attachLens(invoice);
    const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lens supplier', fitterName: 'Fitter' };
    const order: LensOrder = { brandType: '', frameType: '', orderBy: '', left: { ...eye }, right: { ...eye }, status: 'process', updatedAt: '' };
    await saveLensOrder(invoice.id, order);
    expect(invoice.order).toMatchObject({ status: 'process', brandType: '', frameType: '', orderBy: '' });
    const empty = createSeed();
    empty.products = []; empty.customers = []; empty.prescriptions = []; empty.invoices = []; empty.payments = []; empty.movements = []; empty.expenses = [];
    const preview = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
    expect(preview.selected.invoices.find(row => row.id === invoice.id)).toMatchObject({ order: { brandType: '', frameType: '', orderBy: '', status: 'process' } });
    await changeOrderStatus(invoice.id, 'arrived', structuredClone(invoice.order));
    expect(invoice.order?.status).toBe('arrived');
    await changeOrderStatus(invoice.id, 'delivered', structuredClone(invoice.order));
    const delivered = structuredClone(invoice.order);
    await revertOrderStatus(invoice.id, delivered);
    expect(invoice.order).toMatchObject({ status: 'arrived', left: eye, right: eye });
    expect(invoice.order?.deliveredAt).toBeUndefined();
    await expect(revertOrderStatus(invoice.id, delivered)).rejects.toThrow('changed on another device');
    await revertOrderStatus(invoice.id, structuredClone(invoice.order));
    expect(invoice.order?.status).toBe('process'); expect(invoice.order?.arrivedAt).toBeUndefined();
    await revertOrderStatus(invoice.id, structuredClone(invoice.order));
    expect(invoice.order?.status).toBe('pending'); expect(invoice.order?.processingAt).toBeUndefined();
    await expect(revertOrderStatus(invoice.id, structuredClone(invoice.order))).rejects.toThrow('already Pending');
    await saveLensOrder(invoice.id, structuredClone(invoice.order!), structuredClone(invoice.order));
    expect(invoice.order?.status).toBe('process');
  });
});

it('keeps a changed delivered bill visible for supplier review until its details are acknowledged', async () => {
  const db = state.db = createSeed(), invoice = db.invoices.find(row => row.status === 'final')!;
  const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Fitter' };
  const order: LensOrder = { brandType: '', frameType: '', orderBy: '', left: eye, right: eye, status: 'delivered', updatedAt: new Date().toISOString() };
  invoice.items = [{ ...invoice.items[0], kind: 'frame' }];
  attachLens(invoice);
  invoice.frameOrders = { [invoice.items[0].id]: structuredClone(order) }; invoice.orderReviewRequired = true;
  expect(orderStatus(invoice)).toBe('pending');
  await saveLensOrder(invoice.id, order, structuredClone(order), invoice.items[0].id);
  expect(invoice.orderReviewRequired).toBeUndefined(); expect(orderStatus(invoice)).toBe('delivered');
});

it('processes, syncs, exports and restores a lens-only order through all phases', async () => {
  const db = state.db = createSeed(), invoice = db.invoices.find(row => row.status === 'final')!;
  invoice.items = [{ id: 'only-lens', name: 'Blue cut lens', sku: 'LENS', kind: 'lens', lensCategory: 'Blue cut', quantity: 1, price: 1000, cost: 0, discount: 0, taxRate: 0 }];
  delete invoice.noDeliveryDate; invoice.deliveryDate = invoice.createdAt.slice(0, 10); delete invoice.pricing;
  invoice.totals = calculate(invoice.items); invoice.pendingPaid = 0;
  db.payments = db.payments.filter(row => row.invoiceId !== invoice.id);
  const before = structuredClone(db);
  const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lens supplier', fitterName: 'Jay' };
  const order: LensOrder = { brandType: '', frameType: '', orderBy: 'Asha Demo', left: eye, right: eye, status: 'pending', updatedAt: '' };
  await saveLensOrder(invoice.id, order, undefined, 'only-lens');
  expect(orderStatus(invoice)).toBe('process');
  const synced = applyOperation(before, makeOperation(before, db, 'pc'));
  expect(synced.invoices.find(row => row.id === invoice.id)?.frameOrders?.['only-lens'].status).toBe('process');
  await changeOrderStatus(invoice.id, 'arrived', undefined, structuredClone(invoice.frameOrders));
  await changeOrderStatus(invoice.id, 'delivered', undefined, structuredClone(invoice.frameOrders));
  await revertOrderStatus(invoice.id, undefined, structuredClone(invoice.frameOrders));
  expect(orderStatus(invoice)).toBe('arrived');
  const empty = createSeed();
  empty.products = []; empty.customers = []; empty.prescriptions = []; empty.invoices = []; empty.payments = []; empty.movements = []; empty.expenses = [];
  const preview = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
  const restored = preview.selected.invoices.find(row => row.id === invoice.id) as Invoice;
  expect(restored.frameOrders?.['only-lens'].status).toBe('arrived');
});

it('rejects supplier status changes for an unlisted-frame or service-only bill', async () => {
  const db = state.db = createSeed(), invoice = db.invoices.find(row => row.status === 'final')!;
  invoice.items = [{ ...invoice.items[0], productId: undefined, kind: 'frame' }];
  expect(sortedOrders(db.invoices)).not.toContain(invoice);
  await expect(changeOrderStatus(invoice.id, 'arrived')).rejects.toThrow('no supplier items');
});
