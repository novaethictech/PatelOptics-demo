import type { BillItem } from '../types';
import { money, round } from '../utils/format';

export function lineBase(item: Pick<BillItem, 'quantity' | 'price'>) { return round(item.quantity * item.price); }
/** Fixed discounts apply once to the entire line, before tax. Missing type means legacy percent. */
export function lineDiscount(item: BillItem) {
  const base = lineBase(item);
  return round(base * item.discount / 100);
}
export function discountError(item: BillItem): string | undefined {
  if (item.discountType !== undefined && item.discountType !== 'percent' && item.discountType !== 'amount') return 'Choose percentage or fixed amount for the discount.';
  if (!Number.isFinite(item.discount) || item.discount < 0) return 'Discount must be zero or a positive number.';
  if (item.discountType === 'amount') {
    const amount = item.discountAmount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return 'Enter a valid fixed discount amount.';
    if (round(amount) !== amount) return 'Enter a discount amount with at most two decimal places.';
    if (amount > lineBase(item)) return 'Discount amount cannot exceed the line subtotal.';
    if (lineDiscount(item) !== amount) return 'Discount amount does not match its percentage equivalent.';
  } else if (item.discount > 100) return 'Discount must be between 0 and 100%.';
}
export function discountLabel(item: BillItem) { const value = normalizeDiscount(item); return value.discountType === 'amount' ? `${money(value.discountAmount || 0)} per line` : `${value.discount}%`; }

/** Keep the percentage canonical so existing readers calculate the same saved amounts. */
export function withDiscountAmount(item: BillItem, amount: number): BillItem {
  const base = lineBase(item);
  return { ...item, discountType: 'amount', discountAmount: amount, discount: base > 0 ? amount / base * 100 : 0 };
}
export function normalizeDiscount(item: BillItem): BillItem {
  // An older client may edit a percentage while retaining unfamiliar metadata.
  return item.discountType === 'amount' && lineDiscount(item) !== item.discountAmount ? { ...item, discountType: 'percent', discountAmount: 0 } : item;
}
