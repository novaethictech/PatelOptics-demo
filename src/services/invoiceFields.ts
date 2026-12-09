import type { Database, Invoice } from '../types';
import { calculate } from './calculations';
import { discountError } from './discounts';

export function invoiceFieldErrors(db: Database, invoice: Invoice, final: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const item of invoice.items) {
    const key = (field: string) => `bill-${item.id}-${field}`;
    const label = item.name || 'This item';
    const stock = item.productId ? db.products.find(p => p.id === item.productId && !p.archived)?.stock : undefined;
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || (final && item.productId && (stock === undefined || item.quantity > stock))) errors[key('quantity')] = `${label}: enter a positive whole quantity${stock !== undefined ? ` up to ${stock} available units` : ''}.`;
    if (!Number.isFinite(item.price) || item.price < 0 || item.price > 1e8) errors[key('price')] = `${label}: unit price must be between ₹0 and ₹100,000,000.`;
    const invalidDiscount = discountError(item);
    if (invalidDiscount) errors[key(item.discountType === 'amount' ? 'discountAmount' : 'discount')] = `${label}: ${invalidDiscount}`;
    if (!Number.isFinite(item.taxRate) || item.taxRate < 0 || item.taxRate > 100) errors[key('taxRate')] = `${label}: tax must be between 0 and 100%.`;
  }
  const total = calculate(invoice.items, invoice.pricing).total;
  if (!Number.isFinite(invoice.pendingPaid) || invoice.pendingPaid < 0 || invoice.pendingPaid > total) errors['bill-paid'] = 'Amount received must be between zero and the bill total.';
  return errors;
}
