import OpticalMark from '../components/OpticalMark';
import { capitalizeWords } from '../utils/capitalization';
import ExistingCustomerSearch from '../components/ExistingCustomerSearch';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, UserRound, X } from 'lucide-react';
import type { CountryCode } from 'libphonenumber-js';
import type { Customer } from '../types';
import { getDatabase, useDatabase } from '../store';
import { beginBilling } from '../services/business';
import { nextBillNumber } from '../services/billingNumbers';
import { canonicalPhone, phoneCountries, phoneParts } from '../utils/internationalPhone';
import { leaveAfterSave, useUnsavedWork } from '../components/UnsavedWork';
import { now, uid } from '../utils/format';
import { Button, ErrorMessage, Field, useFormAction } from '../components/ui';
import CountryPhone from '../components/CountryPhone';
import { moveBillingFocus } from '../services/billingFocus';
import BillingDropdown from '../components/BillingDropdown';
import StaffPicker from '../components/StaffPicker';
import { accountLabel, findAccountCustomer } from '../services/billingAccounts';

function setCapitalized(event: ChangeEvent<HTMLInputElement>, set: (value: string) => void) {
 const input = event.currentTarget, start = input.selectionStart, end = input.selectionEnd;
 const value = (event.nativeEvent as InputEvent).isComposing ? input.value : capitalizeWords(input.value);
 set(value);
 requestAnimationFrame(() => { if (document.activeElement === input && start !== null && end !== null) input.setSelectionRange(start, end); });
}

export default function QuickBilling() {
  const db = useDatabase(), navigate = useNavigate(), location = useLocation();
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState(''), [middleName, setMiddleName] = useState(''), [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState(''), [country, setCountry] = useState<CountryCode>('IN');
  const [city, setCity] = useState(''), [bookBy, setBookBy] = useState('Asha Demo'), [reference, setReference] = useState('');
  const [selected, setSelected] = useState<Customer | null>(null), [accountQuery, setAccountQuery] = useState('');
  const { error, busy, run } = useFormAction();
  useEffect(() => { nameRef.current?.focus(); }, [location.key]);
  const account = findAccountCustomer(db.customers, accountQuery);
  useUnsavedWork({ dirty: !!(firstName || middleName || lastName || phone || city || reference || accountQuery || bookBy !== 'Asha Demo'), busy });
  const chooseCustomer = useCallback((customer: Customer) => {
    const words = customer.name.trim().split(/\s+/), parts = phoneParts(customer);
    const storedNamesMatch = [customer.firstName, customer.middleName, customer.lastName].filter(Boolean).join(' ') === customer.name;
    setSelected(customer); setFirstName(storedNamesMatch ? customer.firstName! : words.shift() || '');
    setMiddleName(storedNamesMatch ? customer.middleName || '' : words.length > 1 ? words.splice(0, words.length - 1).join(' ') : '');
    setLastName(storedNamesMatch ? customer.lastName || '' : words.join(' '));
    setPhone(parts.national); setCountry(parts.country); setCity(customer.city || ''); nameRef.current?.focus();
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('customer');
    const person = getDatabase().customers.find(c => c.id === id);
    if (person) chooseCustomer(person);
  }, [location.key, location.search, chooseCustomer]);
  const customerOptions = db.customers.map(c => ({ value: accountLabel(c), label: c.name, detail: `${c.phone}${c.city ? ` · ${c.city}` : ''}`, search: c.phone.replace(/\D/g, '') }));
  return <div className="page billing-entry single-billing">
    <header className="billing-number"><OpticalMark /><span>Billing No.</span><h1 aria-label="Bill number">{nextBillNumber(db)}</h1><small>Number assigned on sync</small></header>
    <form autoComplete="off" ref={formRef} onKeyDown={event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!event.repeat) event.currentTarget.requestSubmit(); }
      else moveBillingFocus(event);
    }} onSubmit={event => run(async () => {
      const row = phoneCountries.find(c => c.country === country)!;
      const person: Customer = { ...(selected || { id: uid(), email: '', notes: '', createdAt: now() }), firstName: firstName.trim(), middleName: middleName.trim(), lastName: lastName.trim(), name: [firstName, middleName, lastName].map(part => part.trim()).filter(Boolean).join(' '), phone: canonicalPhone(phone, row.code), country, countryCode: row.code, city: city.trim() };
      const invoice = await beginBilling(person, { bookBy, reference, city: city.trim(), accountCustomerId: account?.id, accountName: account ? undefined : accountQuery }, !!selected);
      leaveAfterSave(() => navigate(`/billing/new?draft=${invoice.id}`));
    }, event)}>
      <ErrorMessage message={error} />
      {selected && <p className="billing-selected-customer"><UserRound size={17} />Existing customer selected <Button variant="ghost" onClick={() => { setSelected(null); setFirstName(''); setMiddleName(''); setLastName(''); setPhone(''); setCity(''); nameRef.current?.focus(); }}><X size={14} />Clear</Button></p>}
      <div className="billing-entry-row billing-name-row"><Field label="First name *"><input ref={nameRef} data-quick-name data-entry-field data-route-autofocus autoFocus required placeholder="First name" autoComplete="off" autoCapitalize="words" value={firstName} onChange={e => { setCapitalized(e, setFirstName); setSelected(null); }} maxLength={60} /></Field>
      <Field label="Middle name"><input data-entry-field placeholder="Middle name" autoComplete="off" autoCapitalize="words" value={middleName} onChange={e => { setCapitalized(e, setMiddleName); setSelected(null); }} maxLength={60} /></Field>
      <Field label="Last name"><input data-entry-field placeholder="Last name" autoComplete="off" autoCapitalize="words" value={lastName} onChange={e => { setCapitalized(e, setLastName); setSelected(null); }} maxLength={60} /></Field></div>
      <div className="billing-entry-row"><CountryPhone country={country} onCountry={value => { setCountry(value); setSelected(null); }} phone={phone} onPhone={value => { setPhone(value); setSelected(null); }} />
      <Field label="City"><input data-entry-field aria-label="City" placeholder="Enter city" autoComplete="off" autoCapitalize="words" value={city} onChange={event => setCapitalized(event, setCity)} maxLength={100} /></Field></div>
      <div className="billing-entry-row"><div className="field"><span>Book by *</span><StaffPicker label="Book by" value={bookBy} onChange={setBookBy} /><small>Type a name for this bill, or use + Add person to save it.</small></div>
      <div className="field"><span>Accounts</span><BillingDropdown data-entry-field aria-label="Accounts" maxLength={150} value={accountQuery} onValueChange={setAccountQuery} placeholder="Search name / mobile, or type a name" options={customerOptions} emptyText="Type a name to save it with this bill." /><small>Optional · select a saved account, or type a name for this bill only.</small></div></div>
      <Field label="Reference"><input data-entry-field placeholder="Optional reference" value={reference} autoComplete="off" autoCapitalize="words" onChange={e => setCapitalized(e, setReference)} maxLength={250} /></Field>
      <div className="billing-entry-actions"><small><kbd>Enter</kbd> Next / continue <span>·</span> <kbd>↑ ↓</kbd> Move <span>·</span> <kbd>Esc</kbd> Close list</small><Button type="submit" disabled={busy} className="billing-continue">{busy ? 'Saving…' : 'Save & continue'}<ArrowRight size={18} /></Button></div>
    </form>
    <ExistingCustomerSearch selected={selected} onChoose={chooseCustomer} onContinue={() => formRef.current?.requestSubmit()} />
  </div>;
}
