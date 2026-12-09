import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { focusBillingField } from '../services/billingFocus';
import { addDeliveryDay } from '../services/billingNumbers';
import { dateKey } from '../utils/format';

const display = (iso: string) => iso ? iso.split('-').reverse().join('/') : '';
function parse(text: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return '';
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(`${iso}T12:00:00+05:30`);
  return Number.isFinite(date.getTime()) && dateKey(date) === iso ? iso : '';
}
export default function BillingDelivery({ value, noDate = false, onChange, minimum }: { minimum?: string; value: string; noDate?: boolean; onChange: (date: string, noDate?: boolean) => void }) {
  const id = useId(), textRef = useRef<HTMLInputElement>(null), calendarRef = useRef<HTMLInputElement>(null), noDateRef = useRef<HTMLButtonElement>(null);
  const [edit, setEdit] = useState<{ text: string; value: string } | null>(null);
  const today = dateKey(), floor = minimum || today, text = edit?.value === value ? edit.text : display(value);
  const chosen = parse(text), error = noDate && !text ? '' : !chosen ? 'Enter a date as DD/MM/YYYY.' : chosen < floor ? 'Delivery cannot be before today.' : '';
  useLayoutEffect(() => { textRef.current?.setCustomValidity(error); }, [error]);
  const change = (next: string) => { setEdit(null); onChange(next < floor ? floor : next); };
  return <div className="field billing-delivery-field"><label htmlFor={id}>Delivery date</label><div className="billing-delivery-controls"><div className="billing-date-control">
    <input id={id} ref={textRef} data-entry-field required={!noDate} aria-label="Expected delivery date, day month year" aria-describedby={`${id}-hint`} inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} value={text}
      onFocus={event => event.currentTarget.select()}
      onChange={event => { const raw = event.target.value; if (!/^[\d/]*$/.test(raw)) return; const digits = raw.replace(/\D/g, '').slice(0, 8), formatted = digits.slice(0, 2) + (digits.length > 2 ? '/' + digits.slice(2, 4) : '') + (digits.length > 4 ? '/' + digits.slice(4) : ''); const iso = parse(formatted), next = iso >= floor ? iso : ''; setEdit({ text: formatted, value: next }); onChange(next); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); focusBillingField(noDateRef.current); return; }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); change(addDeliveryDay(chosen && chosen >= floor ? chosen : floor, event.key === 'ArrowRight' ? 1 : -1)); }
        if (event.key === 'Enter' && error) { event.preventDefault(); textRef.current?.reportValidity(); }
      }} />
    <button type="button" className="billing-calendar-button" aria-label="Open delivery calendar" onClick={() => { try { calendarRef.current?.showPicker(); } catch { calendarRef.current?.focus(); calendarRef.current?.click(); } }}><CalendarDays size={19} /></button>
    <input ref={calendarRef} className="billing-native-date" type="date" aria-label="Choose delivery date from calendar" tabIndex={-1} min={floor} value={chosen || value} onChange={event => { if (event.target.value >= floor) { change(event.target.value); textRef.current?.focus(); } }} />
  </div><div className="billing-delivery-presets" role="group" aria-label="Quick delivery date">{[{ label: 'Today', date: today }, { label: 'Tomorrow', date: addDeliveryDay(today) }].map(option => <button type="button" key={option.label} className={chosen === option.date ? 'selected' : ''} aria-pressed={chosen === option.date} onClick={() => { change(option.date); textRef.current?.focus(); }}>{option.label}</button>)}<button type="button" aria-label="Add one day to delivery" onClick={() => { change(addDeliveryDay(chosen && chosen >= today ? chosen : today)); textRef.current?.focus(); }}>+1 day</button></div></div><button ref={noDateRef} type="button" className="billing-no-date" aria-label="No date needed" aria-pressed={noDate} onClick={() => { setEdit(null); onChange('', true); requestAnimationFrame(() => focusBillingField(document.querySelector<HTMLElement>('.billing-payment [data-payment-start]'))); }} onKeyDown={event => {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); focusBillingField(event.key === 'ArrowUp' ? textRef.current : document.querySelector<HTMLElement>('.billing-payment [data-payment-start]')); }
  }}>{noDate ? '✓ No date needed' : 'No date needed'}</button><small id={`${id}-hint`}>DD/MM/YYYY · ← → adjust a day · ↑ ↓ previous / next control · Tab next</small></div>;
}
