import type { BillItem, Customer, Database, Invoice } from '../types';
import { calculate } from './calculations';
import { saveCustomerRecord } from './customerRecords';
import { ensure, validateInvoice } from './transactions';
import { stableBackupJson } from './stableJson';
import { dateKey, now, uid } from '../utils/format';
import { updateDatabase } from '../store';
import { revisedOrders } from './supplierOrderRevision';

export interface StandaloneOrderInput { customer: Customer; existingCustomer: boolean; items: BillItem[]; deliveryDate: string; notes: string }
export const unbilledOrder = (invoice: Invoice) => invoice.status === 'draft' && !!invoice.orderReference;
export const orderLabel = (invoice: Invoice) => invoice.status === 'final' ? `Bill ${invoice.number}` : `Order ${invoice.orderReference || invoice.number}`;
function currentExpected(db: Database, expected: Invoice) {
  const current = db.invoices.find(row => row.id === expected.id);
  ensure(current && stableBackupJson(current) === stableBackupJson(expected), 'This order changed. Reopen it before saving.');
  return current;
}
export function saveStandaloneOrderTransaction(db: Database, input: StandaloneOrderInput, expected?: Invoice, timestamp = now()) {
  const current = expected ? currentExpected(db, expected) : undefined;
  ensure(!current || current.orderOnly && current.status === 'draft', 'Continue the linked bill to change these items.');
  ensure(!current?.orderCancelledAt, 'Restore this order before editing it.');
  ensure(input.items.length > 0 && input.items.length <= 100, 'Add 1–100 order items.');
  ensure(input.notes.length <= 1000 && input.customer.name.trim().length <= 150, 'Keep the name within 150 characters and notes within 1000.');
  ensure(!input.deliveryDate || /^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate) && Number.isFinite(Date.parse(input.deliveryDate)), 'Choose a valid delivery date.');
  ensure(input.items.every(item => !item.productId && ['frame', 'lens'].includes(item.kind || '')), 'Supplier requests support frames and lenses. Add inventory products when creating the bill.');
  if (input.existingCustomer) ensure(db.customers.some(row => row.id === input.customer.id), 'Select an available customer.');
  // Validate everything on a draft before touching either customers or orders.
  const trial = { ...db, customers: [...db.customers] };
  const customer = input.existingCustomer ? db.customers.find(row => row.id === input.customer.id)! : saveCustomerRecord(trial, input.customer);
  const id = current?.id || uid();
  const reference = current?.orderReference || `ORD-${dateKey(timestamp).replaceAll('-', '')}-${id.replaceAll('-', '').slice(0, 10).toUpperCase()}`;
  const order: Invoice = {
    ...(current || {}), id, number: reference, orderReference: reference, orderItemIds: input.items.filter(item => !item.parentFrameId).map(item => item.id), orderOnly: true, status: 'draft',
    customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, city: customer.city || '',
    accountCustomerId: customer.id, accountCustomerName: customer.name,
    items: structuredClone(input.items), totals: calculate(input.items), createdAt: current?.createdAt || timestamp,
    notes: input.notes.trim(), pendingPaid: 0, method: db.settings.paymentMethod, bookBy: current?.bookBy || db.settings.owner,
    ...(input.deliveryDate ? { deliveryDate: input.deliveryDate } : {}),
  };
  if (!input.deliveryDate) delete order.deliveryDate;
  validateInvoice(trial, order, false);
  if (current) revisedOrders(current, order, timestamp);
  db.customers = trial.customers;
  db.invoices = [...db.invoices.filter(row => row.id !== id), order];
  return order;
}
export function beginOrderBillingTransaction(db: Database, expected: Invoice) {
  const order = currentExpected(db, expected);
  ensure(unbilledOrder(order) && !order.orderCancelledAt, 'This order is already billed or cancelled.');
  order.orderOnly = false;
  order.deliveryDate ||= dateKey();
  return order.id;
}
export function removeOrderTransaction(db: Database, expected: Invoice, restore = false, timestamp = now()) {
  const order = currentExpected(db, expected);
  if (restore) { ensure(order.orderCancelledAt, 'This order is already active.'); delete order.orderCancelledAt; return; }
  if (unbilledOrder(order)) {
    ensure(!db.payments.some(row => row.invoiceId === order.id) && !db.movements.some(row => row.invoiceId === order.id), 'This order has financial entries. Review its bill before removing it.');
    db.invoices = db.invoices.filter(row => row.id !== order.id);
  } else {
    ensure(order.status === 'final' && !order.orderCancelledAt, 'This supplier order is unavailable.');
    order.orderCancelledAt = timestamp;
  }
}
export async function saveStandaloneOrder(input: StandaloneOrderInput, expected?: Invoice) {
  let saved!: Invoice;
  await updateDatabase(db => { saved = saveStandaloneOrderTransaction(db, input, expected); });
  return saved;
}
export async function beginOrderBilling(expected: Invoice) {
  let id = '';
  await updateDatabase(db => { id = beginOrderBillingTransaction(db, expected); });
  return id;
}
export const removeOrder = (expected: Invoice, restore = false) => updateDatabase(db => removeOrderTransaction(db, expected, restore));
