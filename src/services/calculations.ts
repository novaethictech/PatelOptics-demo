import type { BillItem, BillPricing, Database, DateRange, Invoice, Payment } from '../types';
import { inRange, round } from '../utils/format';
import { lineDiscount } from './discounts';

export function calculate(items: BillItem[], pricing?: BillPricing) {
  let subtotal = 0, discount = 0, tax = 0, cost = 0;
  for (const item of items) {
    const base = round(item.quantity * item.price);
    const off = pricing ? 0 : lineDiscount(item);
    subtotal += base; discount += off;
    tax += pricing ? 0 : round((base - off) * item.taxRate / 100);
    cost += round(item.quantity * item.cost);
  }
  subtotal = round(subtotal);
  if (pricing) {
    discount = round(pricing.discountMode === 'percent' ? subtotal * pricing.discountValue / 100 : pricing.discountValue);
    tax = pricing.gstEnabled ? round((subtotal - discount) * pricing.gstRate / 100) : 0;
  }
  return { subtotal, discount: round(discount), tax: round(tax), total: round(subtotal - discount + tax), cost: round(cost) };
}
export function invoiceLineTotals(invoice: Invoice) {
  if (!invoice.pricing) return invoice.items.map(item => calculate([item]).total);
  const total = calculate(invoice.items, invoice.pricing), bases = invoice.items.map(item => round(item.quantity * item.price));
  let allocated = 0, cumulativeBase = 0;
  return bases.map((base, index) => {
    cumulativeBase = round(cumulativeBase + base);
    const cumulativeTotal = index === bases.length - 1 ? total.total : total.subtotal ? round(total.total * cumulativeBase / total.subtotal) : 0;
    const value = round(cumulativeTotal - allocated);
    allocated = cumulativeTotal; return value;
  });
}
export const paymentValue = (payment: Payment) => payment.voidedAt ? 0 : payment.kind === 'refund' ? -payment.amount : payment.amount;
export const paidFor = (db: Database, id: string) => round(db.payments.filter(p => p.invoiceId === id).reduce((sum, p) => sum + paymentValue(p), 0));
export const dueFor = (db: Database, invoice: Invoice) => invoice.status === 'draft' ? 0 : round(invoice.totals.total - paidFor(db, invoice.id));
export const paymentStatus = (db: Database, invoice: Invoice) => invoice.status === 'draft' ? 'Draft' : dueFor(db, invoice) <= 0 ? 'Paid' : paidFor(db, invoice.id) > 0 ? 'Partial' : 'Unpaid';
export function report(db: Database, range: DateRange) {
  const invoices = db.invoices.filter(x => x.status === 'final' && inRange(x.finalizedAt || x.createdAt, range));
  const payments = db.payments.filter(x => !x.voidedAt && inRange(x.date, range));
  const expenses = db.expenses.filter(x => inRange(x.date, range));
  const sales = round(invoices.reduce((s, x) => s + x.totals.total, 0));
  const tax = round(invoices.reduce((s, x) => s + x.totals.tax, 0));
  const cost = round(invoices.reduce((s, x) => s + x.totals.cost, 0));
  const spent = round(expenses.reduce((s, x) => s + x.amount, 0));
  const received = round(payments.reduce((s, x) => s + paymentValue(x), 0));
  // Receipt-date filters do not change a bill's current balance. Index the full
  // ledger once instead of scanning it again for every selected invoice.
  const paid = new Map<string, number>();
  for (const payment of db.payments) paid.set(payment.invoiceId, (paid.get(payment.invoiceId) || 0) + paymentValue(payment));
  const remainingPayment = round(invoices.reduce((sum, invoice) => sum + round(invoice.totals.total - round(paid.get(invoice.id) || 0)), 0));
  const products = new Map<string, { name: string; quantity: number; sales: number }>();
  invoices.forEach(inv => { const lines = invoiceLineTotals(inv); inv.items.forEach((item, index) => {
    const key = item.productId || item.name;
    const entry = products.get(key) || { name: item.name, quantity: 0, sales: 0 };
    entry.quantity += item.quantity;
    entry.sales = round(entry.sales + lines[index]);
    products.set(key, entry);
  }); });
  return { invoices, payments, expenses, sales, tax, cost, spent, received, remainingPayment, profit: round(sales - tax - cost - spent), products: [...products.values()].sort((a, b) => b.sales - a.sales) };
}
