import { forwardRef, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, ChevronDown, Trash2 } from 'lucide-react';

export interface BillingOption { value: string; label: string; detail?: string; icon?: ReactNode; search?: string; action?: () => void; onRemove?: () => void }
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> & {
  value: string; onValueChange: (value: string) => void; options: BillingOption[];
  onChoose?: (option: BillingOption) => void; emptyText?: string; allowCustom?: boolean;
  openOnFocus?: boolean;
};

/** Closed: arrows move between fields. Open: arrows browse; Enter selects and advances. */
const BillingDropdown = forwardRef<HTMLInputElement, Props>(function BillingDropdown({ value, onValueChange, options, onChoose, emptyText = 'No matches. Type a new value.', allowCustom = true, openOnFocus = false, ...props }, forwardedRef) {
  const id = useId(), input = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false), [filter, setFilter] = useState(''), [active, setActive] = useState(0);
  const normalized = filter.trim().toLocaleLowerCase();
  const matches = options.filter(option => !option.action && `${option.label} ${option.detail || ''} ${option.search || ''} ${option.value}`.toLocaleLowerCase().includes(normalized)).slice(0, 60);
  const custom = allowCustom && filter.trim() && !options.some(option => option.value.toLocaleLowerCase() === value.trim().toLocaleLowerCase()) ? [{ value, label: `Use “${value}”`, detail: 'Use for this entry' }] : [];
  const filtered: BillingOption[] = [...matches, ...custom, ...options.filter(option => option.action)];
  const select = (option: BillingOption) => {
    if (option.action) { setOpen(false); option.action(); return; }
    // The parent validates on the same Enter event, before React commits the chosen value.
    if (input.current) { input.current.value = option.value; input.current.setCustomValidity(''); }
    onValueChange(option.value); setOpen(false); setFilter(''); input.current?.focus(); onChoose?.(option);
  };
  return <div className="billing-dropdown" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <div className="billing-dropdown-control"><input {...props} ref={node => { input.current = node; if (typeof forwardedRef === 'function') forwardedRef(node); else if (forwardedRef) forwardedRef.current = node; }}
      type="text" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id : undefined}
      aria-activedescendant={open && filtered[active] ? `${id}-${active}` : undefined} autoComplete="off" value={value}
      onChange={event => { onValueChange(event.target.value); setFilter(event.target.value); setActive(0); setOpen(true); }}
      onFocus={event => { props.onFocus?.(event); if (openOnFocus) { setFilter(''); setActive(0); setOpen(true); } }}
      onClick={() => { setFilter(''); setActive(Math.min(59, Math.max(0, options.findIndex(option => option.value === value)))); setOpen(true); }}
      onKeyDown={event => {
        props.onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
        if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setFilter(''); setActive(0); return; }
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (!open) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); event.stopPropagation();
          const next = filtered.length ? (active + (event.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length : 0;
          setActive(next); document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
        }
        if (event.key === 'Enter' && !event.repeat) {
          const option = filtered[active];
          if (option?.action) { event.preventDefault(); event.stopPropagation(); }
          if (option) select(option);
          else { setOpen(false); setFilter(''); }
        }
      }} />
      <button type="button" className="billing-dropdown-toggle" aria-label={`Show ${props['aria-label'] || props.placeholder || 'options'}`} aria-expanded={open} onMouseDown={e => e.preventDefault()} onClick={event => { event.preventDefault(); input.current?.focus(); setFilter(''); setActive(Math.min(59, Math.max(0, options.findIndex(option => option.value === value)))); setOpen(!open); }}><ChevronDown size={16} /></button>
    </div>
    {open && <div className="billing-dropdown-menu" id={id} role="listbox" aria-label={props['aria-label']}>
      {filtered.map((option, index) => <div key={option.value} role="option" id={`${id}-${index}`} aria-selected={value === option.value} className={`billing-dropdown-option ${active === index ? 'active' : ''}`}
        onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={event => { event.preventDefault(); select(option); }}>
        {option.icon}<span><strong>{option.label}</strong>{option.detail && <small>{option.detail}</small>}</span>{value === option.value && <Check size={15} />}{option.onRemove && <button type="button" className="billing-dropdown-remove" aria-label={`Remove suggestion ${option.label}`} onMouseDown={event => event.preventDefault()} onKeyDown={event => event.stopPropagation()} onClick={event => { event.preventDefault(); event.stopPropagation(); setOpen(false); option.onRemove?.(); }}><Trash2 size={15} /></button>}
      </div>)}
      {!filtered.length && <p className="billing-dropdown-empty">{emptyText}</p>}
    </div>}
  </div>;
});
export default BillingDropdown;
