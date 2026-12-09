import OpticalMark from '../components/OpticalMark';
import { paymentOptions, paymentChoice, paymentLabel } from '../services/paymentOptions';
import HardDeleteBill from '../components/HardDeleteBill';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Save, ScanBarcode, Trash2 } from 'lucide-react';
import { useDatabase } from '../store';
import { type BillItem, type Invoice, type Product } from '../types';
import { amendBill, finalizeBill, saveDraft } from '../services/business';
import { paidFor, calculate } from '../services/calculations';
import { findProductBySku } from '../services/sku';
import { validateInvoice } from '../services/transactions';
import { playScanBeep } from '../services/scanSound';
import { leaveAfterSave, useUnsavedWork } from '../components/UnsavedWork';
import { Button, ErrorMessage, Field, IconButton, Modal, NumberInput, TotalsList, toast, useFormAction } from '../components/ui';
import { dateKey, dateLabel, money, round, uid } from '../utils/format';
import FrameLensPicker from '../components/FrameLensPicker';
import { isFrameProduct, isInventoryProduct } from '../services/inventoryPolicy';
import { focusBillingField, focusFrameLens, moveBillingFocus, scrollBillingSection } from '../services/billingFocus';
import BillingDelivery from '../components/BillingDelivery';
import BillingChoices from '../components/BillingChoices';
import ManualBillLine from '../components/ManualBillLine';
import BillingEntryTabs, { type BillingEntryMode } from '../components/BillingEntryTabs';
import BillingCatalog from '../components/BillingCatalog';
import BillingProductsReady from '../components/BillingProductsReady';
import { needsDelivery, supplierOrderItems } from '../services/orderItems';
import BillEditFields from '../components/BillEditFields';
import { nextBillNumber } from '../services/billingNumbers';
import { provisionalNumber } from '../services/billSeries';

