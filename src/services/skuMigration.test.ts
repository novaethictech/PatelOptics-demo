import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { ensureFullSkus, upgradeLegacySkus } from './skuMigration';
import { expandLegacySku, matchesSku, searchProduct } from './sku';

function legacyWorkspace() {
  const db = createSeed();
  const product = db.products[0];
  product.skuEditable = false; product.sku = 'PO-SG-001'; product.createdAt = '2026-11-01T00:00:00Z';
  db.invoices[0].items[0] = { ...db.invoices[0].items[0], productId: product.id, sku: product.sku };
  return db;
}
describe('full SKU upgrade', () => {
  it('uses the creation month in shop time and leaves custom/full codes alone', () => {
    expect(expandLegacySku('PO-FR-002', '2026-10-31T23:00:00Z')).toBe('PO-26-NO-FR-002');
    expect(expandLegacySku('PO-26-AP-FR-001', 'invalid')).toBe('PO-26-AP-FR-001');
    expect(expandLegacySku('SUPPLIER-01', 'invalid')).toBe('SUPPLIER-01');
    expect(() => expandLegacySku('PO-FR-002', 'invalid')).toThrow('valid creation date');
  });
  it('converts inventory and invoice SKUs without losing old codes, totals, stock or links', () => {
    const db = legacyWorkspace(), original = structuredClone(db);
    expect(upgradeLegacySkus(db)).toBe(2);
    expect(db.products[0]).toEqual({ ...original.products[0], sku: 'PO-26-NO-SG-001', skuAliases: ['PO-SG-001'] });
    expect(db.invoices[0].items[0]).toEqual({ ...original.invoices[0].items[0], sku: 'PO-26-NO-SG-001', originalSku: 'PO-SG-001' });
    expect(db.invoices[0].totals).toEqual(original.invoices[0].totals);
    expect(db.movements).toEqual(original.movements);
    expect(matchesSku(db.products[0], ' po-sg-001 ')).toBe(true);
    expect(searchProduct(db.products[0], 'PO-SG-001')).toBe(true);
    expect(upgradeLegacySkus(db)).toBe(0);
  });
  it('reserves existing and archived codes and their aliases when allocating a collision', () => {
    const db = legacyWorkspace();
    db.products[1].sku = 'PO-26-NO-SG-001'; db.products[1].archived = true;
    db.products[2].skuAliases = ['PO-26-NO-SG-002'];
    upgradeLegacySkus(db);
    expect(db.products[0].sku).toBe('PO-26-NO-SG-003');
    expect(db.invoices[0].items[0].sku).toBe('PO-26-NO-SG-003');
  });
  it('finishes product and invoice changes across bounded, restartable chunks', () => {
    const db = legacyWorkspace();
    expect(upgradeLegacySkus(db, 1)).toBe(1);
    expect(db.invoices[0].items[0].sku).toBe('PO-SG-001');
    expect(upgradeLegacySkus(db, 1)).toBe(1);
    expect(db.invoices[0].items[0].sku).toBe(db.products[0].sku);
    expect(upgradeLegacySkus(db)).toBe(0);
  });
  it('upgrades orphaned historic lines while preserving their original identifier', () => {
    const db = createSeed(), item = db.invoices[0].items[0];
    item.productId = 'removed-product'; item.sku = 'PO-FR-019'; db.invoices[0].createdAt = '2026-03-01T00:00:00Z';
    upgradeLegacySkus(db);
    expect(item.sku).toBe('PO-26-MR-FR-019'); expect(item.originalSku).toBe('PO-FR-019');
  });
  it('reloads on a competing device revision and preserves the competing edit', async () => {
    let cloud = legacyWorkspace(), calls = 0;
    const result = await ensureFullSkus(async () => structuredClone(cloud), async (before, after) => {
      if (!calls++) { cloud.revision++; cloud.products[0].stock = 55; throw new Error('The workspace changed on another device. Wait for it to refresh, then try again.'); }
      expect(before.revision).toBe(cloud.revision); cloud = structuredClone(after);
    });
    expect(result.products[0].stock).toBe(55); expect(result.products[0].sku).toBe('P0000061'); expect(calls).toBe(2);
  });
  it('does not swallow permissions failures or write on an already upgraded load', async () => {
    await expect(ensureFullSkus(async () => legacyWorkspace(), async () => { throw new Error('Permission denied'); })).rejects.toThrow('Permission denied');
    let writes = 0; await ensureFullSkus(async () => createSeed(), async () => { writes++; }); expect(writes).toBe(0);
  });
});
