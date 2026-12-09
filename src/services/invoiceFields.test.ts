import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { invoiceFieldErrors } from './invoiceFields';
describe('bill correction targets', () => {
  it('identifies the exact line and field for multiple invalid values', () => {
    const db = createSeed(), invoice = structuredClone(db.invoices[0]);
    invoice.items[0].quantity = 0; invoice.items[0].price = -1; invoice.items[0].discount = 101;
    const errors = invoiceFieldErrors(db, invoice, false);
    expect(errors[`bill-${invoice.items[0].id}-quantity`]).toContain(invoice.items[0].name);
    expect(errors[`bill-${invoice.items[0].id}-price`]).toContain('unit price');
    expect(errors[`bill-${invoice.items[0].id}-discount`]).toMatch(/discount/i);
    invoice.items[0].price = 10; expect(invoiceFieldErrors(db, invoice, false)[`bill-${invoice.items[0].id}-price`]).toBeUndefined();
  });
});
