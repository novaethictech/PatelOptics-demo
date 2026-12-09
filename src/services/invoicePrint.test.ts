import { describe, expect, it } from 'vitest';
import { calculate } from './calculations';
import { invoicePrintLines } from './invoicePrint';
import type { BillItem, BillPricing, Invoice } from '../types';
import { round } from '../utils/format';

const item = (price: number, overrides: Partial<BillItem> = {}): BillItem => ({
  id: String(price), name: 'Frame', sku: 'P0000001', quantity: 1, price, cost: 0, discount: 0, taxRate: 0, ...overrides,
});
const invoice = (items: BillItem[], pricing?: BillPricing) => ({ items, pricing, totals: calculate(items, pricing) }) as Invoice;
const sum = (values: number[]) => round(values.reduce((a, b) => a + b, 0));

describe('invoice print amounts', () => {
  it.each([0, 5, 18, 7.5])('uses the bill GST rate %s and discounts before tax', gstRate => {
    const bill = invoice([item(900), item(1200)], { discountMode: 'percent', discountValue: 10, gstEnabled: true, gstRate });
    const lines = invoicePrintLines(bill);
    expect(lines.map(row => row.taxRate)).toEqual([gstRate, gstRate]);
    expect(round(sum(lines.map(row => row.total)) - bill.totals.discount)).toBe(bill.totals.total);
    expect(sum(lines.map(row => row.tax))).toBe(bill.totals.tax);
    expect(lines[0].total).toBe(round(900 + round(810 * gstRate / 100)));
  });
  it('does not display stale item GST when bill GST is disabled', () => {
    const bill = invoice([item(100, { taxRate: 18 })], { discountMode: 'amount', discountValue: 5, gstEnabled: false, gstRate: 18 });
    expect(invoicePrintLines(bill)[0]).toMatchObject({ taxRate: 0, tax: 0, total: 100 });
  });
  it('keeps fixed-discount rounding exact over many small lines and a free lens', () => {
    const bill = invoice([...Array.from({ length: 53 }, (_, i) => item((i + 1) / 100)), item(0)], { discountMode: 'amount', discountValue: 1.11, gstEnabled: true, gstRate: 18 });
    const lines = invoicePrintLines(bill);
    expect(round(sum(lines.map(row => row.total)) - bill.totals.discount)).toBe(bill.totals.total);
    expect(sum(lines.map(row => row.tax))).toBe(bill.totals.tax);
    expect(lines.at(-1)).toMatchObject({ tax: 0, total: 0 });
  });
  it('preserves mixed GST and per-item discounts for older saved bills', () => {
    const bill = invoice([item(100, { quantity: 2, discount: 10, taxRate: 5 }), item(200, { discount: 25, taxRate: 18 })]);
    expect(invoicePrintLines(bill).map(row => [row.taxRate, row.tax, row.total])).toEqual([[5, 9, 209], [18, 27, 227]]);
    expect(round(sum(invoicePrintLines(bill).map(row => row.total)) - bill.totals.discount)).toBe(bill.totals.total);
  });
  it('handles a fully discounted bill and zero-value items without invalid amounts', () => {
    for (const bill of [invoice([item(0)], { discountMode: 'amount', discountValue: 0, gstEnabled: true, gstRate: 5 }), invoice([item(100)], { discountMode: 'percent', discountValue: 100, gstEnabled: true, gstRate: 18 })]) {
      expect(invoicePrintLines(bill)[0]).toMatchObject({ tax: 0, total: bill.totals.subtotal });
    }
  });
  it('shows the full 1050 product value when a 350 bill discount makes the payable total 700', () => {
    const bill = invoice([item(1050)], { discountMode: 'amount', discountValue: 350, gstEnabled: false, gstRate: 0 });
    expect(invoicePrintLines(bill)[0].total).toBe(1050);
    expect(bill.totals).toMatchObject({ subtotal: 1050, discount: 350, total: 700 });
  });
});
