import { useState } from 'react';
import { useDatabase } from '../store';
import { dueFor } from '../services/calculations';
import { paymentAccountId } from '../services/customerAccounts';
import { paymentReminderMessage } from '../services/messageTemplates';
import DemoMessagePreview from './DemoMessagePreview';
import { Button, Field, Modal } from './ui';

export default function PaymentReminder({ invoiceIds, customerId, onClose }: { invoiceIds: string[]; customerId?: string; onClose: () => void }) {
  const db = useDatabase();
  const eligible = db.invoices.filter(bill => invoiceIds.includes(bill.id) && bill.status === 'final' && dueFor(db, bill) > 0);
  const people = db.customers.filter(person => person.id === customerId || eligible.some(bill => bill.customerId === person.id || paymentAccountId(bill) === person.id));
  const [recipientId, setRecipientId] = useState(customerId || people[0]?.id || '');
  const [preview, setPreview] = useState(false);
  const person = people.find(row => row.id === recipientId);
  const bills = eligible.filter(bill => bill.customerId === recipientId || paymentAccountId(bill) === recipientId);
  if (preview) return <DemoMessagePreview title="Sample payment reminder" recipient={`${person?.name || 'Demo customer'} · ${person?.phone || '0000000000'}`} message={paymentReminderMessage(db, person?.name || 'Demo customer', bills)} onClose={onClose} />;
  return <Modal title="Sample payment reminder" subtitle="Choose a fictional customer to preview the reminder" onClose={onClose}><Field label="Sample customer"><select value={recipientId} onChange={event => setRecipientId(event.target.value)}>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field><p className="demo-message-note">Message previews use fictional data. Messaging is disabled.</p><div className="form-actions"><Button variant="secondary" onClick={onClose}>Close</Button><Button disabled={!bills.length} onClick={() => setPreview(true)}>Preview reminder</Button></div></Modal>;
}
