import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { billWhatsAppMessage } from './whatsAppBill';
describe('demo bill message', () => {
  it('previews fictional contact details and accurate bill totals', () => {
    const db = createSeed(), invoice = db.invoices[0];
    const message = billWhatsAppMessage(invoice, db);
    expect(message).toContain('Patel Optics - Demo');
    expect(message).toContain(invoice.number);
    expect(message).toContain('Fictional order');
    expect(message).toContain(db.settings.address);
    expect(message).toContain('Net Payable: ₹3,200');
    expect(message).not.toContain('@gmail.com');
    expect(message).not.toContain('https://');
  });
  it('supports an edited sample template with actual remaining values', () => {
    const db = createSeed(), bill = db.invoices[0];
    db.settings.billMessageTemplate = '{{customer}} · {{bill}} · {{remaining}}';
    db.payments = []; bill.totals.total = 1250;
    expect(billWhatsAppMessage(bill, db)).toBe(`${bill.customerName} · ${bill.number} · ₹1,250`);
  });
});
