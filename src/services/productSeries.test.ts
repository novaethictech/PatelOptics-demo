import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { Product } from '../types';
import { assignPermanentProductSkus, configureProductSeries, productSeriesInfo } from './productSeries';
import { saveProductRecord } from './productRecords';
import { applyOperation, assertRelationships, makeOperation } from '../test-support/legacyMerge';
import { upgradeProductSerials } from './skuMigration';
import { findProductBySku } from './sku';
import { isInventoryProduct, isFrameProduct } from './inventoryPolicy';
import { validateRecoveryDatabase } from '../test-support/legacyRecoveryValidation';

function fixture() { const db = createSeed(); db.invoices=[]; db.payments=[]; db.movements=[]; db.products=db.products.filter(row=>row.category==='Frames').slice(0,3); delete db.settings.skuSeries; return db; }
const added = (db: ReturnType<typeof fixture>, id = 'new'): Product => ({ ...db.products[0], id, name: 'New frame', sku: 'Preview', skuAliases: [], stock: 3 });
describe('editable product SKU series', () => {
  it('saves custom categories, retains them on restore and makes them available to inventory and scanning', () => {
    const db=fixture(), product=added(db);
    saveProductRecord(db,{...product,category:'  Cleaning Kits  '},{automaticSku:false});
    const saved=db.products.find(row=>row.id===product.id)!;
    expect(saved.category).toBe('Cleaning Kits'); expect(isInventoryProduct(saved)).toBe(true); expect(isFrameProduct(saved)).toBe(false);
    expect(findProductBySku(db.products,saved.sku)?.id).toBe(saved.id);
    expect(validateRecoveryDatabase(db).products.find(row=>row.id===saved.id)!.category).toBe('Cleaning Kits');
    expect(()=>saveProductRecord(db,{...saved,category:'   '})).toThrow('category');
  });
  it('starts at the chosen available gap and skips current, archived and legacy scan codes', () => {
    const db=fixture(); db.products[0].sku='P0000001'; db.products[1].sku='P0000002'; db.products[1].archived=true; db.products[2].skuAliases=['P0000003']; db.settings.skuSequence=900;
    configureProductSeries(db,'p',1,7,undefined); expect(productSeriesInfo(db).number).toBe('P0000004');
    configureProductSeries(db,'FR-',12,3,db.settings.skuSeries); expect(productSeriesInfo(db).number).toBe('FR-012');
  });
  it('renames a product, frees the old code, preserves bills/stock and keeps the custom SKU after migration', () => {
    const db=fixture(), product=db.products[0], old=product.sku, stock=product.stock, bills=structuredClone(db.invoices);
    saveProductRecord(db,{...product,sku:'CUSTOM/010'},{expected:structuredClone(product)});
    expect(product.sku).toBe('CUSTOM/010'); expect(product.stock).toBe(stock); expect(db.invoices).toEqual(bills);
    expect(product.skuAliases).not.toContain(old); saveProductRecord(db,{...db.products[1],sku:old});
    expect(()=>assertRelationships(db)).not.toThrow(); upgradeProductSerials(db); expect(product.sku).toBe('CUSTOM/010');
  });
  it('rejects duplicate codes and stale edits before modifying the database', () => {
    const db=fixture(), before=JSON.stringify(db), product=db.products[0];
    expect(()=>saveProductRecord(db,{...product,sku:db.products[1].sku.toLowerCase()})).toThrow('already used'); expect(JSON.stringify(db)).toBe(before);
    const expected=structuredClone(product); product.name='Changed on mobile';
    expect(()=>saveProductRecord(db,{...expected,sku:'NEW'},{expected})).toThrow('changed');
    expect(()=>configureProductSeries(db,'SKU-OFF-',1,7,undefined)).toThrow('prefix');
  });
  it('assigns two offline product creations distinct numbers at sync and allows reserved gaps', () => {
    const base=fixture(); base.settings.skuSequence=999; base.localNumbers={bills:{}};
    const one=structuredClone(base),two=structuredClone(base); saveProductRecord(one,added(one,'pc'));saveProductRecord(two,added(two,'mobile'));
    const first=applyOperation(base,makeOperation(base,one,'pc'),true), second=applyOperation(first,makeOperation(base,two,'mobile'),true);
    const codes=second.products.filter(row=>['pc','mobile'].includes(row.id)).map(row=>row.sku);
    expect(new Set(codes).size).toBe(2); expect(codes.every(code=>/^P00000\d\d$/.test(code))).toBe(true);
    expect(second.products.filter(row=>['pc','mobile'].includes(row.id)).every(row=>row.skuPending===false)).toBe(true);
  });
  it('rebases a queued stock edit and explicit rename after temporary SKU assignment', () => {
    const before=fixture(); before.localNumbers={bills:{}}; const created=structuredClone(before);saveProductRecord(created,added(created));
    const changed=structuredClone(created); changed.products.find(row=>row.id==='new')!.price=2345;
    const remote=applyOperation(before,makeOperation(before,created,'pc'),true);
    const merged=applyOperation(remote,makeOperation(created,changed,'pc'),true);expect(merged.products.find(row=>row.id==='new')!.price).toBe(2345);
    const renamed=structuredClone(created);saveProductRecord(renamed,{...renamed.products.find(row=>row.id==='new')!,sku:'FRAME-001'});
    const result=applyOperation(remote,makeOperation(created,renamed,'pc'),true);
    expect(result.products.find(row=>row.id==='new')!.sku).toBe('FRAME-001');
  });
  it('supports numeric-only entry for custom series and preserves legacy barcode lookup', () => {
    const db=fixture(); db.products[0].sku='FR-002';db.products[0].skuAliases=['PO-26-NO-FR-001'];
    expect(findProductBySku(db.products,'2',{prefix:'FR-',next:1,digits:3})?.id).toBe(db.products[0].id);
    expect(findProductBySku(db.products,'PO-26-NO-FR-001')?.id).toBe(db.products[0].id);
    const pending=added(db);pending.sku='SKU-OFF-id';pending.skuPending=true;db.products.push(pending);assignPermanentProductSkus(db,new Set([pending.id]));expect(pending.skuPending).toBe(false);
  });
});