import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { fillMessageTemplate, paymentReminderMessage } from './messageTemplates';

describe('shared WhatsApp templates', () => {
  it('fills a family reminder with each bill and its current remaining payment', () => {
    const db = createSeed(), bill = db.invoices[0];
    bill.totals.total = 1000;
    db.payments = [{ id: 'advance', invoiceId: bill.id, amount: 300, method: 'Cash', date: bill.createdAt }];
    db.settings.paymentReminderTemplate = '{{customer}}: {{bill}}\n{{bill_details}}\nRemaining {{remaining}}';
    const message = paymentReminderMessage(db, 'Family account', [bill]);
    expect(message).toContain('Family account: ' + bill.number);
    expect(message).toContain('For: ' + bill.customerName);
    expect(message).toContain('Remaining ₹700');
  });
  it('does not recursively treat customer text as another template', () => {
    expect(fillMessageTemplate('{{customer}} · {{shop}}', { customer: '{{shop}}', shop: 'Patel' })).toBe('{{shop}} · Patel');
  });
});
