import { describe, expect, it } from 'vitest';
import { createSeed, DEMO_SALES_TOTAL } from './seed';
import { calculate, dueFor, paidFor, report } from '../services/calculations';
import { dateKey } from '../utils/format';
import { supplierOrderItems, supplierOrderFor } from '../services/orderItems';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';

describe('portfolio sample ledger', () => {
  it('has exactly eight lakh in sales over 112 days with current activity and varied payment states', () => {
    const db = createSeed(), sales = db.invoices.filter(row => row.status === 'final');
    expect(report(db, { from: '', to: '' }).sales).toBe(DEMO_SALES_TOTAL);
    expect(sales).toHaveLength(160);
    const dates = sales.map(row => Date.parse(row.createdAt));
    expect((Math.max(...dates) - Math.min(...dates)) / 86400000).toBeGreaterThan(110);
    expect(sales.some(row => dateKey(row.createdAt) === dateKey())).toBe(true);
    expect(dates.every(date => date <= Date.now())).toBe(true);
    expect(sales.some(row => paidFor(db, row.id) === 0)).toBe(true);
    expect(sales.some(row => paidFor(db, row.id) > 0 && dueFor(db, row) > 0)).toBe(true);
    expect(sales.some(row => dueFor(db, row) === 0)).toBe(true);
    for (const row of sales) {
      expect(row.totals).toEqual(calculate(row.items, row.pricing));
      expect(dueFor(db, row)).toBeGreaterThanOrEqual(0);
    }
  });
  it('reconciles every stock balance and excludes unbilled orders from sales and payments', () => {
    const db = createSeed();
    for (const product of db.products) {
      const movements = db.movements.filter(row => row.productId === product.id);
      let balance = 0;
      for (const movement of movements) {
        balance += movement.quantity;
        expect(balance).toBe(movement.balance);
        expect(balance).toBeGreaterThanOrEqual(0);
      }
      expect(balance).toBe(product.stock);
    }
    const drafts = db.invoices.filter(row => row.orderOnly);
    expect(drafts).toHaveLength(8);
    expect(db.payments.every(row => db.invoices.some(invoice => invoice.id === row.invoiceId && invoice.status === 'final'))).toBe(true);
    const statuses = new Set(db.invoices.flatMap(invoice => supplierOrderItems(invoice).map(item => supplierOrderFor(invoice, item.id)?.status)));
    expect(statuses).toEqual(new Set(['pending', 'process', 'arrived', 'delivered']));
  });
  it('uses only fictional contacts, unique identifiers and valid record links', () => {
    const db = createSeed();
    expect(() => validateRecoveryDatabase(db)).not.toThrow();
    expect(db.settings.name).toBe('Patel Optics - Demo');
    expect(db.customers.length).toBeGreaterThanOrEqual(100);
    expect(db.products.length).toBeGreaterThanOrEqual(50);
    for (const customer of db.customers) {
      expect(customer.phone).toMatch(/^00000/);
      expect(customer.email).toMatch(/@example.com$/);
    }
    for (const table of [db.customers, db.products, db.invoices, db.payments, db.movements, db.prescriptions, db.expenses]) {
      expect(new Set(table.map(row => row.id)).size).toBe(table.length);
    }
    expect(new Set(db.invoices.map(row => row.number)).size).toBe(db.invoices.length);
    for (const invoice of db.invoices) {
      expect(db.customers.some(row => row.id === invoice.customerId)).toBe(true);
      for (const item of invoice.items) expect(db.products.some(row => row.id === item.productId)).toBe(true);
    }
  });
});
