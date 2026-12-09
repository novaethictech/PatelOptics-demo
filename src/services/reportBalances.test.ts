import { expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { dueFor, report } from './calculations';
import { round } from '../utils/format';

it('keeps exact current balances when receipt dates, refunds and voided payments differ from the sales period', () => {
  const db = createSeed(), source = db.invoices.find(invoice => invoice.status === 'final')!;
  db.invoices = [
    { ...source, id: 'selected', finalizedAt: '2026-12-03T10:00:00Z' },
    { ...source, id: 'outside', finalizedAt: '2026-11-03T10:00:00Z' },
    { ...source, id: 'draft', status: 'draft' },
  ];
  db.payments = [
    { id: 'past', invoiceId: 'selected', amount: 300.125, method: 'Cash', date: '2026-11-02T10:00:00Z' },
    { id: 'current', invoiceId: 'selected', amount: 100.125, method: 'UPI', date: '2026-12-03T10:00:00Z' },
    { id: 'refund', invoiceId: 'selected', amount: 30.25, kind: 'refund', method: 'Cash', date: '2027-01-01T10:00:00Z' },
    { id: 'void', invoiceId: 'selected', amount: 99999, method: 'Cash', date: '2026-12-03T10:00:00Z', voidedAt: '2026-12-04T10:00:00Z' },
    { id: 'other', invoiceId: 'outside', amount: 50, method: 'Cash', date: '2026-12-03T10:00:00Z' },
  ];
  const result = report(db, { from: '2026-12-01', to: '2026-12-31' });
  expect(result.invoices.map(invoice => invoice.id)).toEqual(['selected']);
  expect(result.remainingPayment).toBe(dueFor(db, db.invoices[0]));
  expect(result.received).toBe(round(100.125 + 50));
});
