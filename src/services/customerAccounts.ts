import type { Database, Invoice } from '../types';
import { round } from '../utils/format';
import { paymentValue } from './calculations';

/** A bill has one payment account, even when it is visible in two profiles. */
export const paymentAccountId = (bill: Invoice) => bill.accountCustomerId || bill.customerId;
interface AccountSummary {
  bills: Invoice[]; purchases: Invoice[]; accountBills: Invoice[]; linkedBills: Invoice[];
  total: number; received: number; remaining: number; linkedRemaining: number; last?: string;
  unpaidBills: number; partialBills: number;
}
const empty = (): AccountSummary => ({ bills: [], purchases: [], accountBills: [], linkedBills: [], total: 0, received: 0, remaining: 0, linkedRemaining: 0, unpaidBills: 0, partialBills: 0 });
/** Build once per sync; filtering and sorting profiles do not rescan every payment. */
export function customerAccountSummaries(db: Database) {
  const summaries = new Map(db.customers.map(person => [person.id, empty()]));
  const paid = new Map<string, number>();
  db.payments.forEach(payment => paid.set(payment.invoiceId, (paid.get(payment.invoiceId) || 0) + paymentValue(payment)));
  const bills = db.invoices.filter(bill => bill.status === 'final').sort((a, b) => (b.finalizedAt || b.createdAt).localeCompare(a.finalizedAt || a.createdAt));
  for (const bill of bills) {
    const owner = paymentAccountId(bill), remaining = round(bill.totals.total - round(paid.get(bill.id) || 0));
    for (const id of new Set([bill.customerId, owner])) {
      const summary = id ? summaries.get(id) : undefined;
      if (summary) { summary.bills.push(bill); summary.last ||= bill.finalizedAt || bill.createdAt; if (remaining > 0) { if ((paid.get(bill.id) || 0) > 0) summary.partialBills++; else summary.unpaidBills++; } }
    }
    const buyer = bill.customerId ? summaries.get(bill.customerId) : undefined;
    if (buyer) {
      buyer.purchases.push(bill); buyer.total += bill.totals.total;
      if (owner !== bill.customerId) { buyer.linkedBills.push(bill); buyer.linkedRemaining += remaining; }
    }
    const account = owner ? summaries.get(owner) : undefined;
    if (account) { account.accountBills.push(bill); account.remaining += remaining; account.received += bill.totals.total - remaining; }
  }
  for (const summary of summaries.values()) for (const key of ['total', 'received', 'remaining', 'linkedRemaining'] as const) summary[key] = round(summary[key]);
  return summaries;
}
export const customerAccountStats = (db: Database, customerId: string) => customerAccountSummaries(db).get(customerId) || empty();

export function matchesCustomerPaymentFilter(summary: AccountSummary, filter: string) {
  if (filter === 'All customers') return true;
  if (filter === 'Remaining partial payment') return summary.partialBills > 0;
  if (filter === 'Unpaid payments') return summary.unpaidBills > 0;
  return summary.remaining > 0 || summary.linkedRemaining > 0;
}
