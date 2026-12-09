import type { DateRange } from '../types';

// Reuse fixed-locale formatters: list searches should not rebuild one per cell.
const currencyFormat = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0
});
const numberFormat = new Intl.NumberFormat('en-IN');
const dateKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});
const dateFormats = [false, true].map(long => new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: long ? 'long' : 'short', year: 'numeric'
}));
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit'
});
export const money = (value: number) => currencyFormat.format(value);
export const number = (value: number) => numberFormat.format(value);
export const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const dateKey = (value: string | Date = new Date()) => dateKeyFormat.format(new Date(value));
export const dateLabel = (value: string, long = false) => dateFormats[long ? 1 : 0].format(new Date(value));
export const timeLabel = (value: string) => timeFormat.format(new Date(value));
export function daysAgo(days: number) {
  const d = new Date(`${dateKey()}T12:00:00+05:30`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
}
export const inRange = (date: string, range: DateRange) => {
  const key = dateKey(date);
  return (!range.from || key >= range.from) && (!range.to || key <= range.to);
};
export const validRange = (range: DateRange) => !range.from || !range.to || range.from <= range.to;
export function periodRange(period: string): DateRange {
  const today = dateKey();
  const [year, month] = today.split('-').map(Number);
  if (period === 'Today') return { from: today, to: today };
  if (period === 'Yesterday') return { from: dateKey(daysAgo(1)), to: dateKey(daysAgo(1)) };
  if (period === 'Last 7 days') return { from: dateKey(daysAgo(6)), to: today };
  if (period === 'This month') return { from: `${today.slice(0, 7)}-01`, to: today };
  if (period === 'Last month') return {
    from: dateKey(new Date(Date.UTC(year, month - 2, 1, 6))),
    to: dateKey(new Date(Date.UTC(year, month - 1, 0, 6)))
  };
  if (period === 'Financial year') return { from: `${month < 4 ? year - 1 : year}-04-01`, to: `${month < 4 ? year : year + 1}-03-31` };
  return { from: '', to: '' };
}
export const initials = (name: string) => name.split(' ').slice(0, 2).map(x => x[0]).join('').toUpperCase();
export const bytes = (size: number) => size < 1024 ? `${size} B` : size < 1024 ** 2 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1024 ** 2).toFixed(1)} MB`;
export const match = (query: string, ...values: (string | undefined)[]) => values.some(value => value?.toLowerCase().includes(query.trim().toLowerCase()));
