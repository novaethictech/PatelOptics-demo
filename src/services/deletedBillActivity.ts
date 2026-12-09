import type { Database } from '../types';
import type { ActivityChange } from './activityDetails';

export function deletedBillActivity(previous: Database, next: Database) {
  const ids = new Set(previous.invoices.filter(bill => bill.status === 'final' && !next.invoices.some(row => row.id === bill.id)).map(bill => bill.id));
  const recordKeys = new Set<string>(), activityKeys = new Set<string>();
  for (const id of ids) { recordKeys.add(`invoices~${encodeURIComponent(id)}`); activityKeys.add(`Bills:${id}`); }
  for (const row of previous.payments) if (ids.has(row.invoiceId)) { recordKeys.add(`payments~${encodeURIComponent(row.id)}`); activityKeys.add(`Payments:${row.id}`); }
  for (const row of previous.movements) if (row.invoiceId && ids.has(row.invoiceId)) { recordKeys.add(`movements~${encodeURIComponent(row.id)}`); activityKeys.add(`Stock changes:${row.id}`); }
  const numbers = previous.invoices.filter(bill => ids.has(bill.id)).flatMap(bill => [bill.number, ...(bill.numberAliases || [])]);
  return { count: ids.size, recordKeys, numbers, filter: (changes: ActivityChange[]) => changes.filter(change => !activityKeys.has(`${change.table}:${change.id}`)) };
}
