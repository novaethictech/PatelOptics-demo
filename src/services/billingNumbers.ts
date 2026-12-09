import type { Database } from '../types';
import { dateKey } from '../utils/format';
import { seriesInfo } from './billSeries';

export function nextBillNumber(db: Database, time = new Date().toISOString()) {
  const year = dateKey(time).slice(0, 4);
  return seriesInfo(db, year).number;
}
export function reserveBillNumber(db: Database, time?: string) {
  const number = nextBillNumber(db, time);
  const info = seriesInfo(db, dateKey(time || new Date().toISOString()).slice(0, 4));
  db.settings.billSeries = { ...db.settings.billSeries, [info.year]: { prefix: info.prefix, next: info.next + 1, digits: info.digits } };
  if (info.prefix === info.year) db.settings.invoiceSequences = { ...db.settings.invoiceSequences, [info.year]: info.next };
  return number;
}
export function addDeliveryDay(day = dateKey(), days = 1) {
  const value = new Date(`${day || dateKey()}T12:00:00+05:30`);
  value.setUTCDate(value.getUTCDate() + days);
  return dateKey(value);
}
