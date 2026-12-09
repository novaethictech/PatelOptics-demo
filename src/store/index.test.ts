import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBillingSession } from '../services/billingSession';
import { finalizeTransaction } from '../services/transactions';
import { paidFor, report } from '../services/calculations';
import { dateKey } from '../utils/format';

class MemoryStorage implements Storage {
  entries = new Map<string, string>();
  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) { this.entries.set(key, value); }
}
beforeEach(() => { vi.resetModules(); vi.stubGlobal('localStorage', new MemoryStorage()); vi.stubGlobal('window', { addEventListener: vi.fn() }); });
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('standalone demo workflow', () => {
  it('creates a numbered paid bill locally and reloads it without sign-in or a server', async () => {
    const store = await import('./index');
    const before = store.getDatabase(), product = before.products.find(row => row.category === 'Frames' && row.stock > 2)!;
    let id = '';
    await store.updateDatabase(db => {
      const invoice = createBillingSession(db, db.customers[0], { bookBy: 'Asha Demo', reference: 'Local workflow test' }, true);
      id = invoice.id;
      invoice.items = [{ id: 'local-item', productId: product.id, sku: product.sku, name: product.name, quantity: 1, price: 1300, cost: product.cost, kind: 'frame', discount: 0, taxRate: 0 }];
      invoice.noDeliveryDate = true; delete invoice.deliveryDate;
      invoice.pendingPaid = 1300; invoice.paymentMode = 'full';
      finalizeTransaction(db, invoice);
    });
    const after = store.getDatabase(), bill = after.invoices.find(row => row.id === id)!;
    expect(bill.number).toBe(`DEMO-${dateKey().slice(0, 4)}-0161`);
    expect(bill.numberPending).toBe(false);
    expect(paidFor(after, id)).toBe(1300);
    expect(report(after, { from: '', to: '' }).sales).toBe(801300);
    expect(after.products.find(row => row.id === product.id)?.stock).toBe(product.stock - 1);
    vi.resetModules();
    const reloaded = await import('./index');
    expect(reloaded.getDatabase().invoices.find(row => row.id === id)?.number).toBe(bill.number);
    expect(reloaded.getDatabase().settings.name).toBe('Patel Optics - Demo');
  });
  it('isolates changes and reset to demo keys and restores exactly eight lakh of samples', async () => {
    localStorage.setItem('production:do-not-touch', 'original records');
    const store = await import('./index');
    await store.updateDatabase(db => { db.expenses = []; });
    expect(store.getDatabase().expenses).toHaveLength(0);
    store.resetDemoData();
    expect(store.getDatabase().expenses).toHaveLength(30);
    expect(report(store.getDatabase(), { from: '', to: '' }).sales).toBe(800000);
    expect(localStorage.getItem('production:do-not-touch')).toBe('original records');
    expect([...((localStorage as MemoryStorage).entries.keys())].filter(key => key !== 'production:do-not-touch')).toEqual(['patel-optics-demo:sample-data:v1']);
  });
  it('keeps a failed transaction from changing stored stock or sales', async () => {
    const store = await import('./index'), before = JSON.stringify(store.getDatabase());
    await expect(store.updateDatabase(db => { db.products[0].stock = 999; throw new Error('Sample validation failed'); })).rejects.toThrow('Sample validation failed');
    expect(JSON.stringify(store.getDatabase())).toBe(before);
  });
});
