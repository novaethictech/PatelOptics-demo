import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Invoice } from '../types';
import { updateDatabase, useDatabase } from '../store';
import { hardDeleteBillTransaction } from '../services/hardDeleteBill';
import { Button, ErrorMessage, Field, Modal, toast, useFormAction } from './ui';
import { leaveAfterSave } from './UnsavedWork';

export default function HardDeleteBill({ invoice, editing }: { invoice: Invoice; editing: boolean }) {
  const [open, setOpen] = useState(false);
  if (!editing) return null;
  return <section className="hard-delete-bill"><div><strong>Permanently delete this bill</strong><p>Remove the bill, its payments, orders and saved bill versions.</p></div><Button variant="danger" onClick={() => setOpen(true)}><Trash2 size={16} />Hard delete bill</Button>{open && <DeleteDialog invoice={invoice} close={() => setOpen(false)} />}</section>;
}
function DeleteDialog({ invoice, close }: { invoice: Invoice; close: () => void }) {
  const db = useDatabase(), navigate = useNavigate();
  const [expected] = useState(() => structuredClone(db.invoices.find(row => row.id === invoice.id)!));
  const [payments] = useState(() => structuredClone(db.payments.filter(row => row.invoiceId === invoice.id)));
  const [confirmation, setConfirmation] = useState('');
  const { error, busy, run } = useFormAction();
  return <Modal title="Permanently delete bill?" subtitle={`${expected.number} · ${expected.customerName}`} onClose={close} busy={busy}>
    <p>The saved bill, items, lens orders, payment entries and bill change history will be removed. Inventory frames return to stock; remaining-payment totals update. The customer profile and eye tests stay saved.</p>
    <p className="form-note">Unsaved edits on this screen will be discarded. This removes payment records; it does not send a refund. This changes only the demo data in this browser. Downloaded sample files remain available.</p>
    <form onSubmit={event => run(async () => { await updateDatabase(current => hardDeleteBillTransaction(current, expected, payments, confirmation)); toast('Bill permanently removed. Stock and account totals updated.'); leaveAfterSave(() => navigate('/billing')); }, event)}>
      <Field label="Type Delete to confirm"><input data-dialog-autofocus autoComplete="off" spellCheck={false} value={confirmation} onChange={event => setConfirmation(event.target.value)} /></Field>
      <ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" disabled={busy} onClick={close}>Keep bill</Button><Button variant="danger" type="submit" disabled={busy || confirmation !== 'Delete'}>{busy ? 'Deleting…' : 'Permanently delete bill'}</Button></div>
    </form>
  </Modal>;
}