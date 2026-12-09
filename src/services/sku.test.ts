import { describe, expect, it } from 'vitest';
import { nextSku, normalizeSkuLookup, matchesSku } from './sku';
import { createSeed } from '../data/seed';

describe('product serial SKUs', () => {
  it('starts at P0000001 independently of year and category', () => {
    expect(nextSku([], 'Frames', new Date(2026, 2, 15))).toBe('P0000001');
    expect(nextSku([], 'Lenses', new Date(2027, 11, 1))).toBe('P0000001');
  });
  it('reserves existing and archived codes, aliases and the persisted deletion counter', () => {
    expect(nextSku([{ sku: 'P0000002' }, { sku: 'P0000009', skuAliases: ['P0000100'] }])).toBe('P0000101');
    expect(nextSku([], undefined, undefined, 999)).toBe('P0001000');
  });
  it('recognizes numeric-only input invisibly while retaining old scan aliases', () => {
    const product = { ...createSeed().products[0], sku: 'P0000002', skuAliases: ['PO-26-NO-FR-001'] };
    expect(normalizeSkuLookup('0000002')).toBe('P0000002');
    expect(matchesSku(product, '0000002')).toBe(true);
    expect(matchesSku(product, 'p0000002')).toBe(true);
    expect(matchesSku(product, 'PO-26-NO-FR-001')).toBe(true);
    expect(matchesSku(product, '0000003')).toBe(false);
  });
});
