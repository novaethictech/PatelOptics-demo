import AnimatedNumber from '../components/AnimatedNumber';
import { searchableBillReferences } from '../services/billSeries';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Clock3, MessageCircle, Package, Search, Undo2, Truck, Wallet, X, Plus, Trash2, ReceiptText } from 'lucide-react';
import { useDatabase } from '../store';
import type { Invoice, OrderStatus } from '../types';
import { changeOrderStatus, orderStatus, orderStatuses, revertOrderStatus, sortedOrders } from '../services/orders';
import { beginOrderBilling, orderLabel, removeOrder, unbilledOrder } from '../services/standaloneOrders';
import { dateKey, dateLabel, initials, money } from '../utils/format';
import { indexedPayment, paymentIndex } from '../services/paymentIndex';
import { Button, Card, Confirm, Empty, IconButton, PageHeader, toast } from '../components/ui';
import OrderDetails from '../components/OrderDetails';
import { OrderWhatsApp } from '../components/OrderWhatsApp';
import OrderBillItems from '../components/OrderBillItems';
import ReceivePayment from '../components/ReceivePayment';
import StandaloneOrderForm from '../components/StandaloneOrderForm';

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`order-status order-${status}`}><span aria-hidden="true" />{orderStatuses.find(row => row.value === status)?.label || 'Pending'}</span>;
}
type OrderFilter = 'open' | 'all' | 'cancelled' | OrderStatus;
type OrderAction = 'arrived' | 'delivered' | 'back' | 'remove' | 'restore' | 'bill';
export default function Orders() {
  const db = useDatabase(), navigate = useNavigate(), [params, setParams] = useSearchParams();
  const location = useLocation(), searchRef = useRef<HTMLInputElement>(null);
  const focusSearch = location.state?.ordersSearch === true;
  useEffect(() => {
    if (!focusSearch) return;
    const frame = requestAnimationFrame(() => { searchRef.current?.focus({ preventScroll: true }); searchRef.current?.select(); searchRef.current?.scrollIntoView({ block: 'center' }); });
    return () => cancelAnimationFrame(frame);
  }, [focusSearch]);
  const [query, setQuery] = useState(''), [limit, setLimit] = useState(25);
  const [payment, setPayment] = useState<{ id: string; delivery: boolean } | null>(null);
  const [share, setShare] = useState(''), [handover, setHandover] = useState('');
  const [editor, setEditor] = useState<Invoice | 'new' | null>(null);
  const [confirmation, setConfirmation] = useState<{ invoice: Invoice; action: OrderAction } | null>(null);
  const orders = useMemo(() => sortedOrders(db.invoices, true), [db.invoices]);
  const payments = useMemo(() => paymentIndex(db.payments), [db.payments]);
  const billId = params.get('bill'), customerId = params.get('customer'), scoped = !!(billId || customerId);
  const requestedStatus = params.get('status');
  const filter: OrderFilter = requestedStatus && ['open', 'all', 'cancelled', ...orderStatuses.map(row => row.value)].includes(requestedStatus) ? requestedStatus as OrderFilter : scoped ? 'all' : 'open';
  const scopedOrders = useMemo(() => orders.filter(invoice => (!billId || invoice.id === billId) && (!customerId || invoice.customerId === customerId || invoice.accountCustomerId === customerId)), [orders, billId, customerId]);
  const activeOrders = useMemo(() => scopedOrders.filter(invoice => !invoice.orderCancelledAt), [scopedOrders]);
  const counts = useMemo(() => Object.fromEntries(orderStatuses.map(({ value }) => [value, activeOrders.filter(invoice => orderStatus(invoice) === value).length])) as Record<OrderStatus, number>, [activeOrders]);
  const openCount = activeOrders.length - counts.delivered, cancelledCount = scopedOrders.length - activeOrders.length;
  const searchableOrders = useMemo(() => scopedOrders.map(invoice => ({ invoice, search: [invoice.customerName, invoice.customerPhone, invoice.number, invoice.orderReference, invoice.city, invoice.order?.brandType, invoice.order?.left.supplier, invoice.order?.right.supplier, ...searchableBillReferences(invoice), ...Object.values(invoice.frameOrders || {}).flatMap(order => [order.brandType, order.left.supplier, order.right.supplier, order.left.fitterName, order.right.fitterName]), ...invoice.items.map(item => item.name)].filter(Boolean).join('\n').toLowerCase() })), [scopedOrders]);
  const search = query.trim().toLowerCase();
  const filtered = searchableOrders.filter(({ invoice, search: text }) => (filter === 'all' || filter === 'cancelled' ? filter === 'all' || !!invoice.orderCancelledAt : !invoice.orderCancelledAt && (filter === 'open' ? orderStatus(invoice) !== 'delivered' : filter === orderStatus(invoice))) && text.includes(search)).map(row => row.invoice);
  const scopeBill = billId ? db.invoices.find(invoice => invoice.id === billId) : undefined;
  const scopeCustomer = customerId ? db.customers.find(customer => customer.id === customerId) : undefined;
  const selected = orders.find(invoice => invoice.id === params.get('order') && !invoice.orderCancelledAt);
  const shareInvoice = orders.find(invoice => invoice.id === share && invoice.status === 'final' && !invoice.orderCancelledAt && ['arrived', 'delivered'].includes(orderStatus(invoice)));
  const statusNotice = orders.find(invoice => invoice.id === handover && invoice.status === 'final' && !invoice.orderCancelledAt && ['arrived', 'delivered'].includes(orderStatus(invoice)));
  const close = () => { const next = new URLSearchParams(params); next.delete('order'); setParams(next); };
  const select = (invoice: Invoice) => { const next = new URLSearchParams(params); next.set('order', invoice.id); setParams(next); };
  const chooseFilter = (next: OrderFilter) => { const search = new URLSearchParams(params); search.set('status', next); setParams(search); setLimit(25); };
  const ask = (invoice: Invoice, action: OrderAction) => setConfirmation({ invoice: structuredClone(invoice), action });
  const perform = async (invoice: Invoice, action: OrderAction) => {
    if (action === 'bill') { const id = await beginOrderBilling(invoice); navigate(`/billing/new?draft=${id}`); return; }
    if (action === 'remove' || action === 'restore') { await removeOrder(invoice, action === 'restore'); toast(action === 'restore' ? 'Supplier order restored.' : unbilledOrder(invoice) ? 'Order deleted.' : 'Supplier order cancelled. Bill and payments retained.'); setHandover(''); return; }
    if (action === 'back') { await revertOrderStatus(invoice.id, invoice.order, invoice.frameOrders); setHandover(''); toast('Order moved to the previous phase.'); }
    else { await changeOrderStatus(invoice.id, action, invoice.order, invoice.frameOrders); toast(action === 'arrived' ? 'Order arrived. Ready for collection.' : 'Order delivered.'); setHandover(invoice.id); }
  };
  const confirmationTitle = confirmation?.action === 'remove' ? unbilledOrder(confirmation.invoice) ? 'Delete this order?' : 'Cancel this supplier order?' : confirmation?.action === 'restore' ? 'Restore this supplier order?' : confirmation?.action === 'bill' ? 'Create a bill from this order?' : confirmation?.action === 'back' ? 'Move this order back?' : confirmation?.action === 'arrived' ? 'Mark this order Arrived?' : 'Mark this order Delivered?';
  const confirmationDescription = confirmation ? `${confirmation.invoice.customerName} · ${orderLabel(confirmation.invoice)}. ${confirmation.action === 'remove' ? unbilledOrder(confirmation.invoice) ? 'Remove this unbilled order and its saved supplier details?' : 'Stop tracking this supplier order. Its bill, items, stock and payments remain recorded. Contact the supplier separately if it was already sent.' : confirmation.action === 'bill' ? 'Open billing with the same customer and items. The order stays linked; stock and sales update only when the bill is completed.' : confirmation.action === 'back' ? `Move from ${orderStatus(confirmation.invoice)} to the previous phase?` : 'Confirm this order status change.'}` : '';
  return <div className="page orders-page"><PageHeader title="Orders" description="Track each order from supplier to collection." action={<><Button variant="secondary" onClick={() => navigate('/customers')}><ArrowLeft size={16} />Customers</Button><Button onClick={() => setEditor('new')}><Plus size={16} />New order</Button></>} />
    {scoped && <div className="order-scope-notice"><div><strong>{scopeBill ? `${orderLabel(scopeBill)} · ${scopeBill.customerName}` : scopeCustomer?.name || 'Selected orders'}</strong><span>{billId ? 'Showing this order only.' : 'Showing own and family-account orders.'}</span></div><Button variant="secondary" onClick={() => { setParams({}); setQuery(''); setLimit(25); }}><X size={15} />Show all orders</Button></div>}
    <div className="order-status-summary" role="tablist" aria-label="Order status" data-keyboard-native>{([
      ['pending', Clock3, 'Details to complete'], ['process', Truck, 'With supplier'], ['arrived', Package, 'Ready for collection'], ['delivered', Check, 'Handed to customer'],
    ] as const).map(([status, Icon, detail], index) => <button type="button" role="tab" id={`order-status-${status}`} key={status} className={`order-summary-card order-${status} ${filter === status ? 'selected' : ''}`} aria-selected={filter === status} aria-controls="order-results" tabIndex={filter === status || !orderStatuses.some(row => row.value === filter) && index === 0 ? 0 : -1} onClick={() => chooseFilter(status)} onKeyDown={event => {
      if (event.repeat || event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const columns = getComputedStyle(event.currentTarget.parentElement!).gridTemplateColumns.split(' ').length;
      const step = ['ArrowUp', 'ArrowDown'].includes(event.key) && columns === 2 ? 2 : 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? orderStatuses.length - 1 : (index + (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -step : step) + orderStatuses.length) % orderStatuses.length;
      chooseFilter(orderStatuses[next].value); document.getElementById(`order-status-${orderStatuses[next].value}`)?.focus();
    }}><span className="order-summary-icon"><Icon size={19} /></span><span><span>{orderStatuses.find(row => row.value === status)?.label}</span><strong><AnimatedNumber value={counts[status]} /></strong><small>{detail}</small></span></button>)}</div>
    {statusNotice && <div className={`order-handover-notice order-${orderStatus(statusNotice)}`} role="status"><Check size={20} /><div><strong>{statusNotice.customerName} · {orderStatus(statusNotice)}</strong><span>{orderStatus(statusNotice) === 'arrived' ? 'Ready for collection. Receive payment or complete delivery below.' : 'Send a thank-you and review request.'}</span></div><Button variant="secondary" onClick={() => setShare(statusNotice.id)}><MessageCircle size={16} />Send message</Button><IconButton label="Dismiss order notice" onClick={() => setHandover('')}><X size={16} /></IconButton></div>}
    <Card className="orders-card"><div className="orders-toolbar"><label className="orders-search"><Search size={18} /><input ref={searchRef} data-route-autofocus type="search" onKeyDown={event => { if (!event.nativeEvent.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && (event.key === 'ArrowDown' || event.key === 'Enter')) { event.preventDefault(); document.querySelector<HTMLButtonElement>('.orders-list .order-customer')?.focus(); } }} aria-label="Search customer orders" placeholder="Customer, mobile, order, bill or supplier…" value={query} onChange={event => { setQuery(event.target.value); setLimit(25); }} /></label><div className="order-list-tabs" role="group" aria-label="Order list"><button aria-pressed={filter === 'open'} className={filter === 'open' ? 'active' : ''} onClick={() => chooseFilter('open')}>Open <span>{openCount}</span></button><button aria-pressed={filter === 'all'} className={filter === 'all' ? 'active' : ''} onClick={() => chooseFilter('all')}>All orders</button><button aria-pressed={filter === 'cancelled'} className={filter === 'cancelled' ? 'active' : ''} onClick={() => chooseFilter('cancelled')}>Cancelled <span>{cancelledCount}</span></button></div></div>
      <div className="order-list-caption"><span>{filter === 'cancelled' ? 'Cancelled supplier orders. Bills and payments remain available.' : 'Enter · open/action. ↑ ↓ · next order. ← → · actions.'}</span><span>{filtered.length} {filtered.length === 1 ? 'order' : 'orders'}</span></div>
      <div className="orders-list" id="order-results" role="tabpanel" aria-labelledby={orderStatuses.some(row => row.value === filter) ? `order-status-${filter}` : undefined} aria-label={filter === 'all' || filter === 'open' || filter === 'cancelled' ? 'Orders' : undefined} onKeyDown={event => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
        const target = event.target;
        if (!(target instanceof HTMLButtonElement)) return;
        if (event.key === 'Enter' && event.repeat) { event.preventDefault(); return; }
        const row = target.closest('.order-list-row'); if (!row) return;
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const next = event.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
          const button = next?.querySelector<HTMLButtonElement>('button:not(:disabled)');
          if (button) { event.preventDefault(); event.stopPropagation(); button.focus(); }
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const buttons = [...row.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
          const next = buttons[buttons.indexOf(target) + (event.key === 'ArrowRight' ? 1 : -1)];
          if (next) { event.preventDefault(); event.stopPropagation(); next.focus(); }
        }
      }}>{filtered.slice(0, limit).map(invoice => {
        const status = orderStatus(invoice), unbilled = unbilledOrder(invoice), cancelled = !!invoice.orderCancelledAt;
        const overdue = status !== 'delivered' && invoice.deliveryDate && invoice.deliveryDate < dateKey();
        const balance = indexedPayment(invoice, payments);
        const remaining = Math.max(0, balance.remaining), received = balance.received;
        const summaryOrder = invoice.order || Object.values(invoice.frameOrders || {})[0];
        const suppliers = [...new Set([summaryOrder?.left.supplier, summaryOrder?.right.supplier].filter(Boolean))].join(' / ');
        return <article className={`order-list-row order-${status} ${cancelled ? 'order-cancelled' : ''}`} key={invoice.id}>
          <button className="order-customer" type="button" disabled={cancelled} onClick={() => select(invoice)} aria-label={`Open order for ${invoice.customerName}, ${orderLabel(invoice)}`}><span className="avatar">{initials(invoice.customerName)}</span><span><strong>{invoice.customerName}</strong>{(invoice.customerPhone || invoice.city) && <small>{[invoice.customerPhone, invoice.city].filter(Boolean).join(' · ')}</small>}<span className="order-bill-number">{orderLabel(invoice)} · {dateLabel(invoice.finalizedAt || invoice.createdAt)}</span>{unbilled && <span className="order-unbilled-tag">Not billed{invoice.orderOnly ? '' : ' · Billing started'}</span>}</span></button>
          <div className="order-row-detail">{invoice.orderReviewRequired && <small className="order-overdue">Items changed · Review supplier changes</small>}{status === 'pending' ? <span>Add supplier details</span> : <OrderBillItems invoice={invoice} compact />}{suppliers && <small>Supplier: {suppliers}</small>}{invoice.deliveryDate && <small className={overdue ? 'order-overdue' : ''}>{overdue ? 'Past expected date' : 'Expected'} · {dateLabel(invoice.deliveryDate)}</small>}</div>
          <div className="order-row-status">{cancelled ? <span className="order-status order-cancelled-badge">Cancelled</span> : <OrderStatusBadge status={status} />}{unbilled ? <small>Estimate {money(invoice.totals.total)}<br />Not billed</small> : status !== 'pending' && <div className={`order-payment ${remaining > 0 ? received > 0 ? 'order-payment-partial' : 'order-payment-unpaid' : 'order-payment-clear'}`}><span>{remaining > 0 ? 'Balance due' : 'Paid in full'}</span><strong>{money(remaining)}</strong><small>Bill total {money(invoice.totals.total)}</small></div>}{summaryOrder?.orderBy && <small>By {summaryOrder.orderBy}</small>}</div>
          <div className="order-row-actions">{cancelled ? <Button variant="secondary" onClick={() => ask(invoice, 'restore')}><Undo2 size={15} />Restore order</Button> : <>
            <Button variant={status === 'pending' ? 'primary' : 'secondary'} onClick={() => select(invoice)}>{status === 'pending' ? 'Complete details' : 'Details'}{status === 'pending' && <ArrowRight size={15} />}</Button>
            {unbilled && <><Button variant="secondary" onClick={() => invoice.orderOnly ? ask(invoice, 'bill') : navigate(`/billing/new?draft=${invoice.id}`)}><ReceiptText size={15} />{invoice.orderOnly ? 'Create bill' : 'Continue bill'}</Button>{invoice.orderOnly && <Button variant="ghost" onClick={() => setEditor(invoice)}>Edit items</Button>}</>}
            {!unbilled && status !== 'pending' && (remaining > 0 || status !== 'arrived') && <Button variant="secondary" onClick={() => setPayment({ id: invoice.id, delivery: false })}><Wallet size={15} />{remaining > 0 ? 'Receive payment' : 'Payment / discount'}</Button>}
            {status === 'process' && <Button onClick={() => ask(invoice, 'arrived')}><Package size={15} />Mark arrived</Button>}
            {status === 'arrived' && <Button onClick={() => unbilled ? ask(invoice, 'delivered') : setPayment({ id: invoice.id, delivery: true })}><Check size={15} />Complete delivery</Button>}
            {status !== 'pending' && <Button variant="ghost" onClick={() => ask(invoice, 'back')}><Undo2 size={15} />Back to {status === 'delivered' ? 'Arrived' : status === 'arrived' ? 'Process' : 'Pending'}</Button>}
            {!unbilled && (status === 'arrived' || status === 'delivered') && <Button variant="secondary" onClick={() => setShare(invoice.id)}><MessageCircle size={15} />Send message</Button>}
          </>}{!cancelled && <Button variant="ghost" className="order-remove-action" onClick={() => ask(invoice, 'remove')}><Trash2 size={14} />{unbilled ? 'Delete order' : 'Cancel order'}</Button>}</div>
        </article>;
      })}</div>
      {!filtered.length && <Empty title={query || scoped ? 'No matching orders' : filter === 'open' ? 'No open orders' : 'No orders here'} description={query ? 'Try the customer name, mobile, order number, bill or supplier.' : 'Create a supplier order here, or complete a bill with a lens.'} action={<Button variant="secondary" onClick={() => setEditor('new')}><Plus size={15} />New order</Button>} />}
      {filtered.length > limit && <div className="order-show-more"><Button variant="secondary" onClick={() => setLimit(old => old + 25)}>Show more orders ({filtered.length - limit} remaining)</Button></div>}
    </Card>
    {selected && <OrderDetails key={selected.id} invoice={selected} onClose={close} onSaved={status => { if (status === 'arrived' || status === 'delivered') setHandover(selected.id); close(); }} />}
    {editor && <StandaloneOrderForm order={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSaved={invoice => { setEditor(null); setQuery(''); const next = new URLSearchParams(); next.set('order', invoice.id); next.set('status', 'all'); setParams(next); }} />}
    {shareInvoice && <OrderWhatsApp key={`${shareInvoice.id}-${orderStatus(shareInvoice)}`} invoice={shareInvoice} onClose={() => setShare('')} />}
    {payment && <ReceivePayment key={payment.id} invoiceId={payment.id} delivery={payment.delivery} onClose={() => setPayment(null)} onSaved={() => { if (payment.delivery) setHandover(payment.id); }} />}
    {confirmation && <Confirm title={confirmationTitle} description={confirmationDescription} confirm={confirmation.action === 'remove' ? unbilledOrder(confirmation.invoice) ? 'Confirm delete' : 'Confirm cancellation' : 'Confirm'} focusConfirm={confirmation.action !== 'remove'} variant={confirmation.action === 'remove' ? 'danger' : 'primary'} onClose={() => setConfirmation(null)} onConfirm={() => perform(confirmation.invoice, confirmation.action)} />}
  </div>;
}
