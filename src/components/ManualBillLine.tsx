import { useState } from 'react';
import type { BillItem } from '../types';
import { uid } from '../utils/format';
import { moveBillingFocus } from '../services/billingFocus';
import { useLensSuggestions } from '../services/lensSuggestions';
import type { BillingEntryMode } from './BillingEntryTabs';
import BillingDropdown from './BillingDropdown';
import { Button, Field, NumberInput } from './ui';

type Kind = Exclude<BillingEntryMode, 'sku'>;
const blank = (kind: Kind) => ({ name: '', price: kind === 'lens' ? 0 : Number.NaN, notes: '' });
export default function ManualBillLine({ kind, open, onDirtyChange, onAdd }: { kind: Kind; open: boolean; onDirtyChange: (dirty: boolean, firstPending?: Kind) => void; onAdd: (item: BillItem) => void }) {
  const [entries, setEntries] = useState({ frame: blank('frame'), lens: blank('lens'), service: blank('service') });
  const suggestions = useLensSuggestions();
  const value = entries[kind];
  const update = (next: typeof entries) => {
    setEntries(next);
    const pending = (Object.keys(next) as Kind[]).find(key => {
      const entry = next[key]; return !!entry.name || !!entry.notes || (key === 'lens' ? entry.price !== 0 : Number.isFinite(entry.price));
    });
    onDirtyChange(!!pending, pending);
  };
  const set = (change: Partial<typeof value>) => update({ ...entries, [kind]: { ...value, ...change } });
  const label = kind === 'frame' ? 'Frame' : kind === 'lens' ? 'Lens' : 'Service';
  return <section hidden={!open} className="billing-manual-inline" id="entry-panel-manual" role="tabpanel" aria-labelledby={`entry-tab-${kind}`}>
    <form className="billing-manual-form" onKeyDown={moveBillingFocus} onSubmit={event => {
      event.preventDefault();
      if (!value.name.trim() || !Number.isFinite(value.price) || value.price < 0 || value.price > 1e8) return;
      onAdd({ id: uid(), name: value.name.trim(), sku: kind === 'frame' ? 'UNLISTED' : kind === 'lens' ? 'LENS' : 'SERVICE', kind, quantity: 1, price: value.price, cost: 0, discount: 0, taxRate: 0,
        ...(kind === 'lens' ? { lensCategory: value.name.trim() } : {}), ...(value.notes.trim() ? { notes: value.notes.trim() } : {}) });
      update({ ...entries, [kind]: blank(kind) });
    }}>
      <div className="billing-manual-fields">
        <Field label={kind === 'lens' ? 'Lens category / name *' : `${label} name *`}>
          {kind === 'lens' ? <BillingDropdown data-entry-field data-manual-name aria-label="Lens category / name *" required pattern=".*\S.*" value={value.name} onValueChange={name => set({ name })} maxLength={150} placeholder="Type or choose a lens" options={suggestions.map(name => ({ value: name, label: name }))} />
            : <input data-entry-field data-manual-name required pattern=".*\S.*" value={value.name} onChange={event => set({ name: event.target.value })} placeholder={kind === 'frame' ? 'Frame name or model' : 'Service name'} maxLength={150} />}
        </Field>
        <Field label="Price (₹) *"><NumberInput data-entry-field preserveZeroOnFocus required min={0} max={1e8} step=".01" value={value.price} onValueChange={price => set({ price })} onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
            event.preventDefault(); event.stopPropagation(); if (!event.repeat) event.currentTarget.form?.requestSubmit();
          }
        }} /></Field>
        <Button type="submit">Add {label.toLowerCase()} <kbd>Enter</kbd></Button>
      </div>
      <div className="billing-manual-extras"><details><summary>Notes{value.notes ? ' · added' : ' (optional)'}</summary><Field label="Notes (optional)"><input data-entry-field maxLength={1000} placeholder="Model, colour or service details" value={value.notes} onChange={event => set({ notes: event.target.value })} /></Field></details><Button variant="ghost" onClick={() => update({ ...entries, [kind]: blank(kind) })}>Clear entry</Button></div>
      <p className="billing-entry-destination">{kind === 'lens' ? 'Goes to Orders for supplier work.' : 'Bill only · does not create a supplier order.'}</p>
    </form>
  </section>;
}
