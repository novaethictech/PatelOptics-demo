import type { Customer, Database, Invoice } from '../types';

export const accountLabel = (person: Customer) => person.phone ? `${person.name} · ${person.phone}` : person.name;
export function findAccountCustomer(customers: Customer[], query: string) {
  const text = query.trim().toLocaleLowerCase();
  if (!text) return;
  const labeled = customers.filter(person => accountLabel(person).toLocaleLowerCase() === text);
  if (labeled.length === 1) return labeled[0];
  const digits = query.replace(/\D/g, '');
  const matches = customers.filter(person => person.name.trim().toLocaleLowerCase() === text || digits.length >= 7 && /^[+\d\s().-]+$/.test(query) && [person.phone.replace(/\D/g, ''), person.phone.replace(/^\+91(?=\d{10}$)/, '')].includes(digits));
  return matches.length === 1 ? matches[0] : undefined;
}
/** A typed name is a searchable bill label. It creates no contact or second payment account. */
export function accountSearchText(db: Pick<Database, 'customers'>, bill: Invoice) {
  const person = db.customers.find(customer => customer.id === bill.accountCustomerId);
  return [bill.accountName, bill.accountCustomerName, person?.name, person?.phone].filter(Boolean).join(' ');
}
export function customerAccountSearch(db: Pick<Database, 'customers' | 'invoices'>) {
  const index = new Map<string, string>();
  const accounts = new Map(db.customers.map(person => [person.id, person]));
  for (const bill of db.invoices) {
    const person = accounts.get(bill.accountCustomerId || '');
    const text = [bill.accountName, bill.accountCustomerName, person?.name, person?.phone].filter(Boolean).join(' ');
    for (const id of new Set([bill.customerId, bill.accountCustomerId])) if (id) index.set(id, `${index.get(id) || ''} ${text}`);
  }
  return index;
}