function currentDraft(draft: Invoice): Invoice {
  if (draft.pricing) return structuredClone(draft);
  const old = calculate(draft.items), taxable = old.subtotal - old.discount;
  return { ...structuredClone(draft), bookBy: draft.bookBy || 'Asha Demo', deliveryDate: draft.noDeliveryDate ? undefined : draft.deliveryDate || dateKey(),
    pricing: { discountMode: 'amount', discountValue: old.discount, gstEnabled: old.tax > 0, gstRate: taxable ? old.tax / taxable * 100 : 5 },
    items: draft.items.map(item => ({ ...item, discount: 0, discountType: 'percent', discountAmount: 0, taxRate: 0 })),
  };
}
export default function BillEditor() {
  const db = useDatabase(), [params] = useSearchParams();
  const draft = db.invoices.find(i => i.id === (params.get('edit') || params.get('draft')) && i.status === (params.has('edit') ? 'final' : 'draft'));
  if (!draft) return <Navigate to={params.get('customer') ? `/?customer=${encodeURIComponent(params.get('customer')!)}` : '/'} replace />;
  if (draft.orderOnly) return <Navigate to={`/customers/orders?bill=${draft.id}`} replace />;
  return <BillingWorkbench key={draft.id} draft={draft} />;
}
function BillingWorkbench({ draft }: { draft: Invoice }) {
  const db = useDatabase(), navigate = useNavigate();
  const editing = draft.status === 'final';
  const [expected] = useState(() => structuredClone(draft));
  const [expectedPayments] = useState(() => structuredClone(db.payments.filter(payment => payment.invoiceId === draft.id)));
  const [initialReceived] = useState(() => editing ? paidFor(db, draft.id) : draft.pendingPaid);
  const [reason, setReason] = useState(''), [paymentAdjustment, setPaymentAdjustment] = useState<'correction' | 'refund'>('correction');
  const availableStock = (id: string) => (db.products.find(product => product.id === id)?.stock || 0) + (editing ? expected.items.filter(item => item.productId === id).reduce((sum, item) => sum + item.quantity, 0) : 0);
  const [invoice, setInvoice] = useState<Invoice>(() => {
    const value = currentDraft(draft);
    if (!editing && paymentChoice(value.method) !== value.method) {
      value.methodDetails ||= value.method;
      value.method = paymentChoice(value.method);
    }
    if (!editing && !value.noDeliveryDate && (!value.deliveryDate || value.deliveryDate < dateKey())) value.deliveryDate = dateKey();
    value.items = value.items.map(item => ({ ...item, kind: item.kind || (isFrameProduct({ category: db.products.find(p => p.id === item.productId)?.category || '' }) ? 'frame' : item.productId ? 'item' : 'service') }));
    return value;
  });
  const original = useRef(JSON.stringify(invoice));
  const [scan, setScan] = useState(''), [scanMessage, setScanMessage] = useState('');
  const scanRef = useRef<HTMLInputElement>(null);
  const emptyEnter = useRef(0);
  const [productsConfirmed, setProductsConfirmed] = useState(editing);
  const [pendingLensIds, setPendingLensIds] = useState<string[]>([]);
  const [skippedLensIds, setSkippedLensIds] = useState<string[]>([]);
  const lensDirtyChanged = useCallback((id: string, dirty: boolean) => setPendingLensIds(previous => dirty ? previous.includes(id) ? previous : [...previous, id] : previous.includes(id) ? previous.filter(value => value !== id) : previous), []);
  const deliveryNeeded = needsDelivery(invoice);
  const focusReadyProducts = () => requestAnimationFrame(() => {
    const button = document.querySelector<HTMLButtonElement>('[data-add-another-product]');
    focusBillingField(button);
  });
  const focusNextLens = (after?: string, skipped = skippedLensIds) => {
    const frames = invoice.items.filter(item => item.kind === 'frame');
    const index = after ? frames.findIndex(item => item.id === after) : -1;
    const sequence = after ? [...frames.slice(index + 1), ...frames.slice(0, Math.max(0, index))] : frames;
    const next = sequence.find(frame => !skipped.includes(frame.id) && invoice.items.filter(lens => lens.parentFrameId === frame.id).reduce((sum, lens) => sum + lens.quantity, 0) < frame.quantity);
    if (next) requestAnimationFrame(() => focusFrameLens(next.id)); else focusReadyProducts();
  };
  const [entryMode, setEntryMode] = useState<BillingEntryMode>('sku');
  const [manual, setManual] = useState<'frame' | 'lens' | 'service'>('frame'), [review, setReview] = useState(false);
  const chooseEntry = (mode: BillingEntryMode, focus = false) => {
    setEntryMode(mode); emptyEnter.current = 0;
    if (mode === 'sku') setScanMessage('');
    if (mode !== 'sku') setManual(mode);
    if (focus) requestAnimationFrame(() => {
      const target = mode === 'sku' ? scanRef.current : document.querySelector<HTMLInputElement>('[data-manual-name]');
      focusBillingField(target);
    });
  };
  const [manualDirty, setManualDirty] = useState(false);
  const pendingManual = useRef<'frame' | 'lens' | 'service' | undefined>(undefined);
  const initialMode = editing ? (initialReceived === 0 ? 'unpaid' : initialReceived === draft.totals.total ? 'full' : 'partial') : draft.paymentMode || (draft.pendingPaid === 0 ? 'unpaid' : draft.pendingPaid === draft.totals.total ? 'full' : 'partial');
  const [paymentMode, setPaymentMode] = useState<'full' | 'partial' | 'unpaid'>(initialMode);
  const [fixedReceived, setFixedReceived] = useState(editing);
  const [paid, setPaid] = useState(initialReceived), [gstPreset, setGstPreset] = useState(() => [5, 18].includes(invoice.pricing!.gstRate) ? String(invoice.pricing!.gstRate) : 'custom');
  const [legacyNotice] = useState(!draft.pricing);
  const { error, busy, run, clearError } = useFormAction();
  useEffect(() => { clearError(); }, [invoice, paid, paymentMode, clearError]);
  const totals = calculate(invoice.items, invoice.pricing);
  const amountPaid = editing && fixedReceived ? paid : paymentMode === 'full' ? totals.total : paymentMode === 'unpaid' ? 0 : paid;
  const input = () => ({ ...invoice, deliveryDate: deliveryNeeded && !invoice.noDeliveryDate ? invoice.deliveryDate : undefined, noDeliveryDate: deliveryNeeded && invoice.noDeliveryDate || undefined, pendingPaid: round(amountPaid), paymentMode: amountPaid === 0 ? 'unpaid' as const : amountPaid === totals.total ? 'full' as const : 'partial' as const, totals });
  const validateProducts = () => {
    if (manualDirty) { chooseEntry(pendingManual.current || manual, true); throw new Error('Add or clear the unfinished item before continuing.'); }
    const pendingLens = pendingLensIds.find(id => invoice.items.some(item => item.id === id));
    if (pendingLens) { requestAnimationFrame(() => focusFrameLens(pendingLens)); throw new Error('Add or cancel the unfinished lens before continuing.'); }
    if (!invoice.items.length) { chooseEntry('frame', true); throw new Error('Add at least one product or service.'); }
    const invalid = document.querySelector<HTMLInputElement>('.billing-item > .field input:invalid, .billing-item-title input:invalid');
    if (invalid) { invalid.reportValidity(); invalid.focus(); throw new Error(invalid.validationMessage); }
  };
  const confirmProducts = (payment = false) => {
    validateProducts();
    setProductsConfirmed(true);
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>(deliveryNeeded && !payment ? '.billing-delivery input' : '[data-payment-start]');
      focusBillingField(field);
    });
  };
  const validateCheckout = () => {
    validateProducts();
    if (!productsConfirmed) { focusReadyProducts(); throw new Error('Confirm the products to continue to payment.'); }
    const invalid = document.querySelector<HTMLInputElement>(`${deliveryNeeded ? '.billing-delivery input:invalid, ' : ''}.billing-payment input:invalid`);
    if (invalid) { invalid.reportValidity(); invalid.focus(); throw new Error(invalid.validationMessage); }
    if (deliveryNeeded && !invoice.noDeliveryDate && (!invoice.deliveryDate || invoice.deliveryDate < dateKey() && !(editing && invoice.deliveryDate === expected.deliveryDate))) throw new Error('Choose a delivery date from today onwards.');
    if (invoice.method === 'Other' && !invoice.methodDetails?.trim()) throw new Error('Enter the other payment method.');
    validateInvoice(db, input(), true, editing ? expected : undefined);
    if (editing && reason.trim().length < 3) throw new Error('Add a short reason for this change.');
  };
  const dirty = reason.trim().length > 0 || manualDirty || pendingLensIds.length > 0 || JSON.stringify(invoice) !== original.current || paymentMode !== initialMode || paid !== initialReceived;
  useUnsavedWork({ dirty, busy, save: manualDirty || pendingLensIds.length > 0 || editing ? undefined : async () => { await saveDraft(input()); } });
  useEffect(() => { if (!review) scanRef.current?.focus(); }, [review]);
  useEffect(() => {
    const reveal = () => {
      const field = document.activeElement;
      if (field instanceof HTMLElement && field.closest('.billing-workbench') && field.closest('.frame-lens-picker, .billing-delivery, .billing-payment')) requestAnimationFrame(() => { if (document.activeElement === field) scrollBillingSection(field); });
    };
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', reveal); window.addEventListener('resize', reveal);
    return () => { viewport?.removeEventListener('resize', reveal); window.removeEventListener('resize', reveal); };
  }, []);
  useEffect(() => { if (review && !busy) document.querySelector<HTMLButtonElement>('.checkout-confirm [data-dialog-autofocus]')?.focus(); }, [review, busy]);
  const framesMissingLens = invoice.items.filter(frame => frame.kind === 'frame' && invoice.items.filter(lens => lens.parentFrameId === frame.id).reduce((sum, lens) => sum + lens.quantity, 0) < frame.quantity);
  const frameForLens = framesMissingLens.find(frame => !skippedLensIds.includes(frame.id)) || framesMissingLens[0];
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || document.querySelector('dialog[open]')) return;
      if (event.key === 'F4') { event.preventDefault(); chooseEntry('frame', true); }
      if (event.key === 'F5') { event.preventDefault(); chooseEntry('lens', true); }
      if (event.key === 'F10') { event.preventDefault(); chooseEntry('service', true); }
      if (event.key === 'F6' && frameForLens) { event.preventDefault(); focusFrameLens(frameForLens.id); }
      if (event.key === 'F7') { event.preventDefault(); void run(() => confirmProducts(true)); }
      if (event.key === 'F9') { event.preventDefault(); chooseEntry('sku', true); }
      if (event.key === 'F8') { event.preventDefault(); void run(() => { validateCheckout(); setReview(true); }); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  });
  const changeItem = (id: string, changes: Partial<BillItem>) => { setProductsConfirmed(false); setInvoice(old => ({ ...old, items: old.items.map(item => item.id === id ? { ...item, ...changes } : item) })); };
  const removeItem = (id: string) => {
    const item = invoice.items.find(row => row.id === id);
    setProductsConfirmed(false); lensDirtyChanged(id, false);
    setInvoice(old => ({ ...old, items: old.items.filter(row => row.id !== id && row.parentFrameId !== id) }));
    setSkippedLensIds(previous => previous.filter(value => value !== id && value !== item?.parentFrameId));
    if (item?.kind === 'lens' && item.parentFrameId) requestAnimationFrame(() => focusFrameLens(item.parentFrameId!));
    else requestAnimationFrame(() => {
      const next = document.querySelector<HTMLButtonElement>('[data-add-another-product]');
      if (next) next.focus(); else document.getElementById(`entry-tab-${entryMode}`)?.focus();
    });
  };
  const addProduct = (product: Product) => {
    const selected = invoice.items.filter(item => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0);
    if (product.archived || selected >= availableStock(product.id)) { setScanMessage('No more units are available in stock.'); return false; }
    const line: BillItem = { id: uid(), productId: product.id, name: `${product.brand} ${product.name}`.trim(), sku: product.sku, quantity: 1, price: product.price, cost: product.cost, discount: 0, taxRate: 0, kind: isFrameProduct(product) ? 'frame' : 'item' };
    setProductsConfirmed(false); setInvoice(old => ({ ...old, items: [...old.items, line] })); setScan(''); setScanMessage(`${product.name} added.`); scanRef.current?.focus(); void playScanBeep(db.settings.scanBeep !== false);
    return true;
  };
  const scanItem = () => {
    if (!scan.trim()) {
      if (emptyEnter.current) {
        emptyEnter.current = 0;
        if (invoice.items.some(item => item.kind === 'frame')) focusNextLens();
        else if (invoice.items.length) focusReadyProducts();
        else chooseEntry('frame', true);
      } else { emptyEnter.current = 1; setScanMessage('Enter once more: optional lens details, then confirm your products.'); }
      return;
    }
    emptyEnter.current = 0;
    const product = findProductBySku(db.products.filter(p => !p.archived && isInventoryProduct(p)), scan, db.settings.skuSeries);
    if (!product) { setScanMessage('SKU not found. Check the code, or press F4 for a frame, F5 for a lens, F10 for a service.'); return; }
    addProduct(product);
  };
  const pricing = invoice.pricing!;
  const priceChange = (changes: Partial<NonNullable<Invoice['pricing']>>) => setInvoice(old => ({ ...old, pricing: { ...old.pricing!, ...changes } }));
  const save = (final: boolean) => run(async () => {
    if (manualDirty) { chooseEntry(pendingManual.current || manual, true); throw new Error('Add or clear the unfinished item before saving.'); }
    if (pendingLensIds.length) { requestAnimationFrame(() => focusFrameLens(pendingLensIds[0])); throw new Error('Add or cancel the unfinished lens before saving.'); }
    if (final) validateCheckout(); else validateInvoice(db, input(), false);
    if (editing) { await amendBill(input(), { reason, expected, expectedPayments, paymentAdjustment }); toast('Bill updated. Stock, payments and orders updated together.'); leaveAfterSave(() => navigate(`/billing/${invoice.id}`)); }
    else if (final) { await finalizeBill(input()); toast('Bill created.'); leaveAfterSave(() => navigate(`/billing/${invoice.id}`)); }
    else { await saveDraft(input()); toast('Draft saved.'); leaveAfterSave(() => navigate('/billing')); }
  });
  const displayItems = invoice.items.filter(item => !item.parentFrameId || !invoice.items.some(parent => parent.id === item.parentFrameId)).flatMap(item => [item, ...invoice.items.filter(lens => lens.parentFrameId === item.id)]);
  return <div className="page single-billing billing-workbench" onFocusCapture={event => {
    const field = event.target;
    if (field instanceof HTMLElement && field.closest('.frame-lens-picker, .billing-delivery')) requestAnimationFrame(() => { if (document.activeElement === field) scrollBillingSection(field); });
  }}>
    <header className="billing-number"><OpticalMark /><span>Billing No.</span><h1 aria-label="Bill number">{!editing && provisionalNumber(invoice.number) ? nextBillNumber(db) : invoice.number}</h1><div className="billing-counter-customer"><strong>{invoice.customerName}</strong><span>{invoice.customerPhone}{invoice.city ? ` · ${invoice.city}` : ''}</span></div></header>
    <p className="form-note">{editing ? 'Editing this completed bill. Changes are saved together with a reason.' : 'New demo bill · number assigned when completed.'}</p>{editing && <BillEditFields value={invoice} onChange={setInvoice} />}
    <div className="billing-party"><span>Book by: {invoice.bookBy}{(invoice.accountName || invoice.accountCustomerName) ? ` · Account: ${invoice.accountName || invoice.accountCustomerName}` : ''}</span><div className="billing-counter-shortcuts"><Button variant="ghost" disabled={!frameForLens} onClick={() => { if (frameForLens) focusFrameLens(frameForLens.id); }}>Lens details <kbd>F6</kbd></Button><Button variant="ghost" onClick={() => void run(() => confirmProducts(true))}>Payment <kbd>F7</kbd></Button></div></div>
    {legacyNotice && <p className="form-note">Existing bill: the saved discount and tax were carried into the bill summary. Check them before saving.</p>}
    <BillingEntryTabs value={entryMode} onChange={mode => chooseEntry(mode)} onEnter={mode => chooseEntry(mode, true)} />
    <section hidden={entryMode !== 'sku'} className="billing-scan" id="entry-panel-sku" role="tabpanel" aria-labelledby="entry-tab-sku"><label htmlFor="billing-sku"><ScanBarcode size={20} />Scan barcode or enter SKU</label><form className="scan-form" onSubmit={event => { event.preventDefault(); scanItem(); }}><input id="billing-sku" ref={scanRef} data-route-autofocus autoFocus aria-label="Scan barcode or enter full SKU" placeholder="Scan or type SKU, then Enter" autoComplete="off" value={scan} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (!event.repeat && !event.nativeEvent.isComposing) scanItem(); } }} onChange={event => { emptyEnter.current = 0; setScan(event.target.value); }} /><Button type="submit">Add item <kbd>Enter</kbd></Button></form><p role="status" className="scan-message">{scanMessage || 'SKU + Enter to add · Empty SKU: Enter twice for next step'}</p></section>
    {entryMode === 'sku' && <BillingCatalog products={db.products} items={invoice.items} availableStock={availableStock} onAdd={addProduct} />}
    <ManualBillLine kind={manual} open={entryMode !== 'sku'} onDirtyChange={(dirty, pending) => { setManualDirty(dirty); pendingManual.current = pending; }} onAdd={item => { setProductsConfirmed(false); setInvoice(old => ({ ...old, ...(item.kind === 'lens' && !old.noDeliveryDate && !old.deliveryDate ? { deliveryDate: dateKey() } : {}), items: [...old.items, item] })); setScanMessage(`${item.name} added.`); if (item.kind === 'frame') requestAnimationFrame(() => focusFrameLens(item.id)); else focusReadyProducts(); }} />
    <section className="billing-items" aria-label="Bill items">
      {!!invoice.items.length && <div className="billing-items-heading"><h2><span className="billing-section-index">01</span> Bill items</h2><span>{invoice.items.length} items · {money(totals.subtotal)}</span></div>}
      {!invoice.items.length && <p className="billing-empty">No items yet. Scan a SKU or choose an item type above.</p>}
      {displayItems.map(item => <div className={`billing-item ${!expected.items.some(saved => saved.id === item.id) ? 'item-new' : ''} ${item.kind === 'frame' ? 'billing-frame' : ''} ${item.parentFrameId ? 'billing-lens' : ''}`} key={item.id}>
        <div className="billing-item-title"><div>{editing ? <Field label="Item name"><input aria-label={`Name for ${item.name}`} value={item.name} maxLength={200} onChange={event => changeItem(item.id, { name: event.target.value })} /></Field> : <strong>{item.name}</strong>}<small className="sku-full">{item.productId ? item.sku : item.kind === 'lens' ? item.lensCategory : item.kind === 'service' ? 'Service' : 'Outside inventory'}{item.parentFrameId ? ` · Lens for ${invoice.items.find(f => f.id === item.parentFrameId)?.name}` : ''}</small>{editing ? <><Field label="Item notes"><input value={item.notes || ''} maxLength={1000} onChange={event => changeItem(item.id, { notes: event.target.value })} /></Field>{item.kind === 'lens' && <Field label="Lens category"><input value={item.lensCategory || ''} maxLength={150} onChange={event => changeItem(item.id, { lensCategory: event.target.value })} /></Field>}</> : item.notes && <p className="billing-item-note">{item.notes}</p>}</div><IconButton label={`Remove ${item.name}`} onClick={() => removeItem(item.id)}><Trash2 size={17} /></IconButton></div>
        <Field label="Quantity"><NumberInput aria-label={`Quantity for ${item.name}`} required value={item.quantity} onValueChange={quantity => changeItem(item.id, { quantity })} min={1} max={item.productId ? availableStock(item.productId) : 10000} step={1} /></Field>
        <Field label="Unit price (₹)"><NumberInput aria-label={`Price for ${item.name}`} required value={item.price} onValueChange={price => changeItem(item.id, { price })} min={0} max={1e8} step=".01" /></Field>
        <strong className="billing-line-total">{money(item.quantity * item.price)}</strong>
        {item.kind === 'frame' && <FrameLensPicker frame={item} items={invoice.items} onDirtyChange={lensDirtyChanged} onRemove={removeItem} onCancel={() => {
          const skipped = [...new Set([...skippedLensIds, item.id])]; setSkippedLensIds(skipped); lensDirtyChanged(item.id, false); focusNextLens(item.id, skipped);
        }} onAdd={lens => { setProductsConfirmed(false); lensDirtyChanged(item.id, false); setSkippedLensIds(previous => previous.filter(id => id !== item.id)); setInvoice(old => ({ ...old, deliveryDate: old.noDeliveryDate ? undefined : old.deliveryDate || dateKey(), items: [...old.items, lens] })); focusNextLens(item.id); }} />}
      </div>)}
      {!!invoice.items.length && <BillingProductsReady confirmed={productsConfirmed} deliveryNeeded={deliveryNeeded} onAdd={() => { setProductsConfirmed(false); chooseEntry('frame'); requestAnimationFrame(() => { const tab = document.getElementById('entry-tab-frame'); tab?.focus(); tab?.scrollIntoView({ block: 'nearest' }); }); }} onConfirm={() => void run(() => confirmProducts())} />}
      {!productsConfirmed && <ErrorMessage message={error} />}
    </section>
    <section hidden={!productsConfirmed || !deliveryNeeded} className="billing-delivery" data-entry-next=".billing-payment [data-payment-start]" onKeyDown={moveBillingFocus}><h2><span className="billing-section-index">02</span> Expected delivery</h2><BillingDelivery minimum={editing && expected.deliveryDate && expected.deliveryDate < dateKey() ? expected.deliveryDate : undefined} value={invoice.deliveryDate || ''} noDate={invoice.noDeliveryDate} onChange={(deliveryDate, noDeliveryDate) => setInvoice(old => ({ ...old, deliveryDate: deliveryDate || undefined, noDeliveryDate: noDeliveryDate || undefined }))} /></section>
    <section hidden={!productsConfirmed} className="billing-payment" data-entry-next=".billing-review" onKeyDown={moveBillingFocus}><h2><span className="billing-section-index">{deliveryNeeded ? '03' : '02'}</span> Payment</h2>
      <div className="billing-discount-row"><div className="billing-discount-result"><span>After discount</span><strong>{money(totals.subtotal - totals.discount)}</strong><small>Discount: −{money(totals.discount)}</small></div><div className="billing-discount-entry"><span>Bill discount</span><div className="billing-discount-inputs"><label><span>₹</span><NumberInput data-entry-field data-payment-start data-entry-next={'[data-billing-choice="status"] input:checked'} aria-label="Bill discount amount" min={0} max={totals.subtotal} step=".01" value={pricing.discountMode === 'amount' ? pricing.discountValue : totals.discount} onValueChange={value => priceChange({ discountMode: 'amount', discountValue: Math.min(totals.subtotal, Math.max(0, Number.isFinite(value) ? value : 0)) })} /></label><label><span>%</span><NumberInput data-entry-field data-entry-next={'[data-billing-choice="status"] input:checked'} aria-label="Bill discount percentage" min={0} max={100} step="any" value={pricing.discountMode === 'percent' ? pricing.discountValue : totals.subtotal ? round(pricing.discountValue / totals.subtotal * 100) : 0} onValueChange={value => priceChange({ discountMode: 'percent', discountValue: Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0)) })} /></label></div><small>Enter either % or ₹; both update automatically.</small></div></div>
      <label className="billing-gst-toggle"><input type="checkbox" checked={pricing.gstEnabled} onChange={e => priceChange({ gstEnabled: e.target.checked })} />Apply GST to this bill</label>
      {pricing.gstEnabled && <><Field label="GST rate"><select data-entry-field value={gstPreset} onChange={e => { setGstPreset(e.target.value); if (e.target.value !== 'custom') priceChange({ gstRate: Number(e.target.value) }); }}><option value="5">5%</option><option value="18">18%</option><option value="custom">Custom percentage</option></select></Field>{gstPreset === 'custom' && <Field label="Custom GST (%)"><NumberInput data-entry-field min={0} max={100} step="any" required value={pricing.gstRate} onValueChange={gstRate => priceChange({ gstRate })} /></Field>}</>}
      <TotalsList taxLabel={pricing.gstEnabled ? 'GST (' + pricing.gstRate + '%)' : 'GST'} {...totals} paid={amountPaid} balance={round(totals.total - amountPaid)} />
      <p className="form-note">{editing ? `Previously received: ${money(initialReceived)}. Keep this amount unless money was received, refunded, or an entry needs correcting.` : 'Choose paid only after receiving the payment.'}</p>
      <BillingChoices label="Payment status" value={editing && fixedReceived ? amountPaid === 0 ? 'unpaid' : amountPaid === totals.total ? 'full' : 'partial' : paymentMode} onChange={mode => { setFixedReceived(false); setPaymentMode(mode); }} options={[{ value: 'full', label: 'Paid in full' }, { value: 'partial', label: 'Partial payment' }, { value: 'unpaid', label: 'Unpaid' }]} />
      {(editing || paymentMode === 'partial') && <Field label="Amount received (₹)"><NumberInput data-entry-field required min={0} max={totals.total} step=".01" value={amountPaid} onValueChange={value => { setPaid(value); if (editing) setFixedReceived(true); }} /></Field>}
      <BillingChoices label="Payment method" value={paymentChoice(invoice.method)} options={paymentOptions} onChange={method => setInvoice(old => ({ ...old, method, methodDetails: '' }))} />
      {invoice.method === 'Other' && <Field label="Other payment method *"><input data-entry-field required pattern=".*\S.*" placeholder="e.g. Cheque or bank transfer" maxLength={100} value={invoice.methodDetails || ''} onChange={event => setInvoice(old => ({ ...old, methodDetails: event.target.value }))} /></Field>}
      {editing && <><Field label="Reason for this change *"><input required minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. Customer changed frame / Payment entered by mistake" /></Field>{amountPaid < initialReceived && <Field label="Why is received payment lower?"><select value={paymentAdjustment} onChange={event => setPaymentAdjustment(event.target.value as 'correction' | 'refund')}><option value="correction">Correct a mistaken entry — no money returned</option><option value="refund">Refund — money actually returned to customer</option></select></Field>}</>}
      <Field label="Bill note"><textarea data-entry-field rows={2} value={invoice.notes} maxLength={2000} onChange={e => setInvoice(old => ({ ...old, notes: e.target.value }))} /></Field>
      <ErrorMessage message={error} />
    </section><footer className="billing-checkout-actions"><div className="billing-checkout-total"><small>Bill total · {invoice.items.length} items</small><strong>{money(totals.total)}</strong><small>{supplierOrderItems(invoice).length ? `${supplierOrderItems(invoice).length} supplier ${supplierOrderItems(invoice).length === 1 ? 'order' : 'orders'}` : 'Bill only · no supplier order'}</small></div><div className="billing-checkout-buttons"><Button className="billing-review" disabled={busy || !invoice.items.length || !productsConfirmed} onClick={() => void run(() => { validateCheckout(); setReview(true); })}>Review bill <kbd>F8</kbd></Button>
      {!editing && <Button variant="secondary" disabled={busy} onClick={() => void save(false)}><Save size={16} />Save draft</Button>}</div></footer>
    <HardDeleteBill invoice={draft} editing={editing} />
    {review && <Modal title={editing ? "Confirm bill changes" : "Confirm bill"} subtitle={invoice.number} onClose={() => { if (!busy) setReview(false); }}><div className="checkout-confirm"><h3>{invoice.customerName}</h3>{editing && <p className="alert alert-amber">{reason} · Stock adjusts by the difference. Changed frame/lens orders return to Pending for supplier review. Existing payment entries are retained in the history.</p>}<p>Account: {invoice.accountCustomerName || invoice.customerName}</p><p>Book by: {invoice.bookBy}{deliveryNeeded && <> · Delivery: {invoice.deliveryDate ? dateLabel(invoice.deliveryDate) : 'No date needed'}</>}</p><p>Payment: {paymentLabel(invoice.method)}{invoice.method === 'Other' && invoice.methodDetails ? ` · ${invoice.methodDetails}` : ''}</p>{invoice.items.map(item => <p key={item.id}>{item.quantity} × {item.name} · {money(item.quantity * item.price)}</p>)}<TotalsList taxLabel={pricing.gstEnabled ? 'GST (' + pricing.gstRate + '%)' : 'GST'} {...totals} paid={amountPaid} balance={round(totals.total - amountPaid)} /><ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" disabled={busy} onClick={() => setReview(false)}>Back to edit</Button><Button data-dialog-autofocus disabled={busy} onClick={() => void save(true)}><Check size={17} />{busy ? 'Saving…' : editing ? 'Save bill changes' : 'Create bill'}</Button></div></div></Modal>}
  </div>;
}
