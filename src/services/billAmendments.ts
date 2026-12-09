import type { Database, Invoice, Payment, PaymentMethod } from '../types';
import { calculate, paidFor } from './calculations';
import { ensure, validateInvoice } from './transactions';
import { now, round, uid } from '../utils/format';
import { stableBackupJson } from './stableJson';
import { billNumberKey, validateManualBillNumber } from './billSeries';
import { revisedOrders } from './supplierOrderRevision';

export const paymentFingerprint = (payments: Payment[]) => stableBackupJson([...payments].sort((a, b) => a.id.localeCompare(b.id)));
function content(invoice: Invoice) { const copy = structuredClone(invoice); delete copy.numberPending; delete copy.numberAliases; delete (copy as Partial<Invoice>).number; return stableBackupJson(copy); }
export function billSnapshot(invoice: Invoice) { const copy = structuredClone(invoice); delete copy.revisions; delete copy.shop; return copy; }
function quantities(invoice: Invoice) {
  const map = new Map<string, number>();
  invoice.items.forEach(item => { if (item.productId) map.set(item.productId, (map.get(item.productId) || 0) + item.quantity); });
  return map;
}
export const billFrames = (invoice: Invoice) => invoice.items.filter(item => item.kind === 'frame' || !item.kind && !!item.productId);
export interface AmendmentOptions { reason: string; expected: Invoice; expectedPayments: Payment[]; paymentAdjustment: 'correction' | 'refund' }
export function amendBillTransaction(db: Database, input: Invoice, options: AmendmentOptions, timestamp = now()) {
  const current = db.invoices.find(bill => bill.id === input.id && bill.status === 'final');
  ensure(current, 'This completed bill is unavailable.');
  ensure((billNumberKey(current.number) === billNumberKey(options.expected.number) || options.expected.numberPending && !current.numberPending && current.numberAliases?.includes(options.expected.number)) && content(current) === content(options.expected), 'This bill changed on another device. Reopen it before saving your edits.');
  const payments = db.payments.filter(payment => payment.invoiceId === current.id);
  ensure(paymentFingerprint(payments) === paymentFingerprint(options.expectedPayments), 'Payments changed while you were editing. Reopen the bill to load the latest received amount.');
  const reason = options.reason.trim();
  ensure(reason.length >= 3 && reason.length <= 500, 'Enter a change reason of 3–500 characters.');
  validateInvoice(db, input, true, current);
  ensure(!input.finalizedAt || Number.isFinite(Date.parse(input.finalizedAt)) && Date.parse(input.finalizedAt) <= Date.now() + 60_000, 'Choose a valid bill date and time, no later than now.');
  const number = input.number === options.expected.number ? current.number : input.number.trim().toUpperCase();
  if (number !== current.number) validateManualBillNumber(db, current, number);
  const next: Invoice = { ...structuredClone(input), number, status: 'final', numberPending: number === current.number && !!current.numberPending, createdAt: current.createdAt, finalizedAt: input.finalizedAt || current.finalizedAt, shop: structuredClone(current.shop || db.settings), editVersion: (current.editVersion || 0) + 1 };
  next.items = next.items.map(item => {
    const old = current.items.find(row => row.id === item.id && row.productId === item.productId);
    return { ...item, cost: old?.cost ?? (item.productId ? db.products.find(product => product.id === item.productId)!.cost : item.cost) };
  });
  next.totals = calculate(next.items, next.pricing);
  const received = round(input.pendingPaid), oldReceived = paidFor(db, current.id);
  ensure(received >= 0 && received <= next.totals.total, 'Received amount must be between zero and the revised bill total. Correct the entry or record a refund before reducing the bill below its received amount.');
  next.paymentMode = received === 0 ? 'unpaid' : received === next.totals.total ? 'full' : 'partial';
  next.numberAliases = [...new Set([...(current.numberAliases || []), ...(number !== current.number ? [current.number] : [])])];
  revisedOrders(current, next, timestamp);
  next.revisions = [...(current.revisions || []), { id: uid(), at: timestamp, reason, by: db.settings.owner, previous: { ...billSnapshot(current), pendingPaid: oldReceived } }].slice(-20);
  while (next.revisions.length > 1 && new TextEncoder().encode(stableBackupJson(next.revisions)).length > 350_000) next.revisions.shift();
  ensure(new TextEncoder().encode(stableBackupJson(next)).length < 800_000, 'This bill is too large to sync safely. Split large orders into separate bills.');
  const before = quantities(current), after = quantities(next);
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const delta = (before.get(id) || 0) - (after.get(id) || 0);
    if (!delta) continue;
    const product = db.products.find(row => row.id === id);
    ensure(product && product.stock + delta >= 0, 'A changed frame has insufficient stock or is unavailable.');
  }
  // All checks precede mutations; the caller persists this entire operation atomically.
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const delta = (before.get(id) || 0) - (after.get(id) || 0);
    if (!delta) continue;
    const product = db.products.find(row => row.id === id)!;
    product.stock += delta;
    db.movements.push({ id: uid(), productId: id, type: 'Adjustment', quantity: delta, balance: product.stock, date: timestamp, invoiceId: current.id, note: `${number} · Bill edit: ${reason}` });
  }
  if (received > oldReceived) db.payments.push({ id: uid(), invoiceId: current.id, amount: round(received - oldReceived), method: input.method, date: timestamp });
  if (received < oldReceived) {
    if (options.paymentAdjustment === 'refund') db.payments.push({ id: uid(), invoiceId: current.id, amount: round(oldReceived - received), method: input.method, date: timestamp, kind: 'refund', voidReason: reason });
    else {
      payments.filter(payment => !payment.voidedAt).forEach(payment => { payment.voidedAt = timestamp; payment.voidReason = reason; });
      if (received > 0) db.payments.push({ id: uid(), invoiceId: current.id, amount: received, method: input.method, date: timestamp });
    }
  }
  db.invoices[db.invoices.indexOf(current)] = next;
  return next;
}

export function correctPaymentTransaction(db: Database, expected: Payment, amount: number, method: PaymentMethod, reason: string, timestamp = now()) {
  const payment = db.payments.find(row => row.id === expected.id);
  ensure(payment && !payment.voidedAt && stableBackupJson(payment) === stableBackupJson(expected), 'This payment changed. Reopen the correction form.');
  const invoice = db.invoices.find(row => row.id === payment.invoiceId && row.status === 'final');
  ensure(invoice, 'The bill is unavailable.');
  ensure(Number.isFinite(amount) && amount >= 0 && round(amount) === amount, 'Enter a valid amount, or zero to cancel the mistaken entry.');
  ensure(reason.trim().length >= 3 && reason.trim().length <= 500, 'Enter a correction reason of 3–500 characters.');
  const sign = payment.kind === 'refund' ? -1 : 1, net = round(paidFor(db, invoice.id) + sign * (amount - payment.amount));
  ensure(net >= 0 && net <= invoice.totals.total, 'This correction would make received payment negative or exceed the bill total.');
  payment.voidedAt = timestamp; payment.voidReason = reason.trim();
  if (amount > 0) db.payments.push({ id: uid(), invoiceId: invoice.id, amount, method, date: timestamp, ...(payment.kind ? { kind: payment.kind } : {}), replacesId: payment.id });
  invoice.pendingPaid = net; invoice.paymentMode = net === 0 ? 'unpaid' : net === invoice.totals.total ? 'full' : 'partial';
}
