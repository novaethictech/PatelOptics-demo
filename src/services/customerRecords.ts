import type { Customer, Database } from '../types';
import { canonicalPhone, samePhone } from '../utils/internationalPhone';

export function saveCustomerRecord(db: Database, input: Customer): Customer {
  const customer = { ...input, name: input.name.trim(), phone: canonicalPhone(input.phone, input.countryCode) };
  if (input.firstName !== undefined && !input.firstName.trim()) throw new Error('First name is required.');
  if (!customer.name) throw new Error('Customer name is required.');
  if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error('Enter a valid email address.');
  if (db.customers.some(c => c.id !== customer.id && samePhone(c, customer) && c.name.trim().toLowerCase() === customer.name.toLowerCase())) throw new Error('This customer already exists. Select them below.');
  db.customers = [...db.customers.filter(c => c.id !== customer.id), customer];
  return customer;
}
