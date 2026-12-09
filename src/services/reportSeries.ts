import type { DateRange, Invoice } from '../types';
import { dateKey, dateLabel, validRange } from '../utils/format';

/** Daily intervals up to 120 days; monthly buckets for longer periods. */
export function reportSeries(invoices: Invoice[], range: DateRange) {
  if (!validRange(range)) return [];
  const from = range.from || invoices.map(i => dateKey(i.finalizedAt || i.createdAt)).sort()[0] || range.to || dateKey();
  const to = range.to || dateKey();
  if (from > to) return [];
  const start = new Date(`${from}T12:00:00+05:30`), end = new Date(`${to}T12:00:00+05:30`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return [];
  const monthly = (end.getTime() - start.getTime()) / 86_400_000 >= 120;
  const yearly = Number(to.slice(0, 4)) - Number(from.slice(0, 4)) >= 100;
  const totals = new Map<string, number>();
  for (const invoice of invoices) {
    const date = dateKey(invoice.finalizedAt || invoice.createdAt);
    if (date < from || date > to) continue;
    const key = yearly ? date.slice(0, 4) : monthly ? date.slice(0, 7) : date;
    totals.set(key, (totals.get(key) || 0) + invoice.totals.total);
  }
  const points: { label: string; sales: number }[] = [];
  if (yearly) {
    for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) points.push({ label: `${year} (year)`, sales: totals.get(String(year)) || 0 });
  } else if (monthly) {
    let year = Number(from.slice(0, 4)), month = Number(from.slice(5, 7));
    while (`${year}-${String(month).padStart(2, '0')}` <= to.slice(0, 7)) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      points.push({ label: `${key} (month)`, sales: totals.get(key) || 0 });
      if (++month === 13) { year++; month = 1; }
    }
  } else for (let time = start.getTime(); time <= end.getTime(); time += 86_400_000) {
    const key = dateKey(new Date(time));
    points.push({ label: dateLabel(`${key}T12:00:00+05:30`), sales: totals.get(key) || 0 });
  }
  return points;
}
