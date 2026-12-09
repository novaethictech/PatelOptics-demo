import type { Database } from '../types';
import { ensure } from './transactions';
import { updateDatabase } from '../store';

export type DeletableType = 'customer' | 'product' | 'prescription' | 'draft';
export function removeRecord(db: Database, type: DeletableType, id: string) {
  if (type === 'customer') {
    ensure(db.customers.some(x => x.id === id), 'Customer not found.');
    ensure(!db.invoices.some(x => x.customerId === id || x.accountCustomerId === id) && !db.prescriptions.some(x => x.customerId === id), 'This customer has linked bills, account entries or prescriptions. Keep the customer until those records are handled.');
    db.customers = db.customers.filter(x => x.id !== id);
  } else if (type === 'product') {
    ensure(db.products.some(x => x.id === id), 'Product not found.');
    ensure(!db.invoices.some(x => x.items.some(item => item.productId === id)), 'This product is used in a bill. Archive it to preserve the bill and stock history.');
    db.products = db.products.filter(x => x.id !== id);
    db.movements = db.movements.filter(x => x.productId !== id);
  } else if (type === 'prescription') {
    ensure(db.prescriptions.some(x => x.id === id), 'Prescription not found.');
    ensure(!db.invoices.some(x => x.prescriptionId === id), 'This prescription is linked to a bill and cannot be deleted.');
    db.prescriptions = db.prescriptions.filter(x => x.id !== id);
  } else {
    const invoice = db.invoices.find(x => x.id === id);
    ensure(invoice && invoice.status === 'draft', 'Only draft bills can be deleted here. Completed bills are protected.');
    db.invoices = db.invoices.filter(x => x.id !== id);
  }
}
export function deleteRecord(type: DeletableType, id: string) { return updateDatabase(db => removeRecord(db, type, id)); }
