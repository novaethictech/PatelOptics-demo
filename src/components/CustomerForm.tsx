import { useRef, useState } from 'react';
import type { Customer } from '../types';
import { now, uid } from '../utils/format';
import { saveCustomer } from '../services/business';
import { normalizePhone } from '../utils/phone';
import { canonicalPhone } from '../utils/internationalPhone';
import { Button, ErrorMessage, Field, Modal, toast, useFormAction } from './ui';
export default function CustomerForm({ customer, close, onSaved, quick = false }: { quick?: boolean; customer?: Customer; close: () => void; onSaved?: (customer: Customer) => void }) {
  const [value, setValue] = useState<Customer>(customer ? { ...customer } : { id: uid(), name: '', phone: '', email: '', notes: '', createdAt: now() });
  const original = useRef(JSON.stringify(value));
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [details, setDetails] = useState(!quick);
  const { error, busy, run } = useFormAction(close);
  const validPhone = () => { try { canonicalPhone(value.phone, value.countryCode); return true; } catch { return false; } };
  const set = (key: keyof Customer, v: string) => setValue(x => ({ ...x, [key]: v }));
  return <Modal title={customer ? 'Edit customer' : 'New customer'} subtitle="Only a name is required. Mobile number and other details are optional." onClose={close} dirty={JSON.stringify(value) !== original.current} busy={busy}><form onSubmit={e => run(async () => { await saveCustomer(value); onSaved?.({ ...value, phone: canonicalPhone(value.phone, value.countryCode), name: value.name.trim() }); toast('Customer saved'); }, e)}><ErrorMessage message={error} /><div className="form-grid"><Field label="Full name *" className="full"><input required autoComplete="name" value={value.name} onChange={e => set('name', e.target.value)} placeholder="Customer’s full name" maxLength={100} /></Field><Field label="Mobile number (optional)" error={phoneTouched && value.phone && !validPhone() ? "Enter a valid mobile number; include the country code for international numbers." : undefined} hint="Defaults to India; include +country code for international numbers"><input type="tel" inputMode="numeric" pattern="[+]?[0-9]{7,15}" maxLength={30} onBlur={() => setPhoneTouched(true)} value={value.phone} onChange={e => set('phone', e.target.value.trimStart().startsWith('+') ? e.target.value.replace(/[^+0-9]/g, '') : normalizePhone(e.target.value))} placeholder="Mobile number" /></Field>{details && <><Field label="City"><input value={value.city || ''} onChange={e => set('city', e.target.value)} maxLength={100} /></Field><Field label="Email (optional)"><input type="email" value={value.email} onChange={e => set('email', e.target.value)} placeholder="name@example.com" maxLength={150} /></Field><Field label="Notes (optional)" className="full"><textarea value={value.notes} onChange={e => set('notes', e.target.value)} rows={3} placeholder="Preferences or something to remember…" maxLength={1500} /></Field></>}</div>{quick && <button type="button" className="text-link" onClick={() => setDetails(!details)}>{details ? 'Hide optional details' : '+ Add email or notes (optional)'}</button>}<div className="form-actions"><Button variant="secondary" data-dismiss disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>Save customer</Button></div></form></Modal>;
}
