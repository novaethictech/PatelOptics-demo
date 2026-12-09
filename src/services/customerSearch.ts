import type { Database } from '../types';
import { customerAccountSearch } from './billingAccounts';

const normalize = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
export function findBillingCustomers(db: Pick<Database, 'customers' | 'invoices'>, query: string) {
  const text = normalize(query), terms = text.split(/\s+/).filter(Boolean);
  const phoneQuery = query.replace(/\D/g, '');
  const phoneOnly = phoneQuery.length > 0 && /^[+\d\s()-]+$/.test(query);
  const accounts = customerAccountSearch(db);
  const visits = new Map<string, string>();
  for (const bill of db.invoices) if (bill.customerId && bill.status === 'final') {
    const date = bill.finalizedAt || bill.createdAt;
    if (date > (visits.get(bill.customerId) || '')) visits.set(bill.customerId, date);
  }
  return db.customers.filter(customer => {
    if (phoneOnly) return `${customer.phone} ${accounts.get(customer.id) || ''}`.replace(/\D/g, '').includes(phoneQuery);
    const haystack = normalize(`${customer.name} ${customer.phone} ${customer.city || ''} ${accounts.get(customer.id) || ''}`);
    return terms.every(term => haystack.includes(term));
  }).map(customer => ({ customer, lastVisit: visits.get(customer.id) || '', rank: text && normalize(customer.name) === text ? 3 : text && normalize(customer.name).startsWith(text) ? 2 : 0 }))
    .sort((a, b) => b.rank - a.rank || b.lastVisit.localeCompare(a.lastVisit) || b.customer.createdAt.localeCompare(a.customer.createdAt) || a.customer.name.localeCompare(b.customer.name));
}
