import type { Database, Invoice } from '../types';
import { dueFor } from './calculations';
import { dateLabel, money } from '../utils/format';

export const messageTemplateFields = ['customer', 'bill', 'shop', 'hours', 'address', 'review_link', 'order_date', 'delivery_date', 'subtotal', 'discount', 'gst_line', 'total', 'paid', 'remaining', 'bill_details'] as const;
export const fillMessageTemplate = (template: string, values: Record<string, string>) => template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (token, key: string) => values[key] ?? token);
export const reminderTemplate = 'Hello {{customer}},\n\nA payment reminder from {{shop}}.\n\n{{bill_details}}\n\nTotal remaining payment: {{remaining}}\nPlease contact the shop to complete your payment. If you have already paid, please share the payment details with us.\n\nThank you!';
export function paymentReminderMessage(db: Database, customer: string, bills: Invoice[]) {
  return fillMessageTemplate(db.settings.paymentReminderTemplate || reminderTemplate, {
    customer, shop: db.settings.name, address: db.settings.address, bill: bills.map(bill => bill.number).join(', '),
    remaining: money(bills.reduce((sum, bill) => sum + dueFor(db, bill), 0)),
    bill_details: bills.map(bill => `Bill ${bill.number} · ${dateLabel(bill.finalizedAt || bill.createdAt)}\nFor: ${bill.customerName}\nRemaining payment: ${money(dueFor(db, bill))}`).join('\n\n'),
  });
}
