import { useId, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { CountryCode } from 'libphonenumber-js';
import { phoneCountries } from '../utils/internationalPhone';
const flag = (country: string) => String.fromCodePoint(...[...country].map(char => 127397 + char.charCodeAt(0)));

export default function CountryPhone({ country, onCountry, phone, onPhone }: { country: CountryCode; onCountry: (country: CountryCode) => void; phone: string; onPhone: (phone: string) => void }) {
  const selected = phoneCountries.find(row => row.country === country)!;
  const [open, setOpen] = useState(false), [query, setQuery] = useState(''), [active, setActive] = useState(0);
  const id = useId(), mobileRef = useRef<HTMLInputElement>(null), searchRef = useRef<HTMLInputElement>(null);
  const filtered = phoneCountries.filter(row => `${row.name} ${row.code} ${row.country}`.toLowerCase().includes(query.trim().toLowerCase()));
  const choose = (code: CountryCode) => { onCountry(code); setOpen(false); setQuery(''); mobileRef.current?.focus(); };
  return <div className="field billing-phone-field"><label htmlFor={`${id}-mobile`}>Mobile number (optional)</label>
    <div className="billing-phone-combined" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button className="billing-country-trigger" type="button" aria-label={`Country code: ${selected.name} ${selected.code}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-countries` : undefined}
        onClick={() => { setOpen(!open); setQuery(''); setActive(0); requestAnimationFrame(() => searchRef.current?.focus()); }}><span aria-hidden="true">{flag(country)}</span>{selected.code}<ChevronDown size={14} /></button>
      <input id={`${id}-mobile`} ref={mobileRef} data-entry-field aria-label="Mobile number" inputMode="numeric" autoComplete="tel-national" type="tel" pattern="[0-9]+" placeholder="Mobile number" value={phone} onChange={e => onPhone(e.target.value.replace(/\D/g, ''))} maxLength={15} />
      {open && <div className="billing-country-menu" onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); mobileRef.current?.focus(); }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); const next = filtered.length ? (active + (event.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length : 0; setActive(next); document.getElementById(`${id}-country-${next}`)?.scrollIntoView({ block: 'nearest' }); }
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); if (!event.repeat && filtered[active]) choose(filtered[active].country); }
      }}>
        <div className="billing-country-search"><Search size={16} /><input ref={searchRef} role="combobox" aria-label="Search country name or code" aria-autocomplete="list" aria-expanded aria-controls={`${id}-countries`} aria-activedescendant={filtered[active] ? `${id}-country-${active}` : undefined} placeholder="Search country or +91" value={query} onChange={e => { setQuery(e.target.value); setActive(0); }} /></div>
        <div role="listbox" id={`${id}-countries`} aria-label="Country calling codes" className="billing-country-options">{filtered.map((row, index) => <div key={row.country} role="option" aria-selected={row.country === country} id={`${id}-country-${index}`} className={`billing-dropdown-option ${active === index ? 'active' : ''}`} onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(row.country)}><span className="country-flag" aria-hidden="true">{flag(row.country)}</span><span>{row.name}</span><strong>{row.code}</strong></div>)}{!filtered.length && <p className="billing-dropdown-empty">No country found.</p>}</div>
      </div>}
    </div>
  </div>;
}
