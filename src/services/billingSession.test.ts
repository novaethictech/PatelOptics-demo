import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { BillItem, Customer } from '../types';
import { createBillingSession } from './billingSession';
import { addDeliveryDay, nextBillNumber, reserveBillNumber } from './billingNumbers';
import { calculate, invoiceLineTotals, report } from './calculations';
import { finalizeTransaction, validateInvoice } from './transactions';
import { saveCustomerRecord } from './customerRecords';
import { canonicalPhone, phoneCountries, samePhone } from '../utils/internationalPhone';
import { backupPayload } from './exports';
import { previewImport } from '../test-support/legacyImportValidation';
import { removeRecord } from './deleteRecords';
import { dateKey } from '../utils/format';
import { upgradeProductSerials } from './skuMigration';
import { mergeSettings } from './settingsMerge';

const customer: Customer = { id: 'member', firstName: 'Mira', lastName: 'Patel', name: 'Mira Patel', phone: '+919876543210', countryCode: '+91', country: 'IN', city: 'Bhuj', email: '', notes: '', createdAt: '2026-11-12T04:00:00Z' };
const booking = { bookBy: 'Asha Demo', reference: 'Referral 21' };
function sale() {
  const db = createSeed();
  const invoice = createBillingSession(db, customer, { ...booking, accountCustomerId: db.customers[0].id });
  const product = db.products.find(p => p.category === 'Frames' && p.stock > 0)!;
  invoice.items = [
    { id: 'frame', productId: product.id, sku: product.sku, name: product.name, quantity: 1, price: 1000, cost: product.cost, discount: 0, taxRate: 0, kind: 'frame' },
    { id: 'lens', sku: 'LENS', name: 'Single vision lens', quantity: 1, price: 500, cost: 0, discount: 0, taxRate: 0, kind: 'lens', parentFrameId: 'frame', lensCategory: 'Single vision' },
  ];
  return { db, invoice, product };
}
describe('single-column billing data', () => {
  it.each(['Cash', 'UPI', 'Other', 'Card', 'Online'] as const)('uses three entry methods without losing the %s default detail', method => {
    const db = createSeed();
    db.settings.paymentMethod = method;
    const invoice = createBillingSession(db, customer, booking);
    expect(invoice.method).toBe(method === 'Cash' || method === 'UPI' ? method : 'Other');
    expect(invoice.methodDetails).toBe(method === 'Card' || method === 'Online' ? method : undefined);
    expect(db.settings.paymentMethod).toBe(method);
  });
  it('bills customers without mobile numbers and preserves middle names through backup import', () => {
    const db = createSeed();
    const person = { ...customer, phone: '', middleName: 'Jay', name: 'Mira Asha Demo' };
    const invoice = createBillingSession(db, person, booking);
    const other = { ...person, id: 'another-no-phone' };
    saveCustomerRecord(db, other);
    expect(samePhone(person, other)).toBe(false);
    expect(canonicalPhone('  ', '+91')).toBe('');
    invoice.items = [{ id: 'service', sku: 'SERVICE', kind: 'service', name: 'Repair', quantity: 1, price: 100, cost: 0, discount: 0, taxRate: 0 }];
    const saved = finalizeTransaction(db, invoice);
    expect(saved).toMatchObject({ customerName: 'Mira Asha Demo', customerPhone: '', status: 'final' });
    const empty = createSeed(); empty.customers = []; empty.invoices = []; empty.payments = []; empty.movements = []; empty.prescriptions = [];
    const preview = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
    expect(preview.selected.customers).toEqual(expect.arrayContaining([expect.objectContaining({ id: person.id, middleName: 'Jay', phone: '' }), expect.objectContaining({ id: other.id, phone: '' })]));
    expect(preview.selected.invoices).toEqual(expect.arrayContaining([expect.objectContaining({ id: saved.id, customerPhone: '' })]));
  });
  it.each([false, true])('finalizes frame-only payment with unlisted=%s, without requiring a lens', unlisted => {
    const { db, invoice, product } = sale(), stock = product.stock;
    invoice.items = [invoice.items[0]];
    if (unlisted) { delete invoice.items[0].productId; invoice.items[0].sku = 'UNLISTED'; }
    invoice.pendingPaid = 400;
    const saved = finalizeTransaction(db, invoice);
    expect(saved.status).toBe('final'); expect(saved.totals.total).toBe(1000);
    expect(db.payments.find(payment => payment.invoiceId === invoice.id)?.amount).toBe(400);
    expect(product.stock).toBe(stock - (unlisted ? 0 : 1));
  });
  it('saves customer details without consuming a bill number or assuming payment', () => {
    const { db, invoice, product } = sale(), beforeStock = product.stock;
    expect(invoice.number).toMatch(/^DRAFT-/); expect(invoice.paymentMode).toBe('unpaid'); expect(db.settings.invoiceSequences?.[dateKey().slice(0, 4)]).toBe(160);
    expect(invoice).toMatchObject({ customerId: customer.id, customerName: 'Mira Patel', accountCustomerId: db.customers[0].id, bookBy: 'Asha Demo', reference: 'Referral 21', city: 'Bhuj', status: 'draft' });
    expect(invoice.deliveryDate).toBe(dateKey()); expect(invoice.pricing?.gstEnabled).toBe(false);
    expect(db.settings.bookingStaff).toContain('Asha Demo'); expect(product.stock).toBe(beforeStock);
    const first = invoice.number; db.invoices = db.invoices.filter(i => i.id !== invoice.id);
    expect(reserveBillNumber(db)).not.toBe(first);
    expect(reserveBillNumber(db, '2027-01-01T01:00:00Z')).toBe('20270001');
  });
  it('fills an unused gap while retaining imported bill numbers', () => {
    const db = createSeed(); delete db.settings.billSeries; db.invoices[0].number = '20260042';
    expect(nextBillNumber(db, '2026-11-12T00:00:00Z')).toBe('20260001');
  });
  it('supports shared family phone numbers but rejects the same person twice', () => {
    const db = createSeed(); saveCustomerRecord(db, customer);
    saveCustomerRecord(db, { ...customer, id: 'other-member', name: 'Arun Patel', firstName: 'Arun' });
    expect(db.customers.filter(c => c.phone === customer.phone)).toHaveLength(2);
    expect(() => saveCustomerRecord(db, { ...customer, id: 'duplicate', phone: '9876543210', countryCode: undefined })).toThrow('already exists');
    expect(samePhone({ phone: '9876543210' }, customer)).toBe(true);
  });
  it('normalizes India, US and UAE numbers and supplies searchable country names/codes', () => {
    expect(canonicalPhone('98765 43210', '+91')).toBe('+919876543210');
    expect(canonicalPhone('2133734253', '+1')).toBe('+12133734253');
    expect(canonicalPhone('501234567', '+971')).toBe('+971501234567');
    expect(canonicalPhone('+4512345678')).toBe('+4512345678');
    expect(() => canonicalPhone('123', '+91')).toThrow('valid mobile');
    expect(phoneCountries.find(row => row.country === 'IN')).toMatchObject({ name: 'India', code: '+91' });
  });
  it('applies a single discount before optional GST and saves a unique temporary reference at finalization', () => {
    const { db, invoice, product } = sale(), stock = product.stock;
    invoice.pricing = { discountMode: 'percent', discountValue: 10, gstEnabled: true, gstRate: 5 };
    expect(calculate(invoice.items, invoice.pricing)).toMatchObject({ subtotal: 1500, discount: 150, tax: 67.5, total: 1417.5 });
    const saved = finalizeTransaction(db, invoice);
    expect(saved.number).toMatch(/^OFF-/); expect(saved.numberPending).toBe(true); expect(saved.totals.total).toBe(1417.5); expect(product.stock).toBe(stock - 1);
    expect(invoiceLineTotals(saved).reduce((sum, amount) => sum + amount, 0)).toBe(saved.totals.total);
    const r = report(db, { from: dateKey(), to: dateKey() });
    expect(Math.round(r.products.reduce((sum, row) => sum + row.sales, 0) * 100)).toBe(Math.round(r.sales * 100));
  });
  it('supports fixed discount and 18%, custom or disabled GST without changing line prices', () => {
    const { invoice } = sale(); const prices = invoice.items.map(item => item.price);
    const p = { discountMode: 'amount' as const, discountValue: 200, gstEnabled: true, gstRate: 18 };
    expect(calculate(invoice.items, p)).toMatchObject({ discount: 200, tax: 234, total: 1534 });
    expect(calculate(invoice.items, { ...p, gstRate: 12.5 }).total).toBe(1462.5);
    expect(calculate(invoice.items, { ...p, gstEnabled: false }).total).toBe(1300);
    expect(invoice.items.map(item => item.price)).toEqual(prices);
  });
  it('allows frame-only validation but blocks bad discounts, orphan lenses and overpayments before stock changes', () => {
    const { db, invoice, product } = sale(), stock = product.stock;
    invoice.items.pop(); expect(() => validateInvoice(db, invoice, true)).not.toThrow();
    invoice.items.push({ id: 'orphan', name: 'Lens', sku: 'LENS', quantity: 1, price: 0, cost: 0, discount: 0, taxRate: 0, kind: 'lens', parentFrameId: 'missing' });
    expect(() => validateInvoice(db, invoice, true)).toThrow('existing frame');
    const valid = sale().invoice; valid.id = invoice.id; valid.pricing!.discountValue = 101;
    expect(() => validateInvoice(db, valid, true)).toThrow('bill discount');
    valid.pricing!.discountValue = 0; valid.pendingPaid = 10000;
    expect(() => validateInvoice(db, valid, true)).toThrow('Amount paid'); expect(product.stock).toBe(stock);
  });
  it('allows an unlisted frame and custom lens without creating inventory records', () => {
    const { db, invoice } = sale(); const count = db.products.length;
    delete invoice.items[0].productId; invoice.items[0].sku = 'UNLISTED'; invoice.items[0].cost = 0;
    finalizeTransaction(db, invoice);
    expect(db.products).toHaveLength(count); expect(db.movements.some(m => m.invoiceId === invoice.id)).toBe(false);
  });
  it('imports the family head dependency and international contact with pricing metadata intact', () => {
    const { db, invoice } = sale(); invoice.pricing!.gstEnabled = true; finalizeTransaction(db, invoice);
    const empty = { ...createSeed(), products: [], customers: [], invoices: [], payments: [], movements: [], prescriptions: [], expenses: [], backups: [] };
    const result = previewImport(backupPayload(db, { from: '', to: '' }, 'All available records'), empty, { from: '', to: '' });
    expect(result.conflicts).toEqual([]);
    expect(result.selected.invoices.find(i => i.id === invoice.id)).toMatchObject({ accountCustomerId: invoice.accountCustomerId, pricing: invoice.pricing });
    expect(() => removeRecord(db, 'customer', invoice.accountCustomerId!)).toThrow('linked');
  });
  it('keeps the SKU counter and printed aliases while preserving finalized historic lines', () => {
    const db = createSeed(), historic = structuredClone(db.invoices);
    db.products[0].skuEditable = false; db.products[0].sku = 'PO-26-NO-SG-001';
    upgradeProductSerials(db);
    expect(db.products[0].sku).toBe('P0000061'); expect(db.products[0].skuAliases).toContain('PO-26-NO-SG-001');
    expect(db.invoices).toEqual(historic); expect(upgradeProductSerials(db)).toBe(0);
    db.products = db.products.filter(p => p.sku !== 'P0000061'); expect(db.settings.skuSequence).toBe(61);
  });
  it('handles delivery month/year boundaries and preserves counters during unrelated settings edits', () => {
    expect(addDeliveryDay('2026-12-31')).toBe('2027-01-01');
    const original = { ...createSeed().settings, invoiceSequences: { '2026': 1 }, bookingStaff: ['Asha Demo'] };
    const edited = structuredClone(original); edited.name = 'New shop name';
    const merged = mergeSettings(original, edited, { ...original, invoiceSequences: { '2026': 2 } });
    expect(merged.invoiceSequences?.['2026']).toBe(2); expect(merged.name).toBe('New shop name');
  });
  it('reconciles rounding when a bill discount is allocated to report lines', () => {
    const { invoice } = sale(); invoice.items = [1, 2, 3].map(n => ({ ...invoice.items[0], id: String(n), price: .01, kind: 'item' as const } as BillItem));
    invoice.pricing = { discountMode: 'amount', discountValue: .01, gstEnabled: false, gstRate: 5 };
    expect(invoiceLineTotals(invoice).reduce((sum, value) => sum + value, 0)).toBe(.02);
  });
  it('keeps report line allocations nonnegative across many low-value items', () => {
    const { invoice } = sale();
    invoice.items = Array.from({ length: 100 }, (_, n) => ({ ...invoice.items[0], id: String(n), price: .01, quantity: 1, kind: 'item' as const }));
    invoice.pricing = { discountMode: 'percent', discountValue: 50, gstEnabled: false, gstRate: 5 };
    const values = invoiceLineTotals(invoice);
    expect(values.every(value => value >= 0 && value <= .01)).toBe(true);
    expect(Math.round(values.reduce((sum, value) => sum + value, 0) * 100)).toBe(50);
  });
});
