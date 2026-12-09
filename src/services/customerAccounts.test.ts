import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { customerAccountStats, matchesCustomerPaymentFilter } from './customerAccounts';
import { dueFor } from './calculations';

describe('family payment accounts', () => {
  it('shows a linked bill in both profiles while counting remaining payment only once', () => {
    const db = createSeed(), [member, head] = db.customers, original = db.invoices[0];
    db.customers = [member, head];
    db.invoices = [
      { ...structuredClone(original), id: 'member-bill', customerId: member.id, customerName: member.name, accountCustomerId: head.id, accountCustomerName: head.name, status: 'final', totals: { ...original.totals, total: 1000 } },
      { ...structuredClone(original), id: 'head-bill', customerId: head.id, customerName: head.name, accountCustomerId: head.id, status: 'final', totals: { ...original.totals, total: 500 } },
    ];
    db.payments = [{ id: 'payment-1', invoiceId: 'member-bill', amount: 250, date: original.createdAt, method: 'Cash' }];
    const person = customerAccountStats(db, member.id), account = customerAccountStats(db, head.id);
    expect(person.bills.map(bill => bill.id)).toContain('member-bill');
    expect(account.bills.map(bill => bill.id)).toContain('member-bill');
    expect(person).toMatchObject({ total: 1000, remaining: 0, linkedRemaining: 750 });
    expect(account).toMatchObject({ total: 500, remaining: 1250, linkedRemaining: 0 });
    expect(person).toMatchObject({ partialBills: 1, unpaidBills: 0 });
    expect(account).toMatchObject({ partialBills: 1, unpaidBills: 1 });
    expect(matchesCustomerPaymentFilter(person, 'Remaining partial payment')).toBe(true);
    expect(matchesCustomerPaymentFilter(person, 'Unpaid payments')).toBe(false);
    expect(matchesCustomerPaymentFilter(account, 'Unpaid payments')).toBe(true);
    expect(person.remaining + account.remaining).toBe(db.invoices.reduce((sum, bill) => sum + dueFor(db, bill), 0));
    db.payments.push({ id: 'payment-2', invoiceId: 'member-bill', amount: 750, date: original.createdAt, method: 'Online' });
    expect(customerAccountStats(db, member.id).linkedRemaining).toBe(0);
    expect(matchesCustomerPaymentFilter(customerAccountStats(db, member.id), 'Remaining partial payment')).toBe(false);
    expect(customerAccountStats(db, head.id).remaining).toBe(500);
  });
  it('keeps old bills without a separate account under their customer', () => {
    const db = createSeed(), customer = db.customers[0], bill = structuredClone(db.invoices[0]);
    delete bill.accountCustomerId;
    bill.customerId = customer.id; bill.status = 'final';
    db.invoices = [bill]; db.payments = [];
    expect(customerAccountStats(db, customer.id).remaining).toBe(bill.totals.total);
    expect(customerAccountStats(db, customer.id).linkedBills).toHaveLength(0);
  });
});
