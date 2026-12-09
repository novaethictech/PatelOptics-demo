import { describe, expect, it } from 'vitest';
import type { BillItem, Invoice } from '../types';
import { needsDelivery, supplierOrderFor, supplierOrderItems, supplierOrdersUrl } from './orderItems';
import { createSeed } from '../data/seed';
import { calculate } from './calculations';
import { sortedOrders } from './orders';
import { datasetRows } from './exports';
import { assertRelationships } from '../test-support/legacyMerge';

const line = (id: string, kind: BillItem['kind'], productId?: string, parentFrameId?: string): BillItem => ({
  id, kind, productId, parentFrameId, name: id, sku: id.toUpperCase(), quantity: 1, price: 1000, cost: 0, taxRate: 0, discount: 0,
});
const invoice = (items: BillItem[]) => ({ items }) as Invoice;

describe('supplier order eligibility', () => {
  it('excludes unlisted frames, services and inventory accessories', () => {
    expect(supplierOrderItems(invoice([line('unlisted', 'frame'), line('service', 'service'), line('case', 'item', 'stock-case')]))).toEqual([]);
  });
  it('does not order inventory frames without lenses or hide unrelated lens-only work behind them', () => {
    const frame = line('frame', 'frame', 'stock-frame');
    expect(needsDelivery(invoice([frame]))).toBe(false);
    expect(supplierOrderItems(invoice([frame]))).toEqual([]);
    const items = [frame, line('only-lens', 'lens', 'stock-lens')];
    expect(needsDelivery(invoice(items))).toBe(true);
    expect(supplierOrderItems(invoice(items)).map(row => row.id)).toEqual(['only-lens']);
  });
  it('keeps inventory frames and their linked lenses together as one supplier item', () => {
    const items = [line('frame', 'frame', 'stock-frame'), line('lens', 'lens', undefined, 'frame')];
    expect(supplierOrderItems(invoice(items)).map(row => row.id)).toEqual(['frame']);
  });
  it('includes only-lens sales and lenses attached to an unlisted frame, without ordering that frame', () => {
    const items = [line('unlisted', 'frame'), line('attached', 'lens', undefined, 'unlisted'), line('only-lens', 'lens'), line('service', 'service')];
    expect(supplierOrderItems(invoice(items)).map(row => row.id)).toEqual(['attached', 'only-lens']);
  });
  it('keeps legacy inventory sales eligible and excludes drafts and bill-only sales from Orders/export', () => {
    const db = createSeed(), template = db.invoices.find(row => row.status === 'final')!;
    db.invoices = [
      { ...template, id: 'bill-only', items: [line('unlisted', 'frame'), line('service', 'service')] },
      { ...template, id: 'only-lens', items: [line('lens', 'lens')] },
      { ...template, id: 'legacy-frame', items: [line('legacy', undefined, db.products[0].id), line('legacy-lens', 'lens', undefined, 'legacy')] },
      { ...template, id: 'frame-only', items: [line('counter-frame', 'frame', db.products[0].id)] },
      { ...template, id: 'draft', status: 'draft', items: [line('draft-lens', 'lens')] },
    ];
    expect(sortedOrders(db.invoices).map(row => row.id).sort()).toEqual(['legacy-frame', 'only-lens']);
    expect(datasetRows(db, { from: '', to: '' }).Orders.map(row => row.Invoice_ID).sort()).toEqual(['legacy-frame', 'only-lens']);
  });
  it('accepts lens-only order anchors during offline sync while rejecting unrelated service anchors', () => {
    const db = createSeed(), bill = db.invoices.find(row => row.status === 'final')!;
    db.payments = db.payments.filter(row => row.invoiceId !== bill.id);
    bill.pendingPaid = 0; bill.items = [line('lens', 'lens')]; bill.totals = calculate(bill.items);
    const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Jay' };
    bill.frameOrders = { lens: { brandType: '', frameType: '', orderBy: '', left: eye, right: eye, status: 'process', updatedAt: new Date().toISOString() } };
    expect(() => assertRelationships(db)).not.toThrow();
    bill.items[0].kind = 'service';
    expect(() => assertRelationships(db)).toThrow('supplier order');
  });
  it('preserves the saved supplier details for an older lens attached to an unlisted frame', () => {
    const bill = invoice([line('frame', 'frame'), line('lens', 'lens', undefined, 'frame')]);
    const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Jay' };
    bill.frameOrders = { frame: { brandType: '', frameType: '', orderBy: '', left: eye, right: eye, status: 'arrived', updatedAt: new Date().toISOString() } };
    expect(supplierOrderFor(bill, 'lens')).toBe(bill.frameOrders.frame);
  });
  it('leaves saved historical order details intact when a no-lens counter bill is excluded', () => {
    const bill = invoice([line('frame', 'frame', 'stock-frame')]);
    const eye = { productType: 'Single vision', size: '65', index: '1.56', supplier: 'Lab', fitterName: 'Jay' };
    bill.order = { brandType: '', frameType: '', orderBy: '', left: eye, right: eye, status: 'delivered', updatedAt: new Date().toISOString() };
    const before = structuredClone(bill);
    expect(supplierOrderItems(bill)).toEqual([]);
    expect(supplierOrderFor(bill, 'frame')).toBe(bill.order);
    expect(bill).toEqual(before);
  });
  it('creates encoded links for one bill, one customer or both', () => {
    expect(supplierOrdersUrl()).toBe('/customers/orders');
    expect(supplierOrdersUrl({ billId: 'bill/one', customerId: 'family + one' })).toBe('/customers/orders?bill=bill%2Fone&customer=family+%2B+one');
    expect(supplierOrdersUrl({ customerId: 'one' })).toBe('/customers/orders?customer=one');
  });
});
