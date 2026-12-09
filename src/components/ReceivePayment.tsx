import { paymentOptions, paymentChoice, paymentLabel } from '../services/paymentOptions';
import { useState } from 'react';
import { Check, Wallet } from 'lucide-react';
import { useDatabase } from '../store';
import type { PaymentMethod } from '../types';
import { paidFor } from '../services/calculations';
import { discountedBill, settlePayment, type PaymentSettlement } from '../services/paymentSettlement';
import { orderStatus } from '../services/orders';
import { moveBillingFocus } from '../services/billingFocus';
import { money, round } from '../utils/format';
import BillingChoices from './BillingChoices';
import { Button, Confirm, ErrorMessage, Field, Modal, NumberInput, toast } from './ui';

/** One atomic handover: discount, payment/refund and optional delivery. */
export default function ReceivePayment({ invoiceId, onClose, onSaved, delivery = false }: { invoiceId: string; onClose: () => void; onSaved?: () => void; delivery?: boolean }) {
  const db = useDatabase();
  const [expected] = useState(() => structuredClone(db.invoices.find(row => row.id === invoiceId && row.status === 'final')));
  const [expectedPayments] = useState(() => structuredClone(db.payments.filter(row => row.invoiceId === invoiceId)));
  const received = expected ? paidFor({ ...db, payments: expectedPayments }, invoiceId) : 0;
  const initialDue = Math.max(0, round((expected?.totals.total || 0) - received));
  const [amount, setAmount] = useState(initialDue), [autoAmount, setAutoAmount] = useState(true);
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount'), [discountValue, setDiscountValue] = useState(0);
  const [reason, setReason] = useState('Delivery discount'), [refundConfirmed, setRefundConfirmed] = useState(false);
  const [deliver, setDeliver] = useState(delivery);
  const [method, setMethod] = useState<PaymentMethod>(() => {
    const last = expectedPayments.filter(row => !row.voidedAt && row.kind !== 'refund').sort((a, b) => b.date.localeCompare(a.date))[0]?.method || expected?.method || db.settings.paymentMethod;
    return paymentChoice(last);
  });
  const [confirmation, setConfirmation] = useState<PaymentSettlement | null>(null), [error, setError] = useState('');
  let revised = expected, discountError = '';
  try { if (expected) revised = discountedBill(expected, discountMode, discountValue); }
  catch (failure) { discountError = failure instanceof Error ? failure.message : 'Check the discount.'; }
  const remaining = Math.max(0, round((revised?.totals.total || 0) - received)), refund = Math.max(0, round(received - (revised?.totals.total || 0)));
  const actualAmount = refund > 0 ? 0 : autoAmount ? remaining : amount;
  const canDeliver = expected && !expected.orderCancelledAt && orderStatus(expected) === 'arrived';
  const submit = (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (!expected || discountError) { setError(discountError || 'This bill is unavailable.'); return; }
    if (!Number.isFinite(actualAmount) || actualAmount < 0 || actualAmount > remaining || round(actualAmount) !== actualAmount) { setError('Enter an amount within the revised remaining payment.'); return; }
    if (!refundConfirmed && refund > 0) { setError('Confirm the refund before continuing.'); return; }
    if (!(actualAmount > 0 || discountValue > 0 || deliver)) { setError('Enter a payment or additional discount.'); return; }
    if (discountValue > 0 && (reason.trim().length < 3 || reason.trim().length > 500)) { setError('Enter a discount reason of 3–500 characters.'); return; }
    setConfirmation({ expected, expectedPayments, amount: actualAmount, method, discountMode, discountValue, reason, deliver, refundConfirmed });
  };
  if (delivery && expected && initialDue === 0) return <Confirm title="Confirm delivery" focusConfirm variant="primary" description={expected.customerName + " · Bill " + expected.number + ". Paid in full. Mark this order Delivered?"} confirm="Confirm delivery" onClose={onClose} onConfirm={async () => {
    await settlePayment({ expected, expectedPayments, amount: 0, method, discountMode: 'amount', discountValue: 0, reason: '', deliver: true, refundConfirmed: false });
    toast('Order delivered.'); onSaved?.(); onClose();
  }} />;
  const dirty = discountValue > 0 || !autoAmount || deliver !== delivery;
  return <Modal title={delivery ? 'Complete delivery' : 'Receive payment'} subtitle={expected ? `${expected.customerName} · Bill ${expected.number}` : 'Bill unavailable'} onClose={onClose} dirty={dirty}>
    {!expected || !revised ? <p>This bill is no longer available.</p> : <form className="receive-payment-form" data-entry-focus-submit onKeyDown={event => { if (event.key === 'Enter' && event.repeat) { event.preventDefault(); return; } moveBillingFocus(event); }} onSubmit={submit}>
      <div className="receive-payment-summary"><div><span>Bill total</span><strong>{money(expected.totals.total)}</strong></div><div><span>Already received</span><strong>{money(received)}</strong></div><div className="receive-payment-due"><span><Wallet size={15} />Balance due</span><strong>{money(remaining)}</strong></div></div>
      <section className="settlement-discount"><div className="settlement-heading"><strong>Additional discount</strong><span>Before GST</span></div><div className="settlement-discount-fields"><Field label={discountMode === 'amount' ? 'Additional discount (₹)' : 'Additional discount (%)'}><NumberInput data-entry-field data-settlement-discount data-entry-next={'[data-billing-choice="method"] input:checked'} min="0" step=".01" value={discountValue} onValueChange={value => { setDiscountValue(value); setRefundConfirmed(false); }} /></Field><Field label="Discount type"><select data-entry-field value={discountMode} onChange={event => { setDiscountMode(event.target.value as 'amount' | 'percent'); setDiscountValue(0); setRefundConfirmed(false); }}><option value="amount">Amount (₹)</option><option value="percent">Percentage (%)</option></select></Field></div>{discountValue > 0 && <><div className="receive-payment-after">Revised bill total <strong>{money(revised.totals.total)}</strong></div><Field label="Discount reason"><input data-entry-field maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></Field></>}</section>
      {expected.accountCustomerId && expected.accountCustomerId !== expected.customerId && <p className="receive-payment-account">Account: <strong>{expected.accountCustomerName}</strong> · Recorded once against this bill.</p>}
      {refund > 0 ? <label className="settlement-refund"><input type="checkbox" checked={refundConfirmed} onChange={event => setRefundConfirmed(event.target.checked)} /><span>Record a refund of <strong>{money(refund)}</strong>. Payment has already been received above the revised total.</span></label> : <Field label="Amount received (₹)"><NumberInput data-dialog-autofocus data-entry-field data-entry-up="[data-settlement-discount]" required preserveZeroOnFocus min="0" max={remaining} step=".01" value={actualAmount} onValueChange={value => { setAutoAmount(false); setAmount(value); }} /></Field>}
      <BillingChoices label={refund ? 'Refund method' : 'Payment method'} value={method} onChange={setMethod} options={paymentOptions} />
      {canDeliver && <label className="settlement-deliver"><input type="checkbox" checked={deliver} onChange={event => setDeliver(event.target.checked)} /><span>Mark this order Delivered with this payment</span></label>}
      <p className="receive-payment-after" role="status">Remaining after payment <strong>{money(Math.max(0, round(remaining - (Number.isFinite(actualAmount) ? actualAmount : 0))))}</strong></p>
      {initialDue === 0 && discountValue === 0 && <p className="inline-title"><Check size={16} />Paid in full. You can still apply an additional discount.</p>}
      <ErrorMessage message={error || discountError} />
      <div className="form-actions"><Button variant="secondary" data-dismiss>Cancel</Button><Button type="submit">{deliver ? 'Save payment & mark delivered' : refund ? 'Save discount & refund' : 'Save payment'}</Button></div>
    </form>}
    {confirmation && <Confirm title="Confirm payment" focusConfirm variant="primary" description={`${expected!.customerName} · Bill ${expected!.number}. ${refund ? `Refund ${money(refund)}` : `Receive ${money(confirmation.amount)}`} via ${paymentLabel(confirmation.method)}.${confirmation.discountValue > 0 ? ` Revised total ${money(revised!.totals.total)}.` : ''}${confirmation.deliver ? ' Also mark the order Delivered.' : ''} Confirm to save.`} confirm="Confirm payment" onClose={() => setConfirmation(null)} onConfirm={async () => { await settlePayment(confirmation); toast(confirmation.deliver ? 'Payment saved. Order delivered.' : 'Payment and balance updated.'); onSaved?.(); onClose(); }} />}
  </Modal>;
}
