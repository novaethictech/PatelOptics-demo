import { workspaceTheme } from '../data/themes';
import type { Customer, Expense, Invoice, Prescription, Product, ShopSettings } from '../types';
import { updateDatabase } from '../store';
import { dateKey, now, round, uid } from '../utils/format';
import { ensure, finite, finalizeTransaction, saveDraftTransaction, recordPaymentTransaction } from './transactions';
import { saveCustomerRecord } from './customerRecords';
import { createBillingSession, type BookingDetails } from './billingSession';

import { mergeSettings } from './settingsMerge';
import { saveProductRecord, type ProductSaveOptions } from './productRecords';
import { configureProductSeries } from './productSeries';
import { amendBillTransaction, correctPaymentTransaction, type AmendmentOptions } from './billAmendments';
import { configureBillSeries } from './billSeries';
import type { Payment, PaymentMethod } from '../types';

export function saveDraft(input: Invoice) { return updateDatabase(db => saveDraftTransaction(db, input)); }
export function finalizeBill(input: Invoice) { return updateDatabase(db => { finalizeTransaction(db, input); }); }
export function amendBill(input: Invoice, options: AmendmentOptions) { return updateDatabase(db => { amendBillTransaction(db, input, options); }); }
export function correctPayment(expected: Payment, amount: number, method: PaymentMethod, reason: string) { return updateDatabase(db => correctPaymentTransaction(db, expected, amount, method, reason)); }
export function saveBillSeries(prefix: string, next: number, expected: ShopSettings['billSeries'], expectedReserved: ShopSettings['invoiceSequences'], digits = 4) {
  return updateDatabase(db => {
    ensure(JSON.stringify(db.settings.billSeries) === JSON.stringify(expected) && JSON.stringify(db.settings.invoiceSequences) === JSON.stringify(expectedReserved), 'Bill numbering changed. Reopen this form to load the latest sequence.');
    configureBillSeries(db, prefix, next, undefined, digits);
  });
}
export function recordPayment(invoiceId: string, amount: number, method: Invoice['method']) {
  return updateDatabase(db => recordPaymentTransaction(db, invoiceId, amount, method));
}
export function saveProduct(product: Product, options?: ProductSaveOptions) {
  return updateDatabase(db => { saveProductRecord(db, product, options); });
}
export function saveProductSeries(prefix: string, next: number, digits: number, expected: ShopSettings['skuSeries']) {
  return updateDatabase(db => configureProductSeries(db, prefix, next, digits, expected));
}
export function adjustStock(productId: string, quantity: number, type: 'Restock' | 'Adjustment', note: string) {
  return updateDatabase(db => {
    const product = db.products.find(p => p.id === productId);
    ensure(product && !product.archived, 'Product is unavailable.');
    ensure(Number.isInteger(quantity) && quantity !== 0 && (type !== 'Restock' || quantity > 0), 'Enter a valid whole-unit adjustment. Restock quantities must be positive.');
    ensure(product.stock + quantity >= 0 && product.stock + quantity <= 1e7, 'This adjustment would produce invalid stock.');
    ensure(note.trim(), 'Add a short reason for this stock movement.');
    product.stock += quantity;
    db.movements.push({ id: uid(), productId, type, quantity, balance: product.stock, date: now(), note: note.trim() });
  });
}
export function archiveProduct(id: string, archived: boolean) {
  return updateDatabase(db => { const product = db.products.find(p => p.id === id); ensure(product, 'Product not found.'); product.archived = archived; });
}
export function saveCustomer(customer: Customer) {
  return updateDatabase(db => { saveCustomerRecord(db, customer); });
}
export async function beginBilling(customer: Customer, details: BookingDetails, existing = false): Promise<Invoice> {
  let invoice: Invoice | undefined;
  await updateDatabase(db => { invoice = createBillingSession(db, customer, details, existing); });
  return invoice!;
}
export function savePrescription(rx: Prescription) {
  return updateDatabase(db => {
    ensure(db.customers.some(c => c.id === rx.customerId), 'Select a customer.');
    ensure(/^\d{4}-\d{2}-\d{2}$/.test(rx.date) && rx.date <= dateKey(), 'Use a valid test date that is not in the future.');
    [rx.right, rx.left].forEach(eye => {
      for (const field of ['sph', 'cyl', 'axis', 'add'] as const) ensure(eye[field] === '' || finite(Number(eye[field])), `Enter a valid ${field.toUpperCase()} value.`);
      ensure(eye.axis === '' || (Number(eye.axis) >= 0 && Number(eye.axis) <= 180), 'Axis must be between 0 and 180 degrees.');
      ensure(eye.pd === undefined || eye.pd === '' || (finite(Number(eye.pd)) && Number(eye.pd) > 0), 'Each eye PD must be a positive measurement.');
    });
    ensure(rx.pd === '' || (finite(Number(rx.pd)) && Number(rx.pd) > 0), 'PD must be a positive measurement.');
    db.prescriptions = [...db.prescriptions.filter(p => p.id !== rx.id), rx];
  });
}
export function saveExpense(expense: Expense) {
  return updateDatabase(db => {
    ensure(finite(expense.amount) && expense.amount > 0 && expense.amount <= 1e8, 'Enter an expense greater than zero.');
    ensure(expense.date && expense.date <= dateKey(), 'Use a valid date that is not in the future.');
    db.expenses = [...db.expenses.filter(e => e.id !== expense.id), { ...expense, amount: round(expense.amount) }];
  });
}
export function deleteExpense(id: string) { return updateDatabase(db => { db.expenses = db.expenses.filter(e => e.id !== id); }); }
export function saveSettings(settings: ShopSettings, original: ShopSettings) {
  return updateDatabase(db => {
    ensure(settings.name.trim() && settings.owner.trim(), 'Shop name and owner are required.');
    ensure(/^[A-Za-z0-9-]{1,12}$/.test(settings.invoicePrefix), 'Invoice prefix must contain 1–12 letters, digits or hyphens.');
    ensure(finite(settings.taxRate) && settings.taxRate >= 0 && settings.taxRate <= 100, 'Enter a tax rate between 0 and 100%.');
    db.settings = mergeSettings(original, settings, { ...db.settings, theme: workspaceTheme(db.settings), appearanceDefaultVersion: 2 });
  });
}
