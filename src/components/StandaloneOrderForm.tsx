import { useRef, useState } from 'react';
import type { CountryCode } from 'libphonenumber-js';
import { Plus, Trash2 } from 'lucide-react';
import type { BillItem, Customer, Invoice } from '../types';
import { useDatabase } from '../store';
import { saveStandaloneOrder } from '../services/standaloneOrders';
import { moveBillingFocus } from '../services/billingFocus';
import { money, now, uid } from '../utils/format';
import { Button, ErrorMessage, Field, IconButton, Modal, NumberInput, toast, useFormAction } from './ui';
import BillingDropdown from './BillingDropdown';
import CountryPhone from './CountryPhone';
import { leaveAfterSave } from './UnsavedWork';

export default function StandaloneOrderForm({ order, onClose, onSaved }: { order?: Invoice; onClose: () => void; onSaved: (order: Invoice) => void }) {
  const db = useDatabase();
  const [expected] = useState(() => order ? structuredClone(order) : undefined);
  const initialCustomer = db.customers.find(row => row.id === order?.customerId);
  const [customer, setCustomer] = useState<Customer>(() => initialCustomer ? structuredClone(initialCustomer) : { id: uid(), name: '', phone: '', email: '', notes: '', countryCode: 'IN', createdAt: now(), city: '' });
  const [selectedId, setSelectedId] = useState(initialCustomer?.id || ''), [name, setName] = useState(initialCustomer?.name || '');
  const [items, setItems] = useState<BillItem[]>(() => structuredClone(order?.items || []));
  const [deliveryDate, setDeliveryDate] = useState(order?.deliveryDate || ''), [notes, setNotes] = useState(order?.notes || '');
  const [kind, setKind] = useState('frame-lens'), [frameName, setFrameName] = useState(''), [lensName, setLensName] = useState('');
  const [quantity, setQuantity] = useState(1), [framePrice, setFramePrice] = useState(0), [lensPrice, setLensPrice] = useState(0), [itemError, setItemError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null), addRef = useRef<HTMLButtonElement>(null);
  const initial = useRef(JSON.stringify({ name, items, deliveryDate, notes, customer }));
  const dirty = JSON.stringify({ name, items, deliveryDate, notes, customer }) !== initial.current;
  const { busy, error, run } = useFormAction();
  const pendingItem = !!(frameName.trim() || lensName.trim());
  const addItem = () => {
    setItemError('');
    if (kind !== 'lens' && !frameName.trim() || kind !== 'frame' && !lensName.trim()) { setItemError('Enter the frame / lens description.'); return; }
    if (!Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(framePrice) || framePrice < 0 || !Number.isFinite(lensPrice) || lensPrice < 0) { setItemError('Use a whole quantity and a valid estimated price.'); return; }
    const frameId = uid();
    const line = (type: 'frame' | 'lens', text: string, price: number): BillItem => ({ id: type === 'frame' ? frameId : uid(), kind: type, name: text.trim(), sku: type === 'frame' ? 'UNLISTED' : 'LENS', quantity, price, cost: 0, discount: 0, taxRate: 0 });
    const next: BillItem[] = [];
    if (kind !== 'lens') next.push(line('frame', frameName, framePrice));
    if (kind !== 'frame') next.push({ ...line('lens', lensName, lensPrice), ...(kind === 'frame-lens' ? { parentFrameId: frameId } : {}) });
    setItems(old => [...old, ...next]); setFrameName(''); setLensName(''); setFramePrice(0); setLensPrice(0); setQuantity(1);
    requestAnimationFrame(() => nameRef.current?.focus());
  };
  return <Modal title={order ? 'Edit order items' : 'New supplier order'} subtitle="Save an order now. Create its bill whenever you are ready." onClose={onClose} wide busy={busy} dirty={dirty || pendingItem}>
    <form className="standalone-order-form" data-entry-focus-submit onKeyDown={moveBillingFocus} onSubmit={event => run(async () => {
      if (pendingItem) throw new Error('Add the item you are typing before saving the order.');
      const person = selectedId ? db.customers.find(row => row.id === selectedId)! : { ...customer, name: name.trim() };
      if (!person) throw new Error('This customer is unavailable. Select the customer again.');
      const saved = await saveStandaloneOrder({ customer: person, existingCustomer: !!selectedId, items, deliveryDate, notes }, expected);
      toast('Supplier order saved.'); leaveAfterSave(() => onSaved(saved));
    }, event)}>
      {order && <p className="form-note">Changed items return to Pending for supplier review. Existing supplier details are retained.</p>}
      <div className="standalone-customer-grid"><Field label="Customer name *"><BillingDropdown data-dialog-autofocus data-entry-field required aria-label="Order customer" maxLength={150} value={name} onValueChange={text => { setName(text); if (selectedId) { setSelectedId(''); setCustomer({ id: uid(), name: text, phone: '', email: '', notes: '', createdAt: now(), countryCode: 'IN', city: '' }); } }} options={db.customers.map(row => ({ value: row.id, label: row.name, detail: [row.phone, row.city].filter(Boolean).join(' · '), search: row.phone }))} onChoose={option => { const chosen = db.customers.find(row => row.id === option.value); if (chosen) { setSelectedId(chosen.id); setCustomer(structuredClone(chosen)); setName(chosen.name); } }} emptyText="New customer: use this name and add an optional mobile number." /></Field>
        {selectedId ? <Field label="Mobile number (optional)"><input value={customer.phone} readOnly /></Field> : <CountryPhone phone={customer.phone} country={(customer.countryCode || 'IN') as CountryCode} onCountry={countryCode => setCustomer(old => ({ ...old, countryCode }))} onPhone={phone => setCustomer(old => ({ ...old, phone }))} />}
        <Field label="City (optional)"><input data-entry-field maxLength={150} readOnly={!!selectedId} value={customer.city || ''} onChange={event => setCustomer(old => ({ ...old, city: event.target.value }))} /></Field>
      </div>
      <section className="standalone-entry"><div className="settlement-heading"><strong>Order items</strong><span>Estimated prices are optional. Stock is updated only when billed.</span></div>
        <Field label="Item type"><select data-entry-field value={kind} onChange={event => { setKind(event.target.value); setFrameName(''); setLensName(''); setFramePrice(0); setLensPrice(0); }}><option value="frame-lens">Frame + lens</option><option value="lens">Only lens</option><option value="frame">Only frame</option></select></Field>
        <div className="standalone-item-grid">
          {kind !== 'lens' && <><Field label="Frame description"><input ref={nameRef} data-entry-field maxLength={150} value={frameName} onChange={event => setFrameName(event.target.value)} /></Field><Field label="Estimated frame price (₹)"><NumberInput data-entry-field min="0" value={framePrice} onValueChange={setFramePrice} /></Field></>}
          {kind !== 'frame' && <><Field label="Lens description"><input ref={kind === 'lens' ? nameRef : undefined} data-entry-field maxLength={150} value={lensName} onChange={event => setLensName(event.target.value)} /></Field><Field label="Estimated lens price (₹)"><NumberInput data-entry-field min="0" value={lensPrice} onValueChange={setLensPrice} /></Field></>}
          <Field label="Quantity"><NumberInput data-entry-field min="1" step="1" value={quantity} onValueChange={setQuantity} onKeyDown={event => { if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); addRef.current?.focus(); } }} /></Field>
          <button type="button" className="btn btn-secondary" ref={addRef} onClick={addItem}><Plus size={15} />Add order item</button>
        </div><ErrorMessage message={itemError} />
      </section>
      {!!items.length && <section className="standalone-items" aria-label="Added order items">{items.filter(item => !item.parentFrameId).map(item => <article key={item.id}><div><strong>{item.name}</strong><span>{item.quantity} × {money(item.price)}{items.filter(lens => lens.parentFrameId === item.id).map(lens => ` + ${lens.name} (${money(lens.price)})`).join('')}</span></div><IconButton label={`Remove order item ${item.name}`} onClick={() => setItems(old => old.filter(row => row.id !== item.id && row.parentFrameId !== item.id))}><Trash2 size={16} /></IconButton></article>)}</section>}
      <div className="standalone-customer-grid"><Field label="Expected delivery (optional)"><input data-entry-field type="date" value={deliveryDate} onChange={event => setDeliveryDate(event.target.value)} /></Field><Field label="Order notes (optional)"><input data-entry-field maxLength={1000} value={notes} onChange={event => setNotes(event.target.value)} /></Field></div>
      <ErrorMessage message={error} />
      <div className="order-form-footer"><small>Enter · next field / action · Arrow keys · move</small><div><Button variant="secondary" data-dismiss disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !items.length}>{busy ? 'Saving…' : 'Save order'}</Button></div></div>
    </form>
  </Modal>;
}
