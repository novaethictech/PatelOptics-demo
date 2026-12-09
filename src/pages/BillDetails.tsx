import { paymentOptions, paymentChoice } from '../services/paymentOptions';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CircleCheck, CreditCard, MessageCircle, Plus, Printer, Pencil } from 'lucide-react';
import { useDatabase } from '../store';
import { type Payment, type PaymentMethod } from '../types';
import { dueFor, paidFor, paymentStatus } from '../services/calculations';
import { correctPayment } from '../services/business';
import { dateLabel, money, timeLabel } from '../utils/format';
import { NumberInput, Button, Card, Empty, ErrorMessage, Field, Modal, PageHeader, SectionHeader, Status, toast, useFormAction } from '../components/ui';
import InvoiceDocument from '../components/InvoiceDocument';
import WhatsAppBill from '../components/WhatsAppBill';
import PaymentReminder from '../components/PaymentReminder';
import BillHistoryButton from '../components/BillHistoryButton';
import ReceivePayment from '../components/ReceivePayment';

export default function BillDetails() {
  const db = useDatabase();
  const { id } = useParams();
  const navigate = useNavigate();
  const invoice = db.invoices.find(i => i.id === id);
  const [correction, setCorrection] = useState<Payment | null>(null);
  const [payment, setPayment] = useState(false), [reminder, setReminder] = useState(false);
  if (!invoice) return <Empty title="Invoice not found" description="Return to billing to find your saved records." action={<Button onClick={() => navigate('/billing')}>View bills</Button>} />;
  if (invoice.orderOnly) return <Empty title="This is an unbilled order" description="Open the supplier order to create its bill." action={<Button onClick={() => navigate('/customers/orders?bill=' + invoice.id)}>View order</Button>} />;
  if (invoice.status === 'draft') return <Empty title="This bill is a draft" description="Continue editing to issue the invoice." action={<Button onClick={() => navigate(`/billing/new?draft=${invoice.id}`)}>Continue draft</Button>} />;
  const due = dueFor(db, invoice);
  return <div className="page"><div className="billing-history-toolbar"><BillHistoryButton /></div><PageHeader title={invoice.number} description={`Created for ${invoice.customerName} · ${dateLabel(invoice.finalizedAt || invoice.createdAt)}`} action={<><Button variant="secondary" onClick={() => navigate(`/billing/new?edit=${invoice.id}`)}><Pencil size={16} />Edit bill</Button><Status status={paymentStatus(db, invoice)} /><WhatsAppBill key={invoice.id} invoice={invoice} db={db} /><Button variant="secondary" onClick={() => navigate(`/print/invoice/${invoice.id}`)}><Printer size={16} />Print / save PDF</Button>{due > 0 && <Button variant="secondary" onClick={() => setReminder(true)}><MessageCircle size={16} />Remind payment</Button>}{<Button onClick={() => setPayment(true)}><Plus size={16} />{due > 0 ? 'Record payment' : 'Payment / discount'}</Button>}</>} />{invoice.numberPending && <p className="alert alert-amber">This sample bill is saved locally in this browser.</p>}<div className="invoice-detail-grid"><Card><InvoiceDocument invoice={invoice} db={db} /></Card><aside><Card tone="supporting"><SectionHeader title="Payment history" subtitle="Every payment, recorded." /><div className="payment-summary"><div><span>Invoice total</span><strong>{money(invoice.totals.total)}</strong></div><div><span>Received</span><strong className="text-green">{money(paidFor(db, invoice.id))}</strong></div><div><span>Remaining</span><strong>{money(due)}</strong></div></div>{db.payments.filter(p => p.invoiceId === invoice.id).sort((a, b) => b.date.localeCompare(a.date)).map(p => <div className="payment-record" key={p.id}><span className="record-icon"><CreditCard size={18} /></span><div><strong>{p.kind === 'refund' ? '−' : ''}{money(p.amount)} <small>via {p.method} · {p.voidedAt ? 'Corrected / void' : p.kind === 'refund' ? 'Refund' : 'Received'}</small></strong><small>{dateLabel(p.date)} · {timeLabel(p.date)}</small>{p.voidReason && <small>{p.voidReason}</small>}{!p.voidedAt && <button className="text-link" onClick={() => setCorrection(structuredClone(p))}>Correct entry</button>}</div></div>)}{!db.payments.some(p => p.invoiceId === invoice.id) && <p className="padding muted">No payments received yet.</p>}<div className="card-bottom">{due > 0 ? <button className="text-link" onClick={() => setPayment(true)}><Plus size={15} />Record a payment</button> : <span className="text-green inline-title"><CircleCheck size={16} />Paid in full. All clear.</span>}</div></Card>{invoice.customerId && <Button className="full-width margin-top" variant="secondary" onClick={() => navigate(`/customers?customer=${invoice.customerId}`)}>View customer profile</Button>}</aside></div>{!!invoice.revisions?.length && <Card className="margin-top"><SectionHeader title="Bill change history" subtitle="Last 20 versions. Payment history keeps corrected entries and refunds." /><div className="card-content">{[...invoice.revisions].reverse().map(revision => <details key={revision.id}><summary>{dateLabel(revision.at)} · {timeLabel(revision.at)} · {revision.reason}</summary><p>Changed by {revision.by}. Previous bill {revision.previous.number}: {money(revision.previous.totals.total)} · Received then {money(revision.previous.pendingPaid)}</p>{revision.previous.items.map(item => <p key={item.id}>{item.quantity} × {item.name} · {money(item.quantity * item.price)}</p>)}</details>)}</div></Card>}{correction && <CorrectionForm payment={correction} close={() => setCorrection(null)} />}{reminder && <PaymentReminder invoiceIds={[invoice.id]} onClose={() => setReminder(false)} />}{payment && <ReceivePayment key={invoice.id} invoiceId={invoice.id} onClose={() => setPayment(false)} />}</div>;
}
function CorrectionForm({ payment, close }: { payment: Payment; close: () => void }) {
  const [amount, setAmount] = useState(payment.amount), [reason, setReason] = useState('');
  const [method, setMethod] = useState(payment.method);
  const { error, busy, run } = useFormAction(close);
  return <Modal title="Correct payment entry" subtitle="Use this for a recording mistake. For money actually returned, edit the bill and choose Refund." onClose={close} busy={busy}>
    <form onSubmit={event => run(async () => { await correctPayment(payment, amount, method, reason); toast('Payment corrected. Remaining payment updated.'); }, event)}>
      <Field label="Correct amount (₹)" hint="Enter zero to cancel a mistaken entry. The old record remains in history."><NumberInput required min={0} max={1e10} step=".01" value={amount} onValueChange={setAmount} /></Field>
      <Field label="Payment method"><select value={paymentChoice(method)} onChange={event => setMethod(event.target.value as PaymentMethod)}>{paymentOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>
      <Field label="Correction reason *"><input required minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></Field>
      <ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>Save correction</Button></div>
    </form>
  </Modal>;
}