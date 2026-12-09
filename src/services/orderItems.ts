import type { BillItem, Invoice } from '../types';

const inventoryFrame = (item: BillItem) => !!item.productId && (item.kind === 'frame' || !item.kind);

/** A counter sale needs collection only when a lens has to be made. */
export const needsDelivery = (invoice: Pick<Invoice, 'items'>) => invoice.items.some(item => item.kind === 'lens');

/** Keep frames with their lenses; a frame sold on its own is a counter sale. */
export function supplierOrderItems(invoice: Pick<Invoice, 'items' | 'orderReference' | 'orderItemIds'>) {
  const explicit = new Set(invoice.orderItemIds || (invoice.orderReference ? invoice.items.filter(item => !item.parentFrameId).map(item => item.id) : []));
  const frames = new Set(invoice.items.filter(item => item.kind === 'frame' && explicit.has(item.id) || inventoryFrame(item) && invoice.items.some(lens => lens.kind === 'lens' && lens.parentFrameId === item.id)).map(item => item.id));
  return invoice.items.filter(item => frames.has(item.id) || item.kind === 'lens' && !frames.has(item.parentFrameId || ''));
}

export function supplierOrdersUrl({ billId, customerId }: { billId?: string; customerId?: string } = {}) {
  const query = new URLSearchParams();
  if (billId) query.set('bill', billId);
  if (customerId) query.set('customer', customerId);
  const suffix = query.toString();
  return `/customers/orders${suffix ? `?${suffix}` : ''}`;
}

/** Older backups may retain a saved order against an unlisted frame. Keep that data valid. */
export const validOrderAnchor = (item: BillItem) => item.kind === 'frame' || item.kind === 'lens' || !item.kind && !!item.productId;

export function supplierOrderFor(invoice: Invoice, id: string) {
  if (!invoice.frameOrders) return invoice.order;
  const item = invoice.items.find(row => row.id === id);
  return invoice.frameOrders[id] || (item?.kind === 'lens' && item.parentFrameId ? invoice.frameOrders[item.parentFrameId] : undefined);
}
