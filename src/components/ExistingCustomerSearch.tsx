import { useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Search, X } from 'lucide-react';
import type { Customer } from '../types';
import { useDatabase } from '../store';
import { findBillingCustomers } from '../services/customerSearch';
import { dateLabel, initials } from '../utils/format';

export default function ExistingCustomerSearch({ selected, onChoose, onContinue }: { selected: Customer | null; onChoose: (customer: Customer) => void; onContinue: () => void }) {
  const db = useDatabase(), id = useId(), input = useRef<HTMLInputElement>(null), continueButton = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState(''), [active, setActive] = useState(0), [open, setOpen] = useState(false);
  const matches = useMemo(() => findBillingCustomers(db, query), [db, query]);
  const visible = matches.slice(0, query ? 30 : 6);
  const choose = (customer: Customer) => { onChoose(customer); setQuery(''); setOpen(false); requestAnimationFrame(() => continueButton.current?.focus()); };
  return <section className="billing-existing customer-lookup" aria-label="Find existing customer">
    <header><div><h2>Find existing customer</h2><p>Select a customer to fill their details above.</p></div><small>{db.customers.length} saved customers</small></header>
    <div className="customer-lookup-search"><Search size={19} /><input ref={input} type="search" aria-label="Search existing customers" role="combobox" aria-expanded={open} aria-controls={open ? id : undefined} aria-autocomplete="list" aria-activedescendant={open && visible[active] ? `${id}-${active}` : undefined} placeholder="Type name, mobile number or city…" autoComplete="off" value={query}
      onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }} onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); setOpen(true); const index = visible.length ? (active + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length : 0; setActive(index); document.getElementById(`${id}-${index}`)?.scrollIntoView({ block: 'nearest' }); }
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); if (visible[active] && !event.repeat) choose(visible[active].customer); }
      }} />{query && <button type="button" aria-label="Clear customer search" onClick={() => { setQuery(''); setActive(0); input.current?.focus(); }}><X size={16} /></button>}</div>
    <small className="customer-lookup-hint">↑ ↓ choose · Enter select · Enter again to continue billing</small>
    {open && <><div className="customer-lookup-heading">{query ? `${matches.length} matches` : 'Recent customers'}</div><div className="customer-lookup-results" id={id} role="listbox" aria-label="Matching customers">{visible.map(({ customer, lastVisit }, index) => <div role="option" key={customer.id} id={`${id}-${index}`} aria-selected={selected?.id === customer.id} className={`customer-lookup-result ${active === index ? 'active' : ''}`} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(customer)}><span className="avatar">{initials(customer.name)}</span><span><strong>{customer.name}</strong><small>{customer.phone}{customer.city ? ` · ${customer.city}` : ''}</small></span><span className="customer-lookup-visit">{lastVisit ? dateLabel(lastVisit) : 'New customer'}{selected?.id === customer.id ? <Check size={16} /> : <ArrowRight size={16} />}</span></div>)}{!visible.length && <p className="customer-lookup-empty">No customer found. Try the last few mobile digits, or add their details above.</p>}</div></>}
    {selected && <div className="customer-lookup-selected"><span><Check size={17} /><strong>{selected.name}</strong><small>{selected.phone}</small></span><button type="button" className="btn btn-primary" ref={continueButton} onClick={onContinue}>Continue billing<ArrowRight size={16} /></button></div>}
  </section>;
}
