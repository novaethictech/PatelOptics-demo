import { describe, expect, it } from 'vitest';
import { billPdfName, pdfPageRanges } from './billPdf';

describe('bill PDF export', () => {
  it('creates a filesystem-safe filename with the complete bill number', () => {
    expect(billPdfName('PO-20260001')).toBe('PatelOptics_PO-20260001.pdf');
    expect(billPdfName('PO/2026:0001')).toBe('PatelOptics_PO_2026_0001.pdf');
  });
  it('keeps short invoices together', () => {
    expect(pdfPageRanges(900, 1100, [200, 500])).toEqual([{ start: 0, height: 900 }]);
  });
  it('breaks between rows and preserves the entire long invoice without overlaps', () => {
    const pages = pdfPageRanges(2950, 1100, [200, 400, 700, 1000, 1300, 1600, 1900, 2200, 2500, 2800]);
    expect(pages[0]).toEqual({ start: 0, height: 1000 });
    expect(pages.reduce((sum, page) => sum + page.height, 0)).toBe(2950);
    pages.forEach((page, index) => {
      expect(page.height).toBeGreaterThan(0); expect(page.height).toBeLessThanOrEqual(1100);
      if (index) expect(page.start).toBe(pages[index - 1].start + pages[index - 1].height);
    });
  });
});
