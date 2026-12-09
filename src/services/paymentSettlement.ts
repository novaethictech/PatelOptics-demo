import type { Database, Invoice, Payment, PaymentMethod } from '../types';
import { calculate, paidFor } from './calculations';
import { amendBillTransaction, paymentFingerprint } from './billAmendments';
import { withDiscountAmount, lineDiscount } from './discounts';
import { ensure, recordPaymentTransaction } from './transactions';
import { changeOrderStatusTransaction, orderStatus } from './orders';
import { now, round } from '../utils/format';
import { stableBackupJson } from './stableJson';
import { updateDatabase } from '../store';
import { billNumberKey } from './billSeries';

function paymentBillContent(invoice: Invoice) {
  const copy = structuredClone(invoice);
  delete (copy as Partial<Invoice>).number; delete copy.numberPending; delete copy.numberAliases;
  return stableBackupJson(copy);
}

/** Additional discount applies to the still-undiscounted subtotal, with existing GST rules. */
export function discountedBill(invoice: Invoice, mode: 'amount' | 'percent', value: number): Invoice {
  ensure(mode === 'amount' || mode === 'percent', 'Choose amount or percentage discount.');
  const before = calculate(invoice.items, invoice.pricing), net = round(before.subtotal - before.discount);
  ensure(Number.isFinite(value) && value >= 0 && round(value) === value && value <= (mode === 'percent' ? 100 : net), 'Enter an additional discount within the remaining subtotal, or 0–100%, with at most two decimals.');
  if (value === 0) return structuredClone(invoice);
  const extra = mode === 'percent' ? round(net * value / 100) : value;
  const result = structuredClone(invoice);
  if (result.pricing) result.pricing = { ...result.pricing, discountMode: 'amount', discountValue: round(before.discount + extra) };
  else {
    let allocated = 0, cumulative = 0;
    result.items = result.items.map((item, index) => {
      const old = lineDiscount(item); cumulative = round(cumulative + item.price * item.quantity - old);
      const target = index === result.items.length - 1 ? extra : net ? round(extra * cumulative / net) : 0;
      const next = withDiscountAmount(item, round(old + target - allocated)); allocated = target; return next;
    });
  }
  result.totals = calculate(result.items, result.pricing);
  return result;
}
export interface PaymentSettlement {
  expected: Invoice; expectedPayments: Payment[]; amount: number; method: PaymentMethod;
  discountMode: 'amount' | 'percent'; discountValue: number; reason: string; deliver: boolean; refundConfirmed: boolean;
}
export function settlePaymentTransaction(db: Database, input: PaymentSettlement, timestamp = now()) {
  const current = db.invoices.find(row => row.id === input.expected.id && row.status === 'final');
  ensure(current && (billNumberKey(current.number) === billNumberKey(input.expected.number) || input.expected.numberPending && !current.numberPending && current.numberAliases?.includes(input.expected.number)) && paymentBillContent(current) === paymentBillContent(input.expected), 'This bill changed. Close and reopen payment to review the latest total.');
  const payments = db.payments.filter(row => row.invoiceId === current.id);
  ensure(paymentFingerprint(payments) === paymentFingerprint(input.expectedPayments), 'Payments changed. Reopen payment before confirming.');
  ensure(['Cash', 'Online', 'UPI', 'Card', 'Other'].includes(input.method), 'Choose a valid payment method.');
  const revised = discountedBill(current, input.discountMode, input.discountValue), received = paidFor(db, current.id);
  const refund = Math.max(0, round(received - revised.totals.total));
  const remaining = Math.max(0, round(revised.totals.total - received));
  ensure(Number.isFinite(input.amount) && input.amount >= 0 && round(input.amount) === input.amount && input.amount <= remaining, 'Enter a received amount within the revised remaining payment.');
  ensure(input.amount > 0 || input.discountValue > 0 || input.deliver, 'Enter a payment or discount.');
  ensure(!refund || input.refundConfirmed, 'Confirm the refund before reducing the total below the amount already received.');
  ensure(!input.deliver || !current.orderCancelledAt && orderStatus(current) === 'arrived', 'Only an arrived, active order can be delivered.');
  // Validate the whole handover on a working copy, then publish all changes together.
  const draft = structuredClone(db);
  if (input.discountValue > 0) {
    revised.pendingPaid = Math.min(received, revised.totals.total); revised.method = input.method;
    amendBillTransaction(draft, revised, { expected: structuredClone(current), expectedPayments: input.expectedPayments, reason: input.reason.trim() || 'Delivery discount', paymentAdjustment: 'refund' }, timestamp);
  }
  if (input.amount > 0) recordPaymentTransaction(draft, current.id, input.amount, input.method);
  const bill = draft.invoices.find(row => row.id === current.id)!;
  bill.pendingPaid = paidFor(draft, bill.id);
  bill.paymentMode = bill.pendingPaid === 0 ? 'unpaid' : bill.pendingPaid === bill.totals.total ? 'full' : 'partial';
  if (input.deliver) changeOrderStatusTransaction(draft, bill.id, 'delivered', bill.order, bill.frameOrders);
  db.invoices = draft.invoices; db.payments = draft.payments; db.products = draft.products; db.movements = draft.movements;
}
export const settlePayment = (input: PaymentSettlement) => updateDatabase(db => settlePaymentTransaction(db, input));
