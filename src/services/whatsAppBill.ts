import type { Database, Invoice } from '../types';
import { dueFor, paidFor } from './calculations';
import { dateKey, money } from '../utils/format';
import { fillMessageTemplate } from './messageTemplates';
export const defaultBillTemplate = `*THANK YOU FOR CHOOSING {{shop}}!*

Dear {{customer}},

*ORDER DETAILS*
Bill No.: {{bill}}
Order Date: {{order_date}}
Expected Delivery: {{delivery_date}}

*PAYMENT SUMMARY*
Total Amount: {{subtotal}}
Discount: {{discount}}{{gst_line}}
Net Payable: {{total}}
Advance Paid: {{paid}}
Remaining Balance: {{remaining}}

Sample address: {{address}}
Portfolio demo • Fictional order • No actual payment required.`;
export const effectiveBillTemplate = (saved?: string) => saved || defaultBillTemplate;
const billDate = (value?: string) => value && Number.isFinite(Date.parse(value)) ? dateKey(value).split('-').reverse().join('-') : 'Not specified';
export function billWhatsAppMessage(invoice: Invoice, db: Database): string {
  return fillMessageTemplate(effectiveBillTemplate(db.settings.billMessageTemplate), {
    customer: invoice.customerName, bill: invoice.number, shop: db.settings.name, address: db.settings.address,
    order_date: billDate(invoice.finalizedAt || invoice.createdAt), delivery_date: billDate(invoice.deliveryDate),
    subtotal: money(invoice.totals.subtotal), discount: money(invoice.totals.discount),
    gst_line: invoice.totals.tax > 0 ? '\nGST: ' + money(invoice.totals.tax) : '',
    total: money(invoice.totals.total), paid: money(paidFor(db, invoice.id)), remaining: money(dueFor(db, invoice)),
  });
}
