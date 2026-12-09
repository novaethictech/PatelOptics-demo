import { useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { useDatabase } from '../store';
import type { Eye as EyeValues, Prescription } from '../types';
import { savePrescription } from '../services/business';
import { moveBillingFocus } from '../services/billingFocus';
import { formatLensPower } from '../services/prescriptionEntry';
import { dateKey, now, uid } from '../utils/format';
import CustomerForm from './CustomerForm';
import BillingDropdown from './BillingDropdown';
import { Button, ErrorMessage, Field, Modal, NumericTextInput, toast, useFormAction } from './ui';

const blankEye = (): EyeValues => ({ sph: '', cyl: '', axis: '', add: '', va: '', pd: '' });
export default function PrescriptionForm({ prescription, customerId, close, onSaved, lockCustomer = false, returnFocus }: { prescription?: Prescription; customerId?: string; close: () => void; onSaved?: (value: Prescription) => void; lockCustomer?: boolean; returnFocus?: () => HTMLElement | null | undefined }) {
  const db = useDatabase();
  const [value, setValue] = useState<Prescription>(() => prescription ? structuredClone(prescription) : { id: uid(), customerId: customerId || '', date: dateKey(), right: blankEye(), left: blankEye(), pd: '', notes: '', createdAt: now() });
  const [search, setSearch] = useState(() => { const person = db.customers.find(row => row.id === value.customerId); return person ? `${person.name} · ${person.phone}` : ''; }), [createCustomer, setCreateCustomer] = useState(false);
  const customerSelect = useRef<HTMLInputElement>(null), original = useRef(JSON.stringify(value));
  const { error, busy, run } = useFormAction(close);
  const customer = db.customers.find(row => row.id === value.customerId);
  const updateEye = (side: 'left' | 'right', key: keyof EyeValues, text: string) => setValue(old => {
    const next = { ...old, [side]: { ...old[side], [key]: text } };
    if (key === 'pd') next.pd = next.left.pd && next.right.pd ? String(Math.round((Number(next.left.pd) + Number(next.right.pd)) * 100) / 100) : '';
    return next;
  });
  return <Modal title={prescription ? 'Edit eye prescription' : 'Record an eye test'} subtitle={lockCustomer ? customer?.name : 'Record the measured values for each eye.'} onClose={close} returnFocus={returnFocus} wide dirty={JSON.stringify(value) !== original.current} busy={busy}>
    <form className="prescription-entry" data-entry-focus-submit onKeyDown={moveBillingFocus} onSubmit={event => { event.stopPropagation(); void run(async () => { const normalized = { ...value, right: { ...value.right }, left: { ...value.left } }; for (const side of ['right', 'left'] as const) for (const key of ['sph', 'cyl', 'add'] as const) normalized[side][key] = formatLensPower(normalized[side][key]); await savePrescription(normalized); onSaved?.(normalized); toast('Prescription saved.'); }, event); }}>
      <ErrorMessage message={error} />
      <div className="form-grid">
        {!lockCustomer && <div className="field full"><span>Select customer *</span><BillingDropdown ref={customerSelect} data-entry-field data-dialog-autofocus required aria-label="Select customer" value={search} allowCustom={false} onValueChange={text => { setSearch(text); setValue(old => ({ ...old, customerId: '' })); }} onChoose={option => { setValue(old => ({ ...old, customerId: option.value })); setSearch(option.label); }} options={db.customers.map(row => ({ value: row.id, label: `${row.name} · ${row.phone}` }))} placeholder="Search customer name or mobile" /><Button variant="ghost" onClick={() => setCreateCustomer(true)}>+ Add customer</Button></div>}
        <Field label="Test date *"><input data-entry-field required type="date" max={dateKey()} value={value.date} onChange={event => setValue(old => ({ ...old, date: event.target.value }))} /></Field>
      </div>
      <div className="eye-form-grid">{(['right', 'left'] as const).map(side => <fieldset className="eye-fieldset" key={side}><legend><Eye size={17} />{side === 'right' ? 'Right eye (OD)' : 'Left eye (OS)'}</legend>
        <div className="rx-entry-grid">{(['sph', 'cyl', 'axis', 'add', 'va', 'pd'] as const).map(key => <Field key={key} label={key === 'pd' ? 'PD (mm)' : key === 'axis' ? 'AXIS (°)' : key.toUpperCase()}>
          {key === 'va' ? <input data-entry-field aria-label={`${side} VA`} value={value[side].va} onChange={event => updateEye(side, key, event.target.value)} placeholder="6/6" maxLength={30} /> : <NumericTextInput data-entry-field data-dialog-autofocus={lockCustomer && side === 'right' && key === 'sph' ? true : undefined} aria-label={`${side} ${key.toUpperCase()}`} step={key === 'axis' ? '1' : 'any'} min={key === 'axis' ? 0 : key === 'pd' ? 0.01 : undefined} max={key === 'axis' ? 180 : undefined} value={value[side][key] || ''} onTextChange={text => updateEye(side, key, text)} onBlur={event => { if (key === 'sph' || key === 'cyl' || key === 'add') updateEye(side, key, formatLensPower(event.target.value)); }} placeholder={key === 'sph' || key === 'cyl' || key === 'add' ? '+0.00' : '—'} />}
        </Field>)}</div>
      </fieldset>)}</div>
      <p className="rx-pd-summary">PD is entered separately for each eye. Binocular PD (total): <strong>{value.pd ? `${value.pd} mm` : '—'}</strong>{value.pd && !value.left.pd && !value.right.pd && <small>Previously recorded combined measurement.</small>}</p>
      <Field label="Notes"><textarea data-entry-field value={value.notes} rows={2} maxLength={2000} onChange={event => setValue(old => ({ ...old, notes: event.target.value }))} placeholder="Observations or lens preferences…" /></Field>
      <div className="form-actions"><small>Enter · next field / save</small><Button variant="secondary" data-dismiss disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : lockCustomer ? 'Save & attach to order' : 'Save prescription'}</Button></div>
    </form>
    {createCustomer && <CustomerForm close={() => setCreateCustomer(false)} onSaved={person => { setValue(old => ({ ...old, customerId: person.id })); setSearch(`${person.name} · ${person.phone}`); requestAnimationFrame(() => customerSelect.current?.focus()); }} />}
  </Modal>;
}
