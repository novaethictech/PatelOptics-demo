import { Link } from 'react-router-dom';
import SavedSuggestionPicker from './SavedSuggestionPicker';
import { useId, useRef, useState } from 'react';
import { ArrowRight, Copy, Eye, ExternalLink, Plus, Save } from 'lucide-react';
import type { Invoice, LensOrder, OrderEyeDetails } from '../types';
import { useDatabase } from '../store';
import { emptyOrderEye, frameOrder, orderEyeFields, orderStatus, sameOrder, saveLensOrder } from '../services/orders';
import { supplierOrderItems } from '../services/orderItems';
import { moveBillingFocus } from '../services/billingFocus';
import { dateLabel, money } from '../utils/format';
import { dueFor, paidFor } from '../services/calculations';
import { Button, Confirm, ErrorMessage, Field, Modal, toast, useFormAction } from './ui';
import { orderLabel, unbilledOrder } from '../services/standaloneOrders';
import StaffPicker from './StaffPicker';
import OrderBillItems from './OrderBillItems';
import PrescriptionForm from './PrescriptionForm';
import { PrescriptionView } from '../pages/Prescriptions';
import { leaveAfterSave } from './UnsavedWork';

function EyeOrderInput({ side, field, value, parallel, onChange }: { side: 'left' | 'right'; field: keyof OrderEyeDetails; value: string; parallel: string; onChange: (text: string) => void }) {
  const [focused, setFocused] = useState(false), id = useId(), input = useRef<HTMLInputElement>(null);
  const show = focused && !!parallel.trim() && parallel !== value;
  const applyParallel = () => { if (input.current) input.current.value = parallel; onChange(parallel); };
  const inputProps = {
    'data-order-side': side, 'data-order-key': field, 'aria-label': `${side} ${field}`, 'aria-describedby': show ? id : undefined,
    onFocus: () => setFocused(true), onBlur: () => setFocused(false),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && !value.trim() && show) applyParallel(); },
  };
  return <div className="order-parallel-input">{field === 'supplier' || field === 'fitterName' ? <SavedSuggestionPicker group={field === 'supplier' ? 'supplier' : 'fitter'} label={field === 'supplier' ? 'Supplier' : 'Fitter name'} value={value} onChange={onChange} inputRef={input} inputProps={inputProps} extraOptions={parallel.trim() && parallel !== value ? [{ value: parallel, label: parallel, detail: `Same as ${side === 'right' ? 'L.E.' : 'R.E.'}` }] : []} /> : <input {...inputProps} ref={input} data-entry-field maxLength={150} value={value} autoComplete="off" placeholder="Enter details" onChange={event => onChange(event.target.value)} />}
    {show && <button id={id} className="order-parallel-suggestion" type="button" onMouseDown={event => event.preventDefault()} onClick={applyParallel}>Use {side === 'right' ? 'L.E.' : 'R.E.'}: <strong>{parallel}</strong>{!value.trim() && <kbd>Enter</kbd>}</button>}
  </div>;
}

