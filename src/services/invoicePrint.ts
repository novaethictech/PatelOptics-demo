import type { Invoice } from '../types';
import { round } from '../utils/format';

/** Product values stay undiscounted; the discount is deducted once in the summary. */
export function invoicePrintLines(invoice: Invoice) {
  let baseSoFar = 0, taxSoFar = 0;
  return invoice.items.map((item, index) => {
    const base = round(item.quantity * item.price);
    const taxRate = invoice.pricing ? invoice.pricing.gstEnabled ? invoice.pricing.gstRate : 0 : item.taxRate;
    let tax: number;
    if (invoice.pricing) {
      baseSoFar = round(baseSoFar + base);
      // Cumulative allocation preserves every paise, including the rounding remainder.
      const cumulativeTax = index === invoice.items.length - 1 ? invoice.totals.tax
        : invoice.totals.subtotal ? round(invoice.totals.tax * baseSoFar / invoice.totals.subtotal) : 0;
      tax = round(cumulativeTax - taxSoFar);
      taxSoFar = cumulativeTax;
    } else {
      tax = round((base - round(base * item.discount / 100)) * taxRate / 100);
    }
    return { item, taxRate, tax, total: round(base + tax) };
  });
}

export const invoiceMoney = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(value);

/** Native printing keeps text selectable and shapes/embeds Gujarati correctly. */
export async function prepareInvoicePrint(root: HTMLElement) {
  await document.fonts.load('400 12px "Noto Sans Gujarati"', 'નિયમો અને શરતો');
  await document.fonts.load('600 12px "Noto Sans Gujarati"', 'નિયમો અને શરતો');
  await document.fonts.ready;
  await Promise.all(Array.from(root.querySelectorAll('img')).map(async image => {
    try { await image.decode(); } catch { /* A missing custom logo must not block printing. */ }
  }));
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}
