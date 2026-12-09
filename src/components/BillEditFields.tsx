import type { Invoice } from '../types';
import { useState } from 'react';
import BillingDropdown from './BillingDropdown';
import { accountLabel, findAccountCustomer } from '../services/billingAccounts';
import { useDatabase } from '../store';
import { Field } from './ui';
import StaffPicker from './StaffPicker';
import { moveBillingFocus } from '../services/billingFocus';

export default function BillEditFields({ value, onChange }: { value: Invoice; onChange: (value: Invoice) => void }) {
  const db = useDatabase();
  const [accountQuery, setAccountQuery] = useState(() => value.accountName || (db.customers.find(person => person.id === value.accountCustomerId) ? accountLabel(db.customers.find(person => person.id === value.accountCustomerId)!) : ''));
  const set = (changes: Partial<Invoice>) => onChange({ ...value, ...changes });
  return <details className="bill-edit-fields"><summary>Customer, account & bill details</summary><div className="form-grid" onKeyDown={moveBillingFocus}>
    <Field label="Customer"><select data-entry-field value={value.customerId || ''} onChange={event => {
      const customer = db.customers.find(row => row.id === event.target.value);
      if (customer) set({ customerId: customer.id, customerName: customer.name, customerPhone: customer.phone, city: customer.city || '', prescriptionId: undefined });
    }}>{db.customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone}</option>)}</select></Field>
    <Field label="Name on this bill"><input data-entry-field required maxLength={150} value={value.customerName} onChange={event => set({ customerName: event.target.value })} /></Field>
    <Field label="Mobile on this bill"><input data-entry-field type="tel" maxLength={25} value={value.customerPhone} onChange={event => set({ customerPhone: event.target.value })} /></Field>
    <Field label="City"><input data-entry-field maxLength={100} value={value.city || ''} onChange={event => set({ city: event.target.value })} /></Field>
    <div className="field"><span>Book by</span><StaffPicker label="Book by" value={value.bookBy || ''} onChange={bookBy => set({ bookBy })} /></div>
    <div className="field"><span>Accounts</span><BillingDropdown data-entry-field aria-label="Accounts" maxLength={150} value={accountQuery} onValueChange={query => { setAccountQuery(query); const account = findAccountCustomer(db.customers, query); set({ accountCustomerId: account?.id, accountCustomerName: account?.name, accountName: account ? undefined : query.trim() || undefined }); }} placeholder="Search name / mobile, or type a name" options={db.customers.map(customer => ({ value: accountLabel(customer), label: customer.name, detail: customer.phone, search: customer.phone.replace(/\D/g, '') }))} /><small>A typed name stays on this bill; it does not add a customer.</small></div>
    <Field label="Reference"><input data-entry-field maxLength={150} value={value.reference || ''} onChange={event => set({ reference: event.target.value })} /></Field>
    <Field label="Bill date & time (India)"><input data-entry-field type="datetime-local" value={new Date(Date.parse(value.finalizedAt || value.createdAt) + 19800000).toISOString().slice(0, 16)} onChange={event => { if (event.target.value) set({ finalizedAt: new Date(event.target.value + '+05:30').toISOString() }); }} /></Field>
    <Field label="Bill number" hint="Normally keep this unchanged. Previous numbers remain in change history. Any unused number is allowed; duplicate bill numbers are blocked."><input data-entry-field maxLength={40} value={value.number} onChange={event => set({ number: event.target.value.toUpperCase() })} /></Field>
    <Field label="Eye prescription"><select data-entry-field value={value.prescriptionId || ''} onChange={event => set({ prescriptionId: event.target.value || undefined })}><option value="">No prescription attached</option>{db.prescriptions.filter(rx => rx.customerId === value.customerId).map(rx => <option key={rx.id} value={rx.id}>{rx.date}</option>)}</select></Field>
  </div><p className="form-note">Changes here update this bill. The customer's saved profile and other bills stay as they are.</p></details>;
}
