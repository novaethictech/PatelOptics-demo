import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { dueFor, paidFor, paymentStatus } from './calculations';
import { indexedPayment, paymentIndex } from './paymentIndex';
import type { Payment } from '../types';

describe('payment index for bill and order lists', () => {
  it('matches accounting calculations for refunds, voids, drafts, overpayments and fractional totals', () => {
    const db = createSeed();
    const base = db.invoices[0];
    db.invoices = ['unpaid', 'partial', 'paid', 'overpaid', 'refunded', 'voided', 'fractional', 'draft'].map((id, index) => ({
      ...base, id, status: index === 7 ? 'draft' : 'final', totals: { ...base.totals, total: 100 },
    }));
    const payment = (invoiceId: string, amount: number, extra: Partial<Payment> = {}): Payment => ({ id: crypto.randomUUID(), invoiceId, amount, method: 'Cash', date: '2026-12-08', ...extra });
    db.payments = [payment('partial', 40), payment('paid', 100), payment('overpaid', 120), payment('refunded', 100), payment('refunded', 30, { kind: 'refund' }), payment('voided', 100, { voidedAt: '2026-12-08' }), payment('fractional', 49.995), payment('fractional', 49.995), payment('draft', 50)];
    const totals = paymentIndex(db.payments);
    for (const invoice of db.invoices) expect(indexedPayment(invoice, totals)).toEqual({ received: paidFor(db, invoice.id), remaining: dueFor(db, invoice), status: paymentStatus(db, invoice) });
  });

  it('rebuilds after payment corrections without changing the previous snapshot', () => {
    const db = createSeed(), invoice = { ...db.invoices[0], status: 'final' as const, totals: { ...db.invoices[0].totals, total: 100 } };
    const payment: Payment = { id: 'payment', invoiceId: invoice.id, amount: 40, method: 'UPI', date: '2026-12-08' };
    const before = paymentIndex([payment]);
    const after = paymentIndex([{ ...payment, voidedAt: '2026-12-08' }, { ...payment, id: 'corrected', amount: 100 }]);
    expect(indexedPayment(invoice, before).remaining).toBe(60);
    expect(indexedPayment(invoice, after)).toEqual({ received: 100, remaining: 0, status: 'Paid' });
  });
});
