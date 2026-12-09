import type { Database, Invoice } from '../types';
import { dateKey } from '../utils/format';

export const draftReference = (id: string, year = dateKey().slice(0, 4)) => `DRAFT-${year}-${id}`;
export const offlineReference = (id: string, year = dateKey().slice(0, 4)) => `OFF-${year}-${id}`;
export const billNumberKey = (number: string) => number.trim().toUpperCase();
/** Old issued numbers are audit history, not reservations or active search identities. */
export const searchableBillReferences = (bill: Invoice) => [bill.number, ...(bill.numberAliases || []).filter(provisionalNumber)];
export const provisionalNumber = (number: string) => /^(DRAFT|OFF)-/.test(number);
export function seriesInfo(db: Database, year = dateKey().slice(0, 4)) {
  const configured = db.settings.billSeries?.[year], prefix = billNumberKey(configured?.prefix ?? year);
  const digits = configured?.digits || 4;
  const used = new Set(db.invoices.map(bill => billNumberKey(bill.number)));
  let next = configured?.next || 1;
  while (used.has(prefix + String(next).padStart(digits, '0'))) next++;
  return { year, prefix, minimum: 1, next, digits, number: prefix + String(next).padStart(digits, '0') };
}
export function configureBillSeries(db: Database, prefix: string, next: number, year = dateKey().slice(0, 4), digits = 4) {
  prefix = prefix.trim().toUpperCase();
  if (!/^[A-Z0-9/-]{0,24}$/.test(prefix) || /^(DRAFT|OFF)-/.test(prefix)) throw new Error('Use up to 24 letters, digits, hyphens or slashes for the prefix.');
  if (!Number.isSafeInteger(next) || next < 1 || next > 99_999_999) throw new Error('Choose a next sequence between 1 and 99999999.');
  if (!Number.isInteger(digits) || digits < 1 || digits > 8) throw new Error('Choose 1–8 sequence digits.');
  db.settings.billSeries = { ...db.settings.billSeries, [year]: { prefix, next, digits } };
}
/** Called against the latest cloud snapshot, with its revision checked atomically at commit. */
export function assignPermanentBillNumbers(db: Database, changedIds: Set<string>) {
  for (const bill of db.invoices) {
    if (!changedIds.has(bill.id) || bill.status !== 'final' || !bill.numberPending) continue;
    const year = dateKey(bill.finalizedAt || bill.createdAt).slice(0, 4), info = seriesInfo(db, year);
    const reference = bill.number;
    bill.number = info.number; bill.numberPending = false;
    bill.numberAliases = [...new Set([...(bill.numberAliases || []), reference])];
    db.settings.billSeries = { ...db.settings.billSeries, [year]: { prefix: info.prefix, next: info.next + 1, digits: info.digits } };
    if (info.prefix === year) db.settings.invoiceSequences = { ...db.settings.invoiceSequences, [year]: Math.max(db.settings.invoiceSequences?.[year] || 0, info.next) };
    for (const movement of db.movements) if (movement.invoiceId === bill.id && movement.note === reference) movement.note = bill.number;
  }
}
export function validateManualBillNumber(db: Database, invoice: Invoice, number: string) {
  if (!/^[A-Z0-9/-]{1,40}$/.test(number) || provisionalNumber(number)) throw new Error('Use 1–40 letters, digits, slashes or hyphens for an issued bill number.');
  if (db.invoices.some(bill => bill.id !== invoice.id && billNumberKey(bill.number) === billNumberKey(number))) throw new Error('This bill number is already used by another bill.');
}
