import type { Database, Invoice } from '../types';
import { calculate, dueFor } from './calculations';
import { dateKey, now, round, uid } from '../utils/format';
import { discountError } from './discounts';
import { draftReference, offlineReference } from './billSeries';
import { needsDelivery } from './orderItems';
import { revisedOrders } from './supplierOrderRevision';

export function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
export const finite = (n: number) => Number.isFinite(n);
export function validateInvoice(db: Database, input: Invoice, final: boolean, editing?: Invoice) {
  ensure(editing || !db.invoices.some(i => i.id === input.id && i.status === 'final'), 'This invoice has already been finalized.');
  ensure(input.customerName.trim(), 'Please select a customer.');
  ensure(!input.accountCustomerId || db.customers.some(c => c.id === input.accountCustomerId), 'The selected account customer is unavailable.');
  ensure(input.accountName === undefined || typeof input.accountName === 'string' && input.accountName.length <= 150, 'Keep the account name within 150 characters.');
  ensure(input.noDeliveryDate === undefined || typeof input.noDeliveryDate === 'boolean', 'Choose a valid delivery date option.');
  ensure(!input.noDeliveryDate || !input.deliveryDate, 'Choose a date or No date needed.');
  if (input.pricing) {
    const p = input.pricing, subtotal = calculate(input.items, { ...p, discountValue: 0, gstEnabled: false }).subtotal;
    ensure(['percent', 'amount'].includes(p.discountMode) && finite(p.discountValue) && p.discountValue >= 0 && p.discountValue <= (p.discountMode === 'percent' ? 100 : subtotal), 'Enter a bill discount within the subtotal or 0–100%.');
    ensure(typeof p.gstEnabled === 'boolean' && finite(p.gstRate) && p.gstRate >= 0 && p.gstRate <= 100, 'GST must be between 0 and 100%.');
    if (final) {
      ensure(input.customerId && db.customers.some(c => c.id === input.customerId), 'Select a customer before creating this bill.');
      ensure(input.bookBy?.trim(), 'Book by is required.');
      if (needsDelivery(input) && !input.noDeliveryDate) ensure(input.deliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate) && Number.isFinite(Date.parse(input.deliveryDate)), 'Choose an expected delivery date.');
    }
  }
  ensure(!input.customerId || db.customers.some(c => c.id === input.customerId), 'This customer is no longer available. Select the customer again.');
  ensure(!input.prescriptionId || db.prescriptions.some(p => p.id === input.prescriptionId && p.customerId === input.customerId), 'Choose a prescription belonging to this customer.');
  if (final) ensure(input.items.length > 0, 'Add at least one product or service.');
  ensure(new Set(input.items.map(item => item.id)).size === input.items.length && input.items.every(item => item.id?.trim()), 'Each bill item needs a unique identifier.');
  const quantities = new Map<string, number>();
  input.items.forEach(item => {
    ensure(item.name.trim(), 'Each item needs a name.');
    ensure(item.notes === undefined || typeof item.notes === 'string' && item.notes.length <= 1000, 'Keep item notes within 1000 characters.');
    ensure(finite(item.quantity) && Number.isInteger(item.quantity) && item.quantity > 0, 'Quantity must be a positive whole number.');
    ensure(finite(item.price) && item.price >= 0 && item.price <= 1e8, 'Enter a valid unit price.');
    ensure(finite(item.cost) && item.cost >= 0, 'Item cost is invalid.');
    const invalidDiscount = discountError(item);
    ensure(!invalidDiscount, invalidDiscount || 'Enter a valid discount.');
    ensure(finite(item.taxRate) && item.taxRate >= 0 && item.taxRate <= 100, 'Tax must be between 0 and 100%.');
    ensure(!item.kind || ['frame', 'lens', 'item', 'service'].includes(item.kind), 'Choose a valid item type.');
    ensure(!item.parentFrameId || item.kind === 'lens', 'Only a lens can be linked to a frame.');
    if (item.productId) quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    ensure(!item.parentFrameId || input.items.some(frame => frame.id === item.parentFrameId && frame.kind === 'frame'), 'A lens must belong to an existing frame.');
  });
  if (final) quantities.forEach((quantity, id) => {
    const oldQuantity = editing?.items.filter(item => item.productId === id).reduce((sum, item) => sum + item.quantity, 0) || 0;
    const product = db.products.find(p => p.id === id && (!p.archived || quantity <= oldQuantity));
    ensure(product, 'A product is unavailable or archived. Remove it and select another product.');
    ensure(product.stock + oldQuantity >= quantity, `${product.name} only has ${product.stock + oldQuantity} units available for this bill.`);
  });
  const totals = calculate(input.items, input.pricing);
  ensure(finite(totals.total) && totals.total <= 1e10, 'Invoice total exceeds the supported limit.');
  ensure(finite(input.pendingPaid) && input.pendingPaid >= 0 && input.pendingPaid <= totals.total, 'Amount paid must be between ₹0 and the invoice total.');
}
// Pure transaction, shared by the local service and critical workflow tests.
export function finalizeTransaction(db: Database, input: Invoice, timestamp = now()) {
  validateInvoice(db, input, true);
  const reserved = db.invoices.find(i => i.id === input.id && i.status === 'draft');
  ensure(!reserved?.orderOnly && !reserved?.orderCancelledAt, 'Open this active supplier order and choose Create bill first.');
  const legacyNumber = reserved && /^\d{8,}$/.test(reserved.number) ? reserved.number : undefined;
  const number = legacyNumber || offlineReference(input.id, dateKey(timestamp).slice(0, 4));
  ensure(!db.invoices.some(i => i.id !== input.id && i.number === number), 'This bill number is already in use.');
  const items = input.items.map(item => ({ ...item, cost: item.productId ? db.products.find(p => p.id === item.productId)!.cost : item.cost }));
  const invoice: Invoice = { ...structuredClone(input), items, totals: calculate(items, input.pricing), number, numberAliases: [], revisions: [], editVersion: 0, numberPending: !legacyNumber, status: 'final', finalizedAt: timestamp, shop: { ...db.settings } };
  delete invoice.orderOnly;
  if (reserved?.orderReference) {
    invoice.orderReference = reserved.orderReference;
    invoice.orderItemIds = reserved.orderItemIds;
    revisedOrders(reserved, invoice, timestamp);
  }
  db.invoices = [...db.invoices.filter(i => i.id !== invoice.id), invoice];
  invoice.items.forEach(item => {
    if (!item.productId) return;
    const product = db.products.find(p => p.id === item.productId)!;
    product.stock -= item.quantity;
    db.movements.push({ id: uid(), productId: product.id, type: 'Sale', quantity: -item.quantity, balance: product.stock, date: timestamp, note: number, invoiceId: invoice.id });
  });
  if (invoice.pendingPaid > 0) db.payments.push({ id: uid(), invoiceId: invoice.id, amount: round(invoice.pendingPaid), method: invoice.method, date: timestamp });
  return invoice;
}
export function saveDraftTransaction(db: Database, input: Invoice) {
  validateInvoice(db, input, false);
  const existing = db.invoices.find(i => i.id === input.id);
  ensure(!existing?.orderOnly && !existing?.orderCancelledAt, 'Open this active supplier order and choose Create bill first.');
  const number = existing?.number || draftReference(input.id);
  const draft = { ...structuredClone(input), status: 'draft' as const, totals: calculate(input.items, input.pricing), number };
  if (existing?.orderReference) { draft.orderReference = existing.orderReference; draft.orderItemIds = existing.orderItemIds; revisedOrders(existing, draft, now()); }
  db.invoices = [...db.invoices.filter(i => i.id !== input.id), draft];
}
export function recordPaymentTransaction(db: Database, invoiceId: string, amount: number, method: Invoice['method']) {
  const invoice = db.invoices.find(i => i.id === invoiceId && i.status === 'final');
  ensure(invoice, 'Invoice not found.');
  ensure(finite(amount) && amount > 0 && round(amount) === amount && amount <= dueFor(db, invoice), 'Enter a payment up to the remaining balance, with at most two decimal places.');
  db.payments.push({ id: uid(), invoiceId, amount, method, date: now() });
}
