import type { Invoice, Payment } from '../types';
import { round } from '../utils/format';
import { paymentValue } from './calculations';

/** One pass per payment snapshot, shared by every visible bill/order. */
export function paymentIndex(payments: Payment[]) {
  const totals = new Map<string, number>();
  for (const payment of payments) totals.set(payment.invoiceId, (totals.get(payment.invoiceId) || 0) + paymentValue(payment));
  for (const [id, amount] of totals) totals.set(id, round(amount));
  return totals;
}

export function indexedPayment(invoice: Invoice, totals: ReadonlyMap<string, number>) {
  const received = totals.get(invoice.id) || 0;
  const remaining = invoice.status === 'draft' ? 0 : round(invoice.totals.total - received);
  const status = invoice.status === 'draft' ? 'Draft' : remaining <= 0 ? 'Paid' : received > 0 ? 'Partial' : 'Unpaid';
  return { received, remaining, status };
}
