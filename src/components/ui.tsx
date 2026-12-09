import { Children, cloneElement, isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useId, useState, type ReactNode, type FormEvent, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactElement } from 'react';
import AnimatedNumber from './AnimatedNumber';
import { useSurfaceReveal } from '../hooks/useSurfaceReveal';
import { beginLoading } from '../services/loading';
import { LoadingIndicator } from './LoadingIndicator';
import { acceptsNumericText, numericEntryError, numericEntryOptions } from '../services/numericEntry';
import { useModalDialog } from '../hooks/useModalDialog';
import { AlertCircle, ArrowDownToLine, Check, ChevronRight, Glasses, Search, X } from 'lucide-react';
import type { Category, DateRange } from '../types';
import { money } from '../utils/format';
import { leaveAfterSave, useUnsavedWork } from './UnsavedWork';

export function Logo({ small = false }: { small?: boolean }) {
  return <span className={`brand-mark ${small ? 'small' : ''}`} aria-hidden="true"><img src={`${import.meta.env.BASE_URL}icon-192.png`} width="192" height="192" alt="" decoding="async" /></span>;
}
export function Button({ variant = 'primary', className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button type="button" className={`btn btn-${variant === 'danger' ? 'secondary danger-action' : variant} ${className}`} {...props}>{props['aria-busy'] && <LoadingIndicator label="" />}{children}</button>;
}
export function IconButton({ label, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className="icon-btn" title={label} aria-label={label} {...props}>{children}</button>;
}
export function NumericTextInput({ value, onTextChange, min, max, step, inputMode, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & { value: string; onTextChange: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const options = numericEntryOptions(min, step, inputMode);
  useLayoutEffect(() => { ref.current?.setCustomValidity(numericEntryError(value, min, max, step)); }, [value, min, max, step]);
  return <input {...props} ref={ref} type="text" inputMode={options.decimal ? 'decimal' : 'numeric'} autoComplete={props.autoComplete || 'off'} value={value} onChange={event => {
    if (acceptsNumericText(event.target.value, options.signed, options.decimal)) onTextChange(event.target.value);
  }} />;
}
/** Keep the user's editable text separate from the numeric model (blank must not snap to 0). */
export function NumberInput({ value, onValueChange, onFocus, onBlur, min, max, preserveZeroOnFocus = false, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & { value: number; onValueChange: (value: number) => void; preserveZeroOnFocus?: boolean }) {
  const [draft, setDraft] = useState<{ text: string; value: number } | null>(null);
  const text = draft && Object.is(draft.value, value) ? draft.text : Number.isFinite(value) ? String(value) : '';
  return <NumericTextInput {...props} min={typeof min === 'number' && !Number.isFinite(min) ? undefined : min} max={typeof max === 'number' && !Number.isFinite(max) ? undefined : max} value={text} onKeyDown={event => {
    props.onKeyDown?.(event);
    if (!event.defaultPrevented && !event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && event.key === 'Enter' && !event.currentTarget.value && value === 0) {
      event.currentTarget.value = '0'; event.currentTarget.setCustomValidity(numericEntryError('0', min, max, props.step)); setDraft(null);
    }
  }} onFocus={event => { if (value === 0 && !props.readOnly && !preserveZeroOnFocus) setDraft({ text: '', value }); else event.currentTarget.select(); onFocus?.(event); }} onTextChange={text => {
    const next = text === '' ? 0 : /[0-9]/.test(text) ? Number(text) : NaN;
    setDraft({ text, value: next }); onValueChange(next);
  }} onBlur={event => { setDraft(null); onBlur?.(event); }} />;
}
export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-actions">{action}</div>}</div>;
}
export function Card({ children, className = '', tone = 'standard' }: { children: ReactNode; className?: string; tone?: 'standard' | 'primary' | 'supporting' }) { const ref = useSurfaceReveal<HTMLElement>(); return <section ref={ref} className={`card card-${tone} ${className}`}>{children}</section>; }
export function ResponsiveTable({ children, className = '' }: { children: ReactNode; className?: string }) {
  const id = useId();
  const columns: string[] = [];
  const sections = Children.map(children, child => {
    if (!isValidElement(child)) return child;
    const section = child as ReactElement<{ children: ReactNode }>;
    if (section.type !== 'thead' && section.type !== 'tbody') return section;
    const heading = section.type === 'thead';
    return cloneElement(section, { ...{ role: 'rowgroup' }, children: Children.map(section.props.children, row => {
      if (!isValidElement(row)) return row;
      const tr = row as ReactElement<{ children: ReactNode }>;
      let column = 0;
      return cloneElement(tr, { ...{ role: 'row' }, children: Children.map(tr.props.children, cell => {
        if (!isValidElement(cell)) return cell;
        const td = cell as ReactElement<Record<string, unknown>>;
        const index = column++; const headerId = `${id}-col-${index}`;
        if (heading) { columns[index] = typeof td.props.children === 'string' ? td.props.children : ''; return cloneElement(td, { id: headerId, role: 'columnheader', scope: 'col' }); }
        return cloneElement(td, { role: 'cell', headers: headerId, 'data-label': td.props['data-label'] || columns[index] });
      }) });
    }) });
  });
  return <table role="table" className={`responsive-table ${className}`}>{sections}</table>;
}
export function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'green' | 'amber' | 'red' | 'neutral' | 'blue' }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
export function Status({ status }: { status: string }) { return <Badge tone={status === 'Paid' ? 'green' : status === 'Partial' ? 'amber' : status === 'Unpaid' ? 'red' : 'neutral'}><span className="status-dot" />{status}</Badge>; }
export function Metric({ label, value, detail, icon, tone }: { label: string; value: ReactNode; detail: ReactNode; icon: ReactNode; tone?: string }) {
  const ref = useSurfaceReveal<HTMLDivElement>();
  const monetary = typeof value === 'string' && value.includes('₹');
  const amount = typeof value === 'number' ? value : monetary ? Number(value.replace(/[₹,\s]/g, '')) : NaN;
  return <div ref={ref} className={`metric ${tone || ''}`} data-monetary={monetary || undefined} data-wide-value={monetary && value.length >= 14 || undefined}><div className="metric-top"><span>{label}</span><span className="metric-icon" aria-hidden="true">{icon}</span></div><strong>{Number.isFinite(amount) ? <AnimatedNumber value={amount} monetary={monetary} /> : value}</strong><div className="metric-detail">{detail}</div></div>;
}
export function SearchInput({ value, onChange, placeholder = 'Search…', autoFocus = false }: { value: string; onChange: (value: string) => void; placeholder?: string; autoFocus?: boolean }) {
  return <div className="search-input"><Search size={17} aria-hidden="true" /><input autoFocus={autoFocus} data-dialog-autofocus={autoFocus || undefined} type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} /></div>;
}
export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  const id = useId();
  const controls = Children.map(children, child => {
    if (!isValidElement(child) || (child.type !== NumberInput && child.type !== NumericTextInput && !['input', 'select', 'textarea'].includes(String(child.type)))) return child;
    const control = child as ReactElement<Record<string, unknown>>;
    return cloneElement(control, { id: control.props.id || `${id}-input`, 'aria-labelledby': control.props['aria-labelledby'] || (!control.props['aria-label'] ? `${id}-label` : undefined), 'aria-invalid': error ? true : control.props['aria-invalid'], 'aria-describedby': [control.props['aria-describedby'], hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined });
  });
  return <label className={`field ${className}`}><span id={`${id}-label`}>{label}</span>{controls}{hint && <small id={`${id}-hint`}>{hint}</small>}{error && <small id={`${id}-error`} className="inline-error">{error}</small>}</label>;
}
export function ErrorMessage({ message }: { message: string }) { return message ? <div className="alert alert-red" role="alert"><AlertCircle size={18} /><span>{message}</span></div> : null; }
export function Empty({ title = 'Nothing here yet', description = 'Your records will appear here.', action }: { title?: string; description?: string; action?: ReactNode }) {
  return <div className="empty-state"><span><Glasses size={28} /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
export function Modal({ title, subtitle, children, onClose, wide = false, dirty = false, busy = false, returnFocus }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean; dirty?: boolean; busy?: boolean; returnFocus?: () => HTMLElement | null | undefined }) {
  const ref = useModalDialog(returnFocus);
  const id = useId();
  const [discard, setDiscard] = useState(false);
  useUnsavedWork({ dirty, busy: dirty && busy });
  const close = () => { if (busy) return; if (dirty) setDiscard(true); else onClose(); };
  return <><dialog ref={ref} aria-labelledby={id} aria-describedby={subtitle ? `${id}-description` : undefined} aria-busy={busy || undefined} className={`modal ${wide ? 'modal-wide' : ''}`} onCancel={event => { if (event.target !== ref.current) return; event.preventDefault(); close(); }} onClick={event => {
    if (event.target === ref.current) { const box = ref.current!.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(); }
  }}><div className="modal-header"><div><h2 id={id}>{title}</h2>{subtitle && <p id={`${id}-description`}>{subtitle}</p>}</div><IconButton label="Close dialog" disabled={busy} onClick={close}><X size={20} /></IconButton></div><div className="modal-body" onClickCapture={event => { const target = (event.target as HTMLElement).closest('button'); if (target?.closest('dialog') === ref.current && target?.dataset.dismiss !== undefined) { event.preventDefault(); event.stopPropagation(); close(); } }}>{busy && <LoadingIndicator label="Saving changes…" />}{children}</div></dialog>{discard && <Confirm title="Discard unsaved changes?" description="Your changes in this form have not been saved." confirm="Discard changes" onClose={() => setDiscard(false)} onConfirm={() => leaveAfterSave(onClose)} />}</>;
}
export function Confirm({ title, description, confirm = 'Confirm', onConfirm, onClose, focusConfirm = false, variant = 'danger' }: { title: string; description: string; confirm?: string; onConfirm: () => void | Promise<void>; onClose: () => void; focusConfirm?: boolean; variant?: 'primary' | 'danger' }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  return <Modal title={title} onClose={onClose} busy={busy}><p className="body-copy">{description}</p><ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" data-dialog-autofocus={!focusConfirm || undefined} disabled={busy} onClick={onClose}>Cancel</Button><Button variant={variant} data-dialog-autofocus={focusConfirm || undefined} disabled={busy} aria-busy={busy || undefined} onKeyDown={event => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); }} onClick={async () => {
    if (active.current) return;
    active.current = true; setError(''); setBusy(true);
    const endLoading = beginLoading();
    try { await onConfirm(); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not complete this action. Please try again.'); } finally { endLoading(); active.current = false; setBusy(false); }
  }}>{busy ? 'Working…' : confirm}</Button></div></Modal>;
}
let notify: (message: string) => void = () => undefined;
export const toast = (message: string) => notify(message);
export function Toaster() {
  const [messages, setMessages] = useState<{ id: number; message: string }[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    notify = message => {
      const id = Date.now() + Math.random();
      setMessages(existing => [...existing.slice(-2), { id, message }]);
      const timer = setTimeout(() => { setMessages(existing => existing.filter(m => m.id !== id)); timers.delete(timer); }, 4500);
      timers.add(timer);
    };
    return () => { timers.forEach(clearTimeout); notify = () => undefined; };
  }, []);
  return <div className="toast-stack" aria-live="polite">{messages.map(m => <div className="toast" key={m.id}><span><Check size={15} /></span>{m.message}<button aria-label="Dismiss notification" onClick={() => setMessages(existing => existing.filter(x => x.id !== m.id))}><X size={15} /></button></div>)}</div>;
}
export function useFormAction(onSuccess?: () => void) {
  const [error, setError] = useState('');
  const clearError = useCallback(() => setError(''), []);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const run = async (action: () => void | Promise<void>, event?: FormEvent) => {
    event?.preventDefault();
    if (active.current) return;
    active.current = true; setError(''); setBusy(true);
    try { await action(); if (onSuccess) leaveAfterSave(onSuccess); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); } finally { active.current = false; setBusy(false); }
  };
  return { error, busy, run, clearError };
}
export function DateFields({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  return <div className="date-fields"><Field label="From"><input aria-label="From date" type="date" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })} max={value.to || undefined} /></Field><span>—</span><Field label="To"><input aria-label="To date" type="date" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })} min={value.from || undefined} /></Field></div>;
}
export function ProductArt({ category = 'Frames', index = 0 }: { category?: Category; index?: number }) {
  return <span className={`product-art art-${index % 4}`} aria-hidden="true">{category === 'Frames' || category === 'Sunglasses' ? <svg viewBox="0 0 100 60"><g fill={category === 'Sunglasses' ? 'currentColor' : 'none'} fillOpacity=".17" stroke="currentColor" strokeWidth="3"><path d="M12 22 5 17M88 22l7-5M43 25q7-5 14 0" /><rect x="11" y="17" width="33" height="27" rx={index % 2 ? 12 : 6} transform="rotate(5 27 30)" /><rect x="56" y="17" width="33" height="27" rx={index % 2 ? 12 : 6} transform="rotate(-5 73 30)" /></g></svg> : category === 'Lenses' || category === 'Contact Lenses' ? <svg viewBox="0 0 100 60"><g fill="currentColor" fillOpacity=".06" stroke="currentColor" strokeWidth="1.5"><ellipse cx="39" cy="30" rx="21" ry="23" /><ellipse cx="61" cy="30" rx="21" ry="23" /><path d="M28 21q4-7 10-7M63 43q8-2 10-9" fill="none" /></g></svg> : <svg viewBox="0 0 100 60"><rect x="25" y="17" width="50" height="29" rx="12" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="2" /><path d="M25 30h50" stroke="currentColor" strokeWidth="1.5" /></svg>}</span>;
}
export function TotalsList({ subtotal, discount, tax, total, paid, balance, taxLabel = 'Tax' }: { subtotal: number; discount: number; tax: number; total: number; paid?: number; balance?: number; taxLabel?: string }) {
  return <div className="totals-list"><div><span>Subtotal</span><span>{money(subtotal)}</span></div><div><span>Discount</span><span>− {money(discount)}</span></div>{tax > 0 && <div><span>{taxLabel}</span><span>{money(tax)}</span></div>}<div className="grand-total"><span>Grand total</span><strong>{money(total)}</strong></div>{paid !== undefined && <div><span>Amount paid</span><span>{money(paid)}</span></div>}{balance !== undefined && <div className="balance-total"><span>Balance due</span><strong>{money(balance)}</strong></div>}</div>;
}
export function ExportButton({ onClick, busy = false, children = 'Export' }: { onClick: () => void; busy?: boolean; children?: ReactNode }) { return <Button variant="secondary" onClick={onClick} disabled={busy} aria-busy={busy || undefined}><ArrowDownToLine size={16} />{busy ? 'Preparing…' : children}</Button>; }
export function ArrowLink({ children, onClick }: { children: ReactNode; onClick: () => void }) { return <button className="text-link" onClick={onClick}>{children}<ChevronRight size={15} /></button>; }
