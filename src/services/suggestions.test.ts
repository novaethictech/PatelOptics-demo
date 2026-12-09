import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { addSuggestion, removeSuggestion, suggestionsFor } from './suggestions';
import { applyOperation, makeOperation } from '../test-support/legacyMerge';
import { capitalizeWords } from '../utils/capitalization';
import { orderMessage, sampleOpeningHours } from './orders';
import { effectiveBillTemplate, defaultBillTemplate } from './whatsAppBill';

describe('saved suggestions and billing text', () => {
  it('hides historical brand/category suggestions without modifying their records, and can add them back', () => {
    const db=createSeed(), before=structuredClone(db.products), brand=db.products[0].brand;
    expect(suggestionsFor(db,'brand')).toContain(brand); removeSuggestion(db,'brand',brand);
    expect(suggestionsFor(db,'brand')).not.toContain(brand); expect(db.products).toEqual(before);
    removeSuggestion(db,'category','Frames');expect(suggestionsFor(db,'category')).not.toContain('Frames');
    addSuggestion(db,'category','Frames');expect(suggestionsFor(db,'category')).toContain('Frames');
    addSuggestion(db,'supplier','Lab One');addSuggestion(db,'fitter','Jay');expect(suggestionsFor(db,'supplier')).toContain('Lab One');expect(suggestionsFor(db,'fitter')).toContain('Jay');
  });
  it('merges suggestion removals and additions across devices without losing another group', () => {
    const before=createSeed(), one=structuredClone(before),two=structuredClone(before);
    removeSuggestion(one,'brand',one.products[0].brand);removeSuggestion(two,'category','Frames');addSuggestion(two,'supplier','Mobile Lab');
    const result=applyOperation(one,makeOperation(before,two,'mobile'));
    expect(suggestionsFor(result,'brand')).not.toContain(before.products[0].brand);expect(suggestionsFor(result,'category')).not.toContain('Frames');expect(suggestionsFor(result,'supplier')).toContain('Mobile Lab');
  });
  it('capitalizes initials while retaining acronyms, spacing and Unicode', () => {
    expect(capitalizeWords('asha demo')).toBe('Asha Demo');expect(capitalizeWords('  nmk CITY')).toBe('  Nmk CITY');expect(capitalizeWords('éla TEST')).toBe('Éla TEST');
  });
  it('uses the requested defaults with the real remaining balance and preserves custom templates', () => {
    const db=createSeed(),bill=db.invoices[0];bill.order={brandType:'',frameType:'',orderBy:'Jay',left:{productType:'',size:'',index:'',supplier:'',fitterName:''},right:{productType:'',size:'',index:'',supplier:'',fitterName:''},status:'arrived',updatedAt:bill.createdAt};
    bill.totals.total=1000;db.payments=[{id:'advance',invoiceId:bill.id,amount:250,method:'Cash',date:bill.createdAt}];
    expect(orderMessage(bill,db.settings,db)).toContain('Remaining sample balance: ₹750');expect(orderMessage(bill,db.settings,db)).toContain('Hello '+bill.customerName);expect(orderMessage(bill,db.settings,db)).toContain(db.settings.orderOpeningHours!);expect(sampleOpeningHours).toBe('Monday–Saturday, 9:30 AM–8:00 PM');
    db.settings.orderArrivedTemplate='Custom {{customer}} {{remaining}}';expect(orderMessage(bill,db.settings,db)).toBe('Custom '+bill.customerName+' ₹750');
    expect(effectiveBillTemplate('My edited message')).toBe('My edited message');expect(effectiveBillTemplate()).toBe(defaultBillTemplate);
  });
});
