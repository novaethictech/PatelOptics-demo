import SavedSuggestionPicker from './SavedSuggestionPicker';
import { removeStaffSuggestion, savedStaffNames } from '../services/staffSuggestions';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import BillingDropdown from './BillingDropdown';
import { Button, ErrorMessage, Field, Modal, toast, useFormAction } from './ui';
import { updateDatabase, useDatabase } from '../store';

function PersonStaffPicker({ value, onChange, label, required = true, autoFocus = false }: { value: string; onChange: (name: string) => void; label: 'Book by' | 'Order by' | 'Brand type' | 'Frame type'; required?: boolean; autoFocus?: boolean }) {
  const db = useDatabase(), input = useRef<HTMLInputElement>(null);
  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false), [name, setName] = useState('');
  const { error, busy, run } = useFormAction();
  const isPerson = label === 'Book by' || label === 'Order by';
  const setting = label === 'Brand type' ? 'orderBrands' : 'orderFrameTypes';
  const names = [...new Set(isPerson ? savedStaffNames(db.settings) : [...(db.settings[setting] || []), ...db.invoices.flatMap(bill => [bill.order, ...Object.values(bill.frameOrders || {})].map(order => label === 'Brand type' ? order?.brandType : order?.frameType)), ...(label === 'Brand type' ? db.products.map(product => product.brand) : [])].filter((text): text is string => !!text?.trim()))];
  return <><BillingDropdown ref={input} data-entry-field data-dialog-autofocus={autoFocus || undefined} aria-label={label} required={required} pattern={required ? '.*\\S.*' : undefined} maxLength={isPerson ? 100 : 150} value={value} onValueChange={onChange} onFocus={event => event.currentTarget.select()}
    options={[...names.map(text => ({ value: text, label: text })), { value: '__add_person__', label: isPerson ? '+ Add person' : `+ Add ${label.toLowerCase()}`, detail: 'Save a suggestion for future entries', icon: <Plus size={16} />, action: () => { setName(names.includes(value) ? '' : value); setAdding(true); } }, ...(isPerson ? [{ value: '__manage_people__', label: 'Manage saved names', detail: 'Remove an incorrect suggestion', icon: <Settings2 size={16} />, action: () => setManaging(true) }] : [])]} />
    {managing && createPortal(<Modal title="Manage saved names" subtitle="Used by Book by and Order by on all devices." onClose={() => setManaging(false)} busy={busy}>
      <p className="form-note">Removing a suggestion keeps names on existing bills and orders unchanged. You can still type a temporary name.</p>
      <div className="staff-suggestion-list">{savedStaffNames(db.settings).map(person => <div key={person}><strong>{person}</strong>{person === 'Asha Demo' ? <small>Default</small> : <Button variant="ghost" disabled={busy} aria-label={`Remove ${person}`} onClick={() => void run(async () => { await updateDatabase(current => removeStaffSuggestion(current, person)); toast('Saved name removed.'); })}><Trash2 size={15} />Remove</Button>}</div>)}</div>
      <ErrorMessage message={error} /><div className="form-actions"><Button onClick={() => { setManaging(false); requestAnimationFrame(() => input.current?.focus()); }}>Done</Button></div>
    </Modal>, document.body)}
    {adding && createPortal(<Modal title={isPerson ? 'Add person' : `Add ${label.toLowerCase()}`} subtitle="Saved suggestions are available on all devices." onClose={() => setAdding(false)} busy={busy} dirty={!!name}>
      <form onKeyDown={event => event.stopPropagation()} onSubmit={event => { event.stopPropagation(); void run(async () => {
        const clean = name.trim();
        if (!clean) throw new Error('Enter a name.');
        await updateDatabase(current => {
          if (!isPerson) { current.settings[setting] = [...new Set([...(current.settings[setting] || []), clean])]; return; }
          current.settings.bookingStaff = [...new Set(['Asha Demo', ...(current.settings.bookingStaff || []), clean])];
          current.settings.orderStaff = [...new Set(['Asha Demo', ...(current.settings.orderStaff || []), clean])];
        });
        onChange(clean); setAdding(false); toast('Suggestion added.'); requestAnimationFrame(() => input.current?.focus());
      }, event); }}>
        <Field label="Name *"><input data-dialog-autofocus required pattern=".*\S.*" maxLength={100} value={name} onChange={event => setName(event.target.value)} /></Field>
        <ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" data-dismiss disabled={busy}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add & select'}</Button></div>
      </form>
    </Modal>, document.body)}
  </>;
}

export default function StaffPicker(props: { value: string; onChange: (name: string) => void; label: 'Book by' | 'Order by' | 'Brand type' | 'Frame type'; required?: boolean; autoFocus?: boolean }) {
 return props.label === 'Brand type' || props.label === 'Frame type' ? <SavedSuggestionPicker {...props} group={props.label === 'Brand type' ? 'brand' : 'frame'} /> : <PersonStaffPicker {...props} />;
}
