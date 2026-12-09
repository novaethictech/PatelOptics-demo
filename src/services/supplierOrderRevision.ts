import type { Invoice, LensOrder } from '../types';
import { stableBackupJson } from './stableJson';
import { supplierOrderFor, supplierOrderItems } from './orderItems';
function supplierContent(invoice: Invoice, frameId: string) {
  return stableBackupJson({ customer: invoice.customerId, items: invoice.items.filter(item => item.id === frameId || item.parentFrameId === frameId).map(item => ({ id: item.id, name: item.name, sku: item.sku, quantity: item.quantity, category: item.lensCategory, product: item.productId })) });
}
export function revisedOrders(before: Invoice, after: Invoice, timestamp: string) {
  const orders: Record<string, LensOrder> = {};
  let changed = supplierOrderItems(before).length !== supplierOrderItems(after).length;
  for (const frame of supplierOrderItems(after)) {
    const oldFrame = supplierOrderItems(before).find(item => item.id === frame.id);
    const order = oldFrame ? supplierOrderFor(before, frame.id) : undefined;
    const different = !oldFrame || supplierContent(before, frame.id) !== supplierContent(after, frame.id);
    changed ||= different;
    if (order) {
      const copy = structuredClone(order);
      if (different) { copy.status = 'pending'; copy.updatedAt = timestamp; delete copy.processingAt; delete copy.arrivedAt; delete copy.deliveredAt; }
      if (before.customerId !== after.customerId) delete copy.prescription;
      orders[frame.id] = copy;
    }
  }
  if (supplierOrderItems(after).length) after.frameOrders = orders;
  else { delete after.frameOrders; delete after.order; delete after.orderReviewRequired; }
  // The legacy shared order is no longer authoritative once frame-specific orders exist.
  if (after.frameOrders) delete after.order;
  if (changed) { after.orderChangedAt = timestamp; if (supplierOrderItems(after).length) after.orderReviewRequired = true; }
}