function OrderDetailsForm({ invoice, onClose, onSaved, frameId, onFrameChange }: { invoice: Invoice; onClose: () => void; onSaved: (status: LensOrder['status']) => void; frameId?: string; onFrameChange: (id: string) => void }) {
  const db = useDatabase();
  const [original] = useState(() => frameId ? structuredClone(frameOrder(invoice, frameId)) : invoice.order ? structuredClone(invoice.order) : undefined);
  const prescriptions = db.prescriptions.filter(row => row.customerId === invoice.customerId).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const [value, setValue] = useState<LensOrder>(() => {
    const existing = frameId ? frameOrder(invoice, frameId) : invoice.order; if (existing) return structuredClone(existing);
    const prescription = prescriptions.find(row => row.id === invoice.prescriptionId) || prescriptions[0];
    return { brandType: '', frameType: '', orderBy: 'Asha Demo', left: emptyOrderEye(), right: emptyOrderEye(), status: 'process', updatedAt: '', ...(prescription ? { prescription: structuredClone(prescription) } : {}) };
  });
  const initial = useRef(JSON.stringify(value)), form = useRef<HTMLFormElement>(null);
  const [recordRx, setRecordRx] = useState(false);
  const rxSaved = useRef(false);
  const { error, busy, run } = useFormAction();
  const [confirmProcess, setConfirmProcess] = useState(false);
  const dirty = JSON.stringify(value) !== initial.current;
  const setEye = (side: 'left' | 'right', key: keyof OrderEyeDetails, text: string) => setValue(old => ({ ...old, [side]: { ...old[side], [key]: text } }));
  const selectedPrescription = value.prescription;
  const savedRx = original?.prescription;
  const rxValue = selectedPrescription ? savedRx && JSON.stringify(selectedPrescription) === JSON.stringify(savedRx) ? 'saved' : selectedPrescription.id : '';
  const changedElsewhere = !sameOrder((() => { const current = db.invoices.find(row => row.id === invoice.id); return current ? frameId ? frameOrder(current, frameId) : current.order : undefined; })(), original);
  const save = async () => { await saveLensOrder(invoice.id, value, original, frameId); toast('Order saved.'); leaveAfterSave(() => onSaved(original?.status === 'arrived' || original?.status === 'delivered' ? original.status : 'process')); };
  return <Modal title={`Order · ${invoice.customerName}`} subtitle={`${orderLabel(invoice)} · ${invoice.customerPhone}`} onClose={onClose} wide busy={busy} dirty={dirty}>
    <form ref={form} className="order-details-form" onKeyDown={event => {
      if (event.defaultPrevented) return;
      const field = event.target;
      if (event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && field instanceof HTMLInputElement && field.dataset.orderSide === 'right' && field.dataset.orderKey === 'fitterName' && field.checkValidity()) {
        event.preventDefault(); form.current?.querySelector<HTMLButtonElement>('[data-record-eye-test], button[type="submit"]')?.focus(); return;
      }
      if (!event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && field instanceof HTMLInputElement && field.dataset.orderSide && ['ArrowLeft', 'ArrowRight'].includes(event.key) && field.selectionStart === field.selectionEnd && (event.key === 'ArrowLeft' ? field.selectionStart === 0 : field.selectionEnd === field.value.length)) {
        const opposite = event.key === 'ArrowRight' && field.dataset.orderSide === 'left' ? 'right' : event.key === 'ArrowLeft' && field.dataset.orderSide === 'right' ? 'left' : '';
        const parallel = opposite && form.current?.querySelector<HTMLInputElement>(`[data-order-side="${opposite}"][data-order-key="${field.dataset.orderKey}"]`);
        if (parallel) { event.preventDefault(); parallel.focus(); return; }
      }
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!event.repeat) event.currentTarget.requestSubmit(); }
      else moveBillingFocus(event);
    }} onSubmit={event => { event.preventDefault(); if (!original || original.status === 'pending') setConfirmProcess(true); else void run(save, event); }}>
      <div className="order-bill-summary"><div><strong>{invoice.customerName}</strong><span>{invoice.customerPhone}{invoice.city ? ` · ${invoice.city}` : ''}</span></div>{unbilledOrder(invoice) ? <span>{orderLabel(invoice)}<br />Not billed · Estimate {money(invoice.totals.total)}</span> : <><span>{dateLabel(invoice.finalizedAt || invoice.createdAt)} · Bill total {money(invoice.totals.total)}<br />Received {money(paidFor(db, invoice.id))} · <strong>Remaining {money(Math.max(0, dueFor(db, invoice)))}</strong></span><Link to={`/billing/${invoice.id}`}>View bill <ExternalLink size={14} /></Link></>}</div>
      {changedElsewhere && <p className="alert alert-amber">This order changed on another device. Close and reopen it to load the latest details.</p>}
      <div className="field"><span>Frame / lens order</span><select aria-label="Supplier item to order" value={frameId || ''} onChange={event => { if (!dirty || window.confirm('Discard unsaved details for this frame?')) onFrameChange(event.target.value); }}>{supplierOrderItems(invoice).map(frame => <option key={frame.id} value={frame.id}>{frame.name} · {frame.sku} · {frameOrder(invoice, frame.id)?.status || 'pending'}</option>)}</select><small>Each frame or lens-only item keeps its own supplier details and order phase.</small></div>{invoice.orderReviewRequired && <p className="alert alert-amber">Bill items changed. Review new, replaced or removed items with the supplier before processing.</p>}<div className="order-general-fields">
        <div className="field"><span>Brand type (optional)</span><StaffPicker autoFocus required={false} label="Brand type" value={value.brandType} onChange={brandType => setValue(old => ({ ...old, brandType }))} /></div>
        <div className="field"><span>Frame type (optional)</span><StaffPicker required={false} label="Frame type" value={value.frameType} onChange={frameType => setValue(old => ({ ...old, frameType }))} /></div>
        <div className="field"><span>Order by (optional)</span><StaffPicker required={false} label="Order by" value={value.orderBy} onChange={orderBy => setValue(old => ({ ...old, orderBy }))} /></div>
      </div>
      <div className="order-eye-heading"><div><h3>Lens order details</h3><p>Enter · next field. ← → switch eyes. Each eye offers the matching value from the other.</p></div><Button variant="secondary" disabled={!orderEyeFields.some(({ key }) => value.left[key].trim())} onClick={() => { setValue(old => ({ ...old, right: Object.fromEntries(orderEyeFields.map(({ key }) => [key, old.left[key].trim() ? old.left[key] : old.right[key]])) as unknown as OrderEyeDetails })); toast('Left-eye details copied to the right. You can still edit each field.'); requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[data-order-side="right"]')?.focus()); }}><Copy size={15} />Copy L.E. to R.E.</Button></div>
      <div className="order-eyes">{(['left', 'right'] as const).map(side => <fieldset key={side} className="order-eye"><legend><Eye size={17} />{side === 'left' ? 'L.E. · Left eye (OS)' : 'R.E. · Right eye (OD)'}</legend>
        {orderEyeFields.map(({ key, label }) => {
          return <div className="field" key={key}><span>{label}</span><EyeOrderInput side={side} field={key} value={value[side][key]} parallel={value[side === 'left' ? 'right' : 'left'][key]} onChange={text => setEye(side, key, text)} /></div>;
        })}
      </fieldset>)}</div>
      <section className="order-prescription"><div className="order-section-heading"><h3><Eye size={17} />Eye prescription</h3>{invoice.customerId && <Button variant="secondary" data-entry-action data-record-eye-test onClick={() => { rxSaved.current = false; setRecordRx(true); }}><Plus size={15} />Record eye test</Button>}<Field label="Prescription for this order"><select aria-label="Prescription for this order" value={rxValue} onChange={event => { const rx = event.target.value === 'saved' ? savedRx : prescriptions.find(row => row.id === event.target.value); setValue(old => { const next = { ...old }; if (rx) next.prescription = structuredClone(rx); else delete next.prescription; return next; }); }}><option value="">No prescription attached</option>{savedRx && <option value="saved">Saved with order · {dateLabel(savedRx.date)}</option>}{prescriptions.map((rx, index) => <option key={rx.id} value={rx.id}>{index === 0 ? 'Latest eye test · ' : 'Eye test · '}{dateLabel(rx.date)}</option>)}</select></Field></div>
        {selectedPrescription ? <><PrescriptionView prescription={selectedPrescription} /><p className="form-note">These values are saved with this order, so later eye tests do not change it.</p></> : <div className="order-rx-empty"><p>No eye prescription attached to this order.</p><small>Prescription and lens details are optional. Save when you are ready to process this order.</small></div>}
      </section>
      <OrderBillItems invoice={invoice} />
      <ErrorMessage message={error} />
      <div className="order-form-footer"><small><kbd>Enter</kbd> Next / save · <kbd>↑ ↓ ← →</kbd> Move · <kbd>Ctrl+Enter</kbd> Save</small><div><Button variant="secondary" data-dismiss disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || changedElsewhere}><Save size={16} />{busy ? 'Saving…' : ['pending', 'process'].includes(orderStatus(invoice)) ? 'Save & continue to Process' : 'Save details'}<ArrowRight size={16} /></Button></div></div>
      <p className="form-note">All lens order fields are optional. You can add or update details later.</p>
    </form>
    {recordRx && <PrescriptionForm customerId={invoice.customerId} lockCustomer close={() => setRecordRx(false)} returnFocus={() => form.current?.querySelector<HTMLButtonElement>(rxSaved.current ? 'button[type="submit"]' : '[data-record-eye-test]')} onSaved={prescription => { rxSaved.current = true; setValue(old => ({ ...old, prescription: structuredClone(prescription) })); }} />}
    {confirmProcess && <Confirm title="Start processing this item?" description={`${invoice.customerName} · ${orderLabel(invoice)}. Save these supplier details and move this item to Process?`} confirm="Confirm & process" variant="primary" focusConfirm onClose={() => setConfirmProcess(false)} onConfirm={save} />}
  </Modal>;
}

export default function OrderDetails(props: { invoice: Invoice; onClose: () => void; onSaved: (status: LensOrder['status']) => void }) {
  const frames = supplierOrderItems(props.invoice);
  const [selected, setSelected] = useState(() => frames.find(frame => !frameOrder(props.invoice, frame.id) || frameOrder(props.invoice, frame.id)?.status === 'pending')?.id || frames[0]?.id);
  return <OrderDetailsForm key={selected || props.invoice.id} {...props} frameId={selected} onFrameChange={setSelected} onSaved={status => { const next = frames.find(frame => frame.id !== selected && (!frameOrder(props.invoice, frame.id) || frameOrder(props.invoice, frame.id)?.status === 'pending')); if (next) setSelected(next.id); else props.onSaved(status); }} />;
}
