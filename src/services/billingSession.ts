import { paymentChoice } from './paymentOptions';
import type { Customer, Database, Invoice } from '../types';
import { calculate } from './calculations';
import { draftReference } from './billSeries';
import { saveCustomerRecord } from './customerRecords';
import { dateKey, now, uid } from '../utils/format';

export interface BookingDetails { bookBy: string; reference: string; accountCustomerId?: string; accountName?: string; city?: string }
export function createBillingSession(db: Database, customer: Customer, details: BookingDetails, existing = false): Invoice {
  if (!details.bookBy.trim()) throw new Error('Book by is required.');
  if (details.bookBy.length > 100 || details.reference.length > 250) throw new Error('Book by or reference is too long.');
  if (details.accountCustomerId && !db.customers.some(c => c.id === details.accountCustomerId)) throw new Error('Choose an existing account customer.');
  if (details.accountName && details.accountName.trim().length > 150) throw new Error('Keep the account name within 150 characters.');
  if (existing && !db.customers.some(c => c.id === customer.id)) throw new Error('Customer is unavailable. Select them again.');
  const person = saveCustomerRecord(db, customer);
  if (!person) throw new Error('Customer is unavailable. Select them again.');
  const account = details.accountCustomerId ? db.customers.find(c => c.id === details.accountCustomerId) : person;
  if (!account) throw new Error('Choose an existing account customer.');
  db.settings.bookingStaff = [...new Set(['Asha Demo', ...(db.settings.bookingStaff || [])])];
  const invoice: Invoice = {
    id: uid(), number: '', status: 'draft', customerId: person.id, customerName: person.name, customerPhone: person.phone,
    accountCustomerId: account.id, accountCustomerName: account.name, bookBy: details.bookBy.trim(), reference: details.reference.trim(), city: details.city || person.city || '',
    ...(!details.accountCustomerId && details.accountName?.trim() ? { accountName: details.accountName.trim() } : {}),
    deliveryDate: dateKey(), pricing: { discountMode: 'percent', discountValue: 0, gstEnabled: false, gstRate: 5 },
    items: [], totals: calculate([]), createdAt: now(), notes: '', pendingPaid: 0, paymentMode: 'unpaid', method: paymentChoice(db.settings.paymentMethod),
    ...(['Card', 'Online'].includes(db.settings.paymentMethod) ? { methodDetails: db.settings.paymentMethod } : {}),
  };
  invoice.number = draftReference(invoice.id); db.invoices.push(invoice); return invoice;
}
