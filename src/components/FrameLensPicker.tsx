import { useEffect, useRef, useState } from 'react';
import { Check, Eye, Minus, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { BillItem } from '../types';
import { uid } from '../utils/format';
import { Button, Field, IconButton, Modal, NumberInput } from './ui';
import { focusBillingField, moveBillingFocus } from '../services/billingFocus';
import BillingDropdown from './BillingDropdown';
import { setLensSuggestions, useLensSuggestions } from '../services/lensSuggestions';

export default function FrameLensPicker({ frame, items, onAdd, onCancel, onRemove, onDirtyChange }: {
  frame: BillItem; items: BillItem[]; onAdd: (lens: BillItem) => void; onCancel: () => void; onRemove: (id: string) => void; onDirtyChange?: (id: string, dirty: boolean) => void;
}) {
  const lenses = items.filter(item => item.kind === 'lens' && item.parentFrameId === frame.id);
  const attached = lenses.reduce((sum, item) => sum + item.quantity, 0);
  const [category, setCategory] = useState(''), [price, setPrice] = useState(0);
  const [extra, setExtra] = useState(() => attached < frame.quantity);
  const [manage, setManage] = useState(false);
  const categoryRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const browseSuggestions = useRef(false);
  useEffect(() => { onDirtyChange?.(frame.id, !!category.trim() || price !== 0); }, [category, price, frame.id, onDirtyChange]);
  const suggestions = useLensSuggestions();
  const ready = attached >= frame.quantity;
  return <div data-lens-frame={frame.id} className={`frame-lens-picker ${ready ? 'lens-ready' : 'lens-pending'} ${extra ? 'lens-open' : 'lens-closed'}`} role="group" aria-label={`Lens selection for ${frame.name}`}>
    <div className="frame-lens-heading"><span><Eye size={18} />Lens details</span><div className="frame-lens-tools"><Button variant="ghost" onClick={() => setManage(true)}><SlidersHorizontal size={14} />Suggestions</Button><small className="frame-lens-status">{ready ? <Check size={14} /> : null}{ready ? 'Added' : 'Optional'} · {attached}/{frame.quantity}</small></div></div>
    {extra && <form className="frame-lens-controls" onKeyDown={moveBillingFocus} onSubmit={event => {
      event.preventDefault();
      if (!category.trim() || !Number.isFinite(price) || price < 0 || price > 1e8) return;
      onAdd({ id: uid(), name: `${category.trim()} lens`, sku: 'LENS', kind: 'lens', parentFrameId: frame.id, lensCategory: category.trim(), quantity: Math.max(1, frame.quantity - attached), price, cost: 0, discount: 0, taxRate: 0 });
      setCategory(''); setPrice(0); setExtra(false);
    }}>
      <div className="field"><span>Lens category * <small className="lens-skip-hint">↓ Skip lens · Alt+↓ suggestions</small></span><BillingDropdown ref={categoryRef} data-entry-field aria-label="Lens category" required pattern=".*\S.*" value={category} onValueChange={value => { browseSuggestions.current = false; setCategory(value); }} onBlur={() => { browseSuggestions.current = false; }} maxLength={100} placeholder="Select or type a lens name" options={suggestions.map(value => ({ value, label: value }))} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowDown' && event.altKey && !event.ctrlKey && !event.metaKey) { browseSuggestions.current = true; return; }
        if (event.key === 'ArrowDown' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !browseSuggestions.current) {
          event.preventDefault(); event.stopPropagation(); focusBillingField(cancelRef.current);
        }
        if (event.key === 'Escape' || event.key === 'Enter') browseSuggestions.current = false;
      }} /></div>
      <Field label="Lens price (₹) *"><NumberInput data-entry-field preserveZeroOnFocus required min={0} max={1e8} step=".01" value={price} onValueChange={setPrice} placeholder="0.00" onKeyDown={event => {
        if (event.key === 'ArrowDown' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); focusBillingField(cancelRef.current); }
      }} /></Field>
      <Button type="submit"><Plus size={16} />Add lens</Button>
    </form>}
    <button ref={cancelRef} type="button" className={`btn btn-ghost lens-add-another ${extra ? 'lens-cancel-action' : ''}`} data-open-lens onKeyDown={event => {
      if (extra && event.key === 'ArrowUp' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); focusBillingField(categoryRef.current); }
    }} onClick={() => {
      if (extra) { setExtra(false); setCategory(''); setPrice(0); onDirtyChange?.(frame.id, false); onCancel(); }
      else { setExtra(true); requestAnimationFrame(() => focusBillingField(categoryRef.current)); }
    }}>{extra ? <Minus size={14} /> : <Plus size={14} />}{extra ? 'Cancel lens' : ready ? 'Add another lens' : 'Add lens (optional)'}</button>
    {!!lenses.length && <div className="frame-lens-removal">{lenses.map(lens => <div key={lens.id}><span>{lens.lensCategory || lens.name}</span><Button variant="ghost" aria-label={`Remove ${lens.name} from ${frame.name}`} title="Enter or Delete to remove this lens" onClick={() => onRemove(lens.id)} onKeyDown={event => {
      if (['Delete', 'Backspace'].includes(event.key) && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); onRemove(lens.id); }
    }}><Trash2 size={14} />Remove lens</Button></div>)}</div>}
    {manage && <LensSuggestions onClose={() => setManage(false)} />}
  </div>;
}

function LensSuggestions({ onClose }: { onClose: () => void }) {
  const suggestions = useLensSuggestions();
  const [name, setName] = useState(''), [message, setMessage] = useState('');
  const save = (next: string[]) => setMessage(setLensSuggestions(next) ? 'Suggestions saved on this browser.' : 'Saved for this session. Browser storage is unavailable.');
  return <Modal title="Lens suggestions" subtitle="Keep only the names you use. You can always type a different lens while billing." onClose={onClose}>
    <form className="lens-suggestion-add" onSubmit={event => { event.preventDefault(); const value = name.trim(); if (!value) return; if (suggestions.some(item => item.toLowerCase() === value.toLowerCase())) { setMessage('This suggestion is already in your list.'); return; } if (suggestions.length >= 100) { setMessage('Remove an unused suggestion before adding another.'); return; } save([...suggestions, value]); setName(''); }}>
      <Field label="New lens suggestion"><input data-dialog-autofocus required value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="e.g. Premium blue cut" /></Field><Button type="submit"><Plus size={16} />Add</Button>
    </form>
    <div className="lens-suggestion-list">{suggestions.map(value => <div key={value}><span>{value}</span><IconButton label={`Remove suggestion ${value}`} onClick={() => save(suggestions.filter(item => item !== value))}><Trash2 size={16} /></IconButton></div>)}{!suggestions.length && <p>No suggestions. Type lens names directly, or add favourites above.</p>}</div>
    <p className="form-note" role="status">{message || 'This preference is saved on this browser. Removing a suggestion does not change any bill.'}</p>
    <div className="form-actions"><Button onClick={onClose}>Done</Button></div>
  </Modal>;
}
