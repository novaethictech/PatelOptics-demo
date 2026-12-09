import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { reportSeries } from './reportSeries';
describe('complete sales intervals', () => {
  it('includes zero-sale days and respects the India date at midnight', () => {
    const invoice = createSeed().invoices.find(i => i.status === 'final')!;
    const data = reportSeries([{ ...invoice, finalizedAt: '2026-11-02T19:00:00Z' }], { from: '2026-11-01', to: '2026-11-04' });
    expect(data).toHaveLength(4); expect(data.map(d => d.sales)).toEqual([0, 0, invoice.totals.total, 0]);
  });
  it('uses labelled monthly periods for long intervals without losing totals', () => {
    const invoice = createSeed().invoices.find(i => i.status === 'final')!;
    const data = reportSeries([{ ...invoice, finalizedAt: '2026-04-03T12:00:00Z' }], { from: '2026-01-01', to: '2026-12-31' });
    expect(data).toHaveLength(12); expect(data[0].label).toContain('(month)'); expect(data.reduce((sum, d) => sum + d.sales, 0)).toBe(invoice.totals.total);
  });
});
