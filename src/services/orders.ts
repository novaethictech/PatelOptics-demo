import { dueFor } from './calculations';
import { money } from '../utils/format';
import type { Database, Invoice, LensOrder, OrderEyeDetails, OrderStatus, ShopSettings } from '../types';
import { updateDatabase } from '../store';
import { now } from '../utils/format';
import { ensure } from './transactions';
import { stableBackupJson } from './stableJson';
import { messageTemplateFields } from './messageTemplates';
import { supplierOrderFor, supplierOrderItems } from './orderItems';

export const orderStatuses: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' }, { value: 'process', label: 'Process' },
  { value: 'arrived', label: 'Arrived' }, { value: 'delivered', label: 'Delivered' },
];
export const orderEyeFields: { key: keyof OrderEyeDetails; label: string }[] = [
  { key: 'productType', label: 'Product type' }, { key: 'size', label: 'Size' }, { key: 'index', label: 'Index' },
  { key: 'supplier', label: 'Supplier' }, { key: 'fitterName', label: 'Fitter name' },
];
export const emptyOrderEye = (): OrderEyeDetails => ({ productType: '', size: '', index: '', supplier: '', fitterName: '' });
export const sampleOpeningHours = 'Monday–Saturday, 9:30 AM–8:00 PM';
export const openingHours = (settings: ShopSettings) => settings.orderOpeningHours === undefined || settings.orderOpeningHours === 'Monday–Saturday, 10:00 AM–8:00 PM' ? sampleOpeningHours : settings.orderOpeningHours;
const legacyArrivedTemplate = 'Hello {{customer}},\n\nYour order (Bill {{bill}}) is ready for collection at {{shop}}.\nPlease visit us during shop opening hours.\nOpening hours: {{hours}}\n{{address}}\n\nWe look forward to seeing you!';
const legacyDeliveredTemplate = 'Hello {{customer}},\n\nThank you for shopping with {{shop}}! We hope you love your new eyewear.\nBill: {{bill}}\n\nWe would appreciate your review and feedback.\n{{review_link}}\n\nThank you for your support!';
export const arrivedTemplate = `Hello {{customer}},

Your sample order {{bill}} is ready for collection at {{shop}}.
{{address}}
Opening hours: {{hours}}
Remaining sample balance: {{remaining}}

Portfolio demo - fictional order.`;
export const deliveredTemplate = `Thank you for visiting {{shop}}, {{customer}}!
Sample order {{bill}} is marked delivered.
Portfolio demo - fictional order.`;
export function effectiveOrderTemplate(settings: ShopSettings, delivered: boolean) {
 const saved = delivered ? settings.orderDeliveredTemplate : settings.orderArrivedTemplate;
 return !saved || saved === (delivered ? legacyDeliveredTemplate : legacyArrivedTemplate) ? delivered ? deliveredTemplate : arrivedTemplate : saved;
}
export const orderTemplateFields = ['customer', 'bill', 'shop', 'hours', 'address', 'review_link', 'remaining'] as const;
export function orderMessage(invoice: Invoice, settings: ShopSettings, db?: Database) {
  const template = effectiveOrderTemplate(settings, orderStatus(invoice) === 'delivered');
  const values: Record<typeof orderTemplateFields[number], string> = { customer: invoice.customerName, bill: invoice.number, shop: settings.name, hours: openingHours(settings), remaining: db ? money(dueFor(db, invoice)) : money(Math.max(0, invoice.totals.total - invoice.pendingPaid)), address: settings.address, review_link: settings.orderReviewUrl || 'You can share your feedback with us on WhatsApp.' };
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (token, key: string) => values[key as keyof typeof values] ?? token);
}
export const frameOrder = supplierOrderFor;
export const orderStatus = (invoice: Invoice): OrderStatus => {
  if (invoice.orderReviewRequired) return 'pending';
  if (!invoice.frameOrders) return invoice.order?.status || 'pending';
  const statuses = supplierOrderItems(invoice).map(item => frameOrder(invoice, item.id)?.status || 'pending');
  return orderStatuses.find(row => statuses.includes(row.value))?.value || 'pending';
};
export const sameOrder = (a?: LensOrder, b?: LensOrder) => stableBackupJson(a ?? null) === stableBackupJson(b ?? null);
export function completeOrder(order: Pick<LensOrder, 'brandType' | 'frameType' | 'orderBy' | 'left' | 'right'>) {
  return orderEyeFields.flatMap(({ key }) => [order.left[key], order.right[key]]).every(value => typeof value === 'string');
}
export function sortedOrders(invoices: Invoice[], includeCancelled = false) {
  const priority: Record<OrderStatus, number> = { pending: 0, process: 1, arrived: 2, delivered: 3 };
  return invoices.filter(invoice => (includeCancelled || !invoice.orderCancelledAt) && (invoice.status === 'final' || invoice.orderReference) && supplierOrderItems(invoice).length > 0).sort((a, b) => priority[orderStatus(a)] - priority[orderStatus(b)] || (b.finalizedAt || b.createdAt).localeCompare(a.finalizedAt || a.createdAt));
}
function currentOrder(db: Database, id: string, expected?: LensOrder, frameId?: string, expectedFrames?: Invoice['frameOrders']) {
  const invoice = db.invoices.find(row => row.id === id && (row.status === 'final' || row.orderReference));
  ensure(invoice, 'The bill is unavailable. Refresh the order list.');
  ensure(!invoice.orderCancelledAt, 'This supplier order is cancelled. Restore it before changing its details.');
  ensure(supplierOrderItems(invoice).length, 'This bill has no supplier items. Unlisted frames and services stay in billing.');
  ensure(sameOrder(frameId ? frameOrder(invoice, frameId) : invoice.order, expected) && (frameId || stableBackupJson(invoice.frameOrders ?? null) === stableBackupJson(expectedFrames ?? null)), 'This order changed on another device. Close and reopen its details before saving.');
  return invoice;
}
function timestampOrder(order: LensOrder, status: OrderStatus, time = now()): LensOrder {
  return { ...order, status, updatedAt: time,
    ...(status !== 'pending' && !order.processingAt ? { processingAt: time } : {}),
    ...(status === 'arrived' && !order.arrivedAt ? { arrivedAt: time } : {}),
    ...(status === 'delivered' && !order.deliveredAt ? { deliveredAt: time } : {}),
  };
}
export function saveLensOrder(invoiceId: string, value: LensOrder, expected?: LensOrder, frameId?: string) {
  return updateDatabase(db => {
    const invoice = currentOrder(db, invoiceId, expected, frameId);
    ensure(!frameId || supplierOrderItems(invoice).some(item => item.id === frameId), 'This supplier item was removed from the bill. Reopen the order.');
    const cleanEye = (eye: OrderEyeDetails): OrderEyeDetails => Object.fromEntries(orderEyeFields.map(({ key }) => [key, eye[key].trim()])) as unknown as OrderEyeDetails;
    const clean: LensOrder = { ...structuredClone(value), brandType: value.brandType.trim(), frameType: value.frameType.trim(), orderBy: value.orderBy.trim(), left: cleanEye(value.left), right: cleanEye(value.right) };
    ensure(completeOrder(clean), 'Order details must be text. Blank fields are allowed.');
    ensure([clean.brandType, clean.frameType, clean.orderBy, ...Object.values(clean.left), ...Object.values(clean.right)].every(text => text.length <= 150), 'Keep each order field within 150 characters.');
    ensure(orderStatuses.some(row => row.value === clean.status), 'Choose a valid order status.');
    ensure(!clean.prescription || clean.prescription.customerId === invoice.customerId, 'Choose a prescription belonging to this customer.');
    const status = frameId ? frameOrder(invoice, frameId)?.status : invoice.order?.status;
    const next = timestampOrder(clean, status === 'arrived' || status === 'delivered' ? status : 'process');
    if (frameId) {
      const inherited = Object.fromEntries(supplierOrderItems(invoice).flatMap(item => { const order = frameOrder(invoice, item.id); return order ? [[item.id, structuredClone(order)]] : []; }));
      invoice.frameOrders = { ...inherited, [frameId]: next };
    } else invoice.order = next;
    if (invoice.frameOrders ? supplierOrderItems(invoice).every(item => { const entry = frameOrder(invoice, item.id); return entry && entry.status !== 'pending' && completeOrder(entry); }) : invoice.order?.status !== 'pending') delete invoice.orderReviewRequired;
  });
}
export function changeOrderStatusTransaction(db: Database, invoiceId: string, status: 'arrived' | 'delivered', expected?: LensOrder, expectedFrames?: Invoice['frameOrders']) {
    const invoice = currentOrder(db, invoiceId, expected, undefined, expectedFrames);
    if (invoice.frameOrders) {
      const prior = status === 'arrived' ? 'process' : 'arrived';
      ensure(orderStatus(invoice) === prior, 'Complete the previous order phase first.');
      const orders = supplierOrderItems(invoice).map(item => frameOrder(invoice, item.id));
      ensure(orders.every(order => order && completeOrder(order)), 'Complete each supplier item’s order details first.');
      for (const order of orders) if (order?.status === prior) Object.assign(order, timestampOrder(order, status));
      return;
    }
    ensure(invoice.order && completeOrder(invoice.order), 'Complete the order details before changing its status.');
    ensure(status === 'arrived' ? invoice.order.status === 'process' : invoice.order.status === 'arrived', status === 'arrived' ? 'Only an order in Process can be marked Arrived.' : 'Mark the order Arrived before handing it to the customer.');
    invoice.order = timestampOrder(invoice.order, status);
}
export function changeOrderStatus(invoiceId: string, status: 'arrived' | 'delivered', expected?: LensOrder, expectedFrames?: Invoice['frameOrders']) {
  return updateDatabase(db => changeOrderStatusTransaction(db, invoiceId, status, expected, expectedFrames));
}
/** Corrections only move one step back, preserving details and clearing superseded milestones. */
export function revertOrderStatus(invoiceId: string, expected?: LensOrder, expectedFrames?: Invoice['frameOrders']) {
  return updateDatabase(db => {
    const invoice = currentOrder(db, invoiceId, expected, undefined, expectedFrames);
    if (invoice.frameOrders) {
      const phase = orderStatus(invoice), previous = orderStatuses[orderStatuses.findIndex(row => row.value === phase) - 1]?.value;
      ensure(previous, 'This order is already Pending.');
      for (const item of supplierOrderItems(invoice)) { const order = frameOrder(invoice, item.id); if (order?.status === phase) { order.status = previous; order.updatedAt = now(); delete order.deliveredAt; if (previous === 'pending' || previous === 'process') delete order.arrivedAt; if (previous === 'pending') delete order.processingAt; } }
      return;
    }
    ensure(invoice.order, 'There is no saved order status to correct.');
    const previous: Partial<Record<OrderStatus, OrderStatus>> = { delivered: 'arrived', arrived: 'process', process: 'pending' };
    const status = previous[invoice.order.status];
    ensure(status, 'This order is already Pending.');
    invoice.order = { ...invoice.order, status, updatedAt: now() };
    delete invoice.order.deliveredAt;
    if (status === 'pending' || status === 'process') delete invoice.order.arrivedAt;
    if (status === 'pending') delete invoice.order.processingAt;
  });
}
export type OrderMessageSettings = Pick<ShopSettings, 'orderOpeningHours' | 'orderReviewUrl' | 'orderArrivedTemplate' | 'orderDeliveredTemplate' | 'billMessageTemplate' | 'paymentReminderTemplate'>;
export function saveOrderMessageSettings(values: OrderMessageSettings, original: OrderMessageSettings) {
  return updateDatabase(db => {
    const keys = ['orderOpeningHours', 'orderReviewUrl', 'orderArrivedTemplate', 'orderDeliveredTemplate', 'billMessageTemplate', 'paymentReminderTemplate'] as const;
    ensure(keys.every(key => db.settings[key] === original[key]), 'Message settings changed on another device. Reopen this form to load them.');
    const hours = values.orderOpeningHours?.trim() || '', url = values.orderReviewUrl?.trim() || '';
    ensure(hours.length <= 200, 'Opening hours must be within 200 characters.');
    if (url) { let valid = false; try { const parsed = new URL(url); valid = parsed.protocol === 'https:' && !!parsed.hostname; } catch { /* Show the field-specific error below. */ } ensure(valid, 'Use a full HTTPS review link.'); }
    ensure(url.length <= 2000, 'The review link is too long.');
    for (const key of ['orderArrivedTemplate', 'orderDeliveredTemplate', 'billMessageTemplate', 'paymentReminderTemplate'] as const) {
      if (values[key] === undefined) continue;
      const template = values[key]?.trim() || '';
      ensure(template.length > 0 && template.length <= 4000, 'Each message template needs 1–4000 characters.');
      const allowed = key === 'orderArrivedTemplate' || key === 'orderDeliveredTemplate' ? orderTemplateFields : key === 'paymentReminderTemplate' ? ['customer', 'shop', 'address', 'bill', 'remaining', 'bill_details'] : messageTemplateFields.filter(field => !['bill_details', 'hours', 'review_link'].includes(field));
      ensure([...template.matchAll(/\{\{([^{}]+)\}\}/g)].every(match => (allowed as readonly string[]).includes(match[1].trim())), 'Use only the template fields listed below the message.');
      db.settings[key] = template;
    }
    db.settings.orderOpeningHours = hours; db.settings.orderReviewUrl = url;
  });
}
