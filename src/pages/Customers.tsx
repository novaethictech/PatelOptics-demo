import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, Eye, Link2, MessageCircle, Package, Pencil, Plus, ReceiptText, Users, Wallet } from 'lucide-react';
import { useListState } from '../hooks/useListState';
import { useDatabase } from '../store';
import { orderStatus, orderStatuses, sortedOrders } from '../services/orders';
import { supplierOrdersUrl } from '../services/orderItems';
import { dueFor, paymentStatus } from '../services/calculations';
import { customerAccountSummaries, matchesCustomerPaymentFilter, paymentAccountId } from '../services/customerAccounts';
import { dateLabel, initials, match, money } from '../utils/format';
import { ResponsiveTable, Badge, Button, Card, Empty, Metric, Modal, PageHeader, SearchInput, SectionHeader, Status } from '../components/ui';
import CustomerForm from '../components/CustomerForm';
import DeleteRecordButton from '../components/DeleteRecordButton';
import PaymentReminder from '../components/PaymentReminder';
import InvoiceOrderStatus from '../components/InvoiceOrderStatus';
import ReceivePayment from '../components/ReceivePayment';
import type { Invoice, OrderStatus } from '../types';
import { customerAccountSearch } from '../services/billingAccounts';
import '../styles/payment-access.css';

function CustomerOrderLinks({ invoices, customerId, customerName }: { invoices: Invoice[]; customerId: string; customerName: string }) {
  const navigate = useNavigate();
  if (!invoices.length) return <span className="muted">—</span>;
  const tones: Record<OrderStatus, string> = { pending: 'red', process: 'blue', arrived: 'amber', delivered: 'green' };
  return <div className="customer-order-links">{orderStatuses.map(status => {
    const count = invoices.filter(invoice => orderStatus(invoice) === status.value).length;
    return count > 0 && <button key={status.value} className={`badge badge-${tones[status.value]}`} aria-label={`View ${count} ${status.label.toLowerCase()} orders for ${customerName}`} onClick={() => navigate(`${supplierOrdersUrl({ customerId })}&status=${status.value}`)}>{status.label}{count > 1 ? ` · ${count}` : ''}</button>;
  })}</div>;
}

export default function Customers() {
  const db = useDatabase(), navigate = useNavigate(), [params, setParams] = useSearchParams();
  const [query, setQuery] = useListState('customers:query', '', 'q');
  const [filter, setFilter] = useListState('customers:filter', 'All customers');
  const [sort, setSort] = useListState('customers:sort:v2', 'Newest customers');
  const [tab, setTab] = useState('Purchase history');
  const [reminder, setReminder] = useState<{ invoiceIds: string[]; customerId?: string } | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<string | null>(null);
  const [paymentChoice, setPaymentChoice] = useState<{ invoiceIds: string[]; customerName: string } | null>(null);
  const summaries = useMemo(() => customerAccountSummaries(db), [db]);
  const customerOrders = useMemo(() => {
    const groups = new Map<string, Invoice[]>();
    for (const invoice of sortedOrders(db.invoices)) {
      for (const id of new Set([invoice.customerId, invoice.accountCustomerId])) {
        if (id) groups.set(id, [...(groups.get(id) || []), invoice]);
      }
    }
    return groups;
  }, [db.invoices]);
  const stats = (id: string) => summaries.get(id)!;
  const accountSearch = useMemo(() => customerAccountSearch(db), [db]);
  const filtered = db.customers.filter(person => match(query, person.name, person.phone, person.email, person.city, accountSearch.get(person.id)) && matchesCustomerPaymentFilter(stats(person.id), filter)).sort((a, b) => {
    const left = stats(a.id), right = stats(b.id);
    const difference = sort === 'Z–A' ? b.name.localeCompare(a.name) : sort === 'Recently active' ? (right.last || '').localeCompare(left.last || '') : sort === 'Newest customers' ? b.createdAt.localeCompare(a.createdAt) : sort === 'Highest remaining payment' ? right.remaining - left.remaining : sort === 'Highest payments received' ? right.received - left.received : sort === 'Highest purchases' ? right.total - left.total : a.name.localeCompare(b.name);
    return difference || a.name.localeCompare(b.name);
  });
  const selected = db.customers.find(person => person.id === (params.get('customer') || params.get('edit')));
  const chosen = selected ? stats(selected.id) : undefined;
  const close = () => setParams({});
  const openProfile = (id: string) => { setTab('Purchase history'); setParams({ customer: id }); };
  const receivePayment = (bills: Invoice[], customerName: string) => {
    const remaining = bills.filter(bill => bill.status === 'final' && dueFor(db, bill) > 0);
    if (remaining.length === 1) setPaymentInvoice(remaining[0].id);
    else if (remaining.length > 1) setPaymentChoice({ invoiceIds: remaining.map(bill => bill.id), customerName });
  };
  const paymentChoices = paymentChoice ? db.invoices.filter(bill => paymentChoice.invoiceIds.includes(bill.id) && bill.status === 'final' && dueFor(db, bill) > 0) : [];
  const remainingTotal = useMemo(() => db.invoices.filter(bill => bill.status === 'final').reduce((sum, bill) => sum + dueFor(db, bill), 0), [db]);
  return <div className="page customers-page">
    <PageHeader title="Customers" description="Customer details, family accounts and remaining payments." action={<><Button variant="secondary" onClick={() => navigate('/customers/orders')}><Package size={17} />Orders <span className="order-button-count">{sortedOrders(db.invoices).filter(bill => orderStatus(bill) !== 'delivered').length}</span></Button><Button onClick={() => setParams({ new: '1' })}><Plus size={17} />Add customer</Button></>} />
    <div className="metrics-grid three"><Metric label="Customers" value={db.customers.length} detail="Personal and family profiles" icon={<Users size={18} />} /><Metric label="Returning customers" value={db.customers.filter(person => stats(person.id).purchases.length > 1).length} detail="More than one completed purchase" icon={<ReceiptText size={18} />} /><Metric label="Remaining payment" value={money(remainingTotal)} detail="Each bill counted once, including family accounts" icon={<Wallet size={18} />} /></div>
    <Card><div className="toolbar"><SearchInput value={query} onChange={setQuery} placeholder="Search name, mobile number or city…" /><select aria-label="Customer filter" value={filter} onChange={event => setFilter(event.target.value)}><option>All customers</option><option>With remaining payment</option><option>Remaining partial payment</option><option>Unpaid payments</option></select><div className="sort-select"><ArrowDownUp size={15} /><select aria-label="Sort customers" value={sort} onChange={event => setSort(event.target.value)}>{['A–Z', 'Z–A', 'Recently active', 'Newest customers', 'Highest remaining payment', 'Highest payments received', 'Highest purchases'].map(option => <option key={option}>{option}</option>)}</select></div><span className="toolbar-count">{filtered.length} customers</span></div>
      <div className="table-wrap"><ResponsiveTable><thead><tr><th>Customer</th><th>Mobile number</th><th>Last activity</th><th>Own purchases</th><th>Remaining payment</th><th>Order status</th><th>Actions</th></tr></thead><tbody>{filtered.map((person, index) => {
        const summary = stats(person.id), familyCount = summary.accountBills.filter(bill => bill.customerId !== person.id).length;
        return <tr key={person.id}><td><div className="person-cell"><span className={`avatar avatar-${index % 4}`}>{initials(person.name)}</span><div><button className="table-title" onClick={() => openProfile(person.id)}>{person.name}</button><small>{summary.purchases.length} purchases{familyCount ? ` · ${familyCount} family bills` : ''}</small></div></div></td><td>{person.phone}</td><td>{summary.last ? dateLabel(summary.last) : 'No visits yet'}</td><td className="numeric strong">{money(summary.total)}</td><td><div className="customer-payment-cell">{summary.remaining > 0 ? <Badge tone={summary.unpaidBills ? 'red' : 'amber'}>{money(summary.remaining)}</Badge> : summary.linkedRemaining > 0 ? <Badge tone="blue">Family account</Badge> : <span className="muted">All clear</span>}{summary.linkedRemaining > 0 && <small>{money(summary.linkedRemaining)} in a linked family account</small>}</div></td><td><CustomerOrderLinks invoices={customerOrders.get(person.id) || []} customerId={person.id} customerName={person.name} /></td><td><div className="row-actions"><button className="text-link" onClick={() => openProfile(person.id)}>View profile</button>{summary.bills.some(bill => dueFor(db, bill) > 0) && <Button variant="secondary" aria-label={`Receive payment for ${person.name}`} onClick={() => receivePayment(summary.bills, person.name)}><Wallet size={15} />Receive payment</Button>}{(summary.remaining > 0 || summary.linkedRemaining > 0) && <Button variant="secondary" onClick={() => setReminder({ invoiceIds: (summary.remaining > 0 ? summary.accountBills : summary.linkedBills).map(bill => bill.id), ...(summary.remaining > 0 ? { customerId: person.id } : {}) })}><MessageCircle size={15} />Remind</Button>}</div></td></tr>;
      })}</tbody></ResponsiveTable></div>{!filtered.length && <Empty title="No customers found" description="Try another name, number or filter." />}
    </Card>
    {(params.has('new') || params.has('edit') && selected) && <CustomerForm customer={params.has('edit') ? selected : undefined} close={close} />}
    {params.has('customer') && selected && chosen && <Modal title="Customer profile" onClose={close} wide>
      <div className="customer-profile"><span className="avatar large-avatar">{initials(selected.name)}</span><div><h2>{selected.name}</h2><p>{selected.phone}{selected.city && ` · ${selected.city}`}{selected.email && ` · ${selected.email}`}</p></div><Button variant="secondary" onClick={() => setParams({ edit: selected.id })}><Pencil size={15} />Edit</Button></div>
      <div className="profile-stats"><div><small>Own purchases</small><strong>{money(chosen.total)}</strong></div><div><small>Remaining in this account</small><strong className={chosen.remaining > 0 ? 'text-amber' : ''}>{money(chosen.remaining)}</strong></div><div><small>Customer since</small><strong>{dateLabel(selected.createdAt)}</strong></div></div>
      {!!chosen.linkedBills.length && <section className="family-account-notice"><h3><Link2 size={16} />Bills linked to another account</h3>{[...new Set(chosen.linkedBills.map(paymentAccountId))].map(id => {
        const person = db.customers.find(row => row.id === id), bills = chosen.linkedBills.filter(bill => paymentAccountId(bill) === id);
        return <div key={id}><button className="text-link" onClick={() => id && openProfile(id)}>{person?.name || bills[0]?.accountCustomerName || 'Family account'}</button><span>{bills.map(bill => bill.number).join(', ')} · {money(bills.reduce((sum, bill) => sum + dueFor(db, bill), 0))} remaining</span></div>;
      })}<p>Shown here for reference. Payment is counted only in the linked account, so totals are not doubled.</p></section>}
      {chosen.accountBills.some(bill => bill.customerId !== selected.id) && <p className="family-account-notice"><Link2 size={16} />This account includes family bills. Each bill below shows who it belongs to and how much remains.</p>}
      {selected.notes && <p className="note-box">{selected.notes}</p>}
      <div className="row-actions">{chosen.bills.some(bill => dueFor(db, bill) > 0) && <Button onClick={() => receivePayment(chosen.bills, selected.name)}><Wallet size={16} />Receive payment</Button>}{chosen.remaining > 0 && <Button variant="secondary" onClick={() => setReminder({ invoiceIds: chosen.accountBills.map(bill => bill.id), customerId: selected.id })}><MessageCircle size={16} />Send payment reminder</Button>}<DeleteRecordButton type="customer" id={selected.id} label={selected.name} onDeleted={close} /></div>
      <div className="tabs" role="group" aria-label="Customer records">{['Purchase history', 'Eye prescriptions'].map(name => <button aria-pressed={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)} key={name}>{name}</button>)}</div>
      {tab === 'Purchase history' ? <><SectionHeader title="Bills & family account" action={<Button variant="secondary" onClick={() => navigate(`/billing/new?customer=${selected.id}`)}><Plus size={15} />New bill</Button>} />{chosen.bills.map(bill => {
        const accountId = paymentAccountId(bill), linked = accountId !== bill.customerId, accountPerson = db.customers.find(person => person.id === accountId), remaining = dueFor(db, bill);
        return <article className={`customer-bill ${linked ? 'customer-bill-linked' : ''}`} key={bill.id}><div className="customer-bill-heading"><button className="text-link" onClick={() => navigate(`/billing/${bill.id}`)}>Bill {bill.number}</button><Status status={paymentStatus(db, bill)} /><InvoiceOrderStatus invoice={bill} /><small>{dateLabel(bill.finalizedAt || bill.createdAt)}</small></div>
          <div className="customer-bill-people">{bill.accountName && <span>Account name: <strong>{bill.accountName}</strong></span>}<span>Bill for: <button className="text-link" onClick={() => bill.customerId && openProfile(bill.customerId)}>{bill.customerName}</button></span><span>Payment account: <button className="text-link" onClick={() => accountId && openProfile(accountId)}>{accountPerson?.name || bill.accountCustomerName || bill.customerName}</button>{linked && <Badge tone="blue">Family linked</Badge>}</span></div>
          <div className="customer-bill-footer"><span>Total {money(bill.totals.total)} · <strong>Remaining {money(remaining)}</strong>{linked && accountId !== selected.id && <small>Included in {accountPerson?.name || bill.accountCustomerName}'s account</small>}</span><div className="row-actions"><Button variant="secondary" onClick={() => navigate(`/billing/${bill.id}`)}>View bill</Button>{remaining > 0 && <><Button onClick={() => setPaymentInvoice(bill.id)} aria-label={`Receive payment for bill ${bill.number}`}><Wallet size={15} />Receive payment</Button><Button variant="secondary" onClick={() => setReminder({ invoiceIds: [bill.id] })}><MessageCircle size={15} />Remind payment</Button></>}</div></div>
        </article>;
      })}{!chosen.bills.length && <Empty title="No purchases yet" description="Saved bills will appear here." />}</> : <><SectionHeader title="Eye tests" action={<Button variant="secondary" onClick={() => navigate(`/prescriptions?new=1&customer=${selected.id}`)}><Plus size={15} />Record eye test</Button>} />{db.prescriptions.filter(row => row.customerId === selected.id).sort((a, b) => b.date.localeCompare(a.date)).map(row => <button key={row.id} className="record-row" onClick={() => navigate(`/prescriptions?view=${row.id}`)}><span className="record-icon"><Eye size={20} /></span><span><strong>Eye test · {dateLabel(row.date)}</strong><small>OD {row.right.sph || '—'} / OS {row.left.sph || '—'}</small></span><span className="text-link">View</span></button>)}{!db.prescriptions.some(row => row.customerId === selected.id) && <Empty title="No eye tests yet" />}</>}
    </Modal>}
    {reminder && <PaymentReminder {...reminder} onClose={() => setReminder(null)} />}
    {paymentChoice && <Modal title="Choose a bill to receive payment" subtitle={`${paymentChoice.customerName} · Payments are saved against the selected bill.`} onClose={() => setPaymentChoice(null)}>
      <div className="payment-bill-picker">{paymentChoices.map((bill, index) => {
        const accountId = paymentAccountId(bill), accountName = db.customers.find(person => person.id === accountId)?.name || bill.accountCustomerName || bill.customerName;
        return <button className="payment-bill-choice" key={bill.id} data-dialog-autofocus={index === 0 || undefined} onClick={() => { setPaymentChoice(null); setPaymentInvoice(bill.id); }}><span><strong>Bill {bill.number}</strong><small>{bill.customerName} · {dateLabel(bill.finalizedAt || bill.createdAt)}</small>{accountId !== bill.customerId && <small>Payment account: {accountName}</small>}</span><span className="payment-bill-due"><strong>{money(dueFor(db, bill))}</strong><small>Remaining</small></span></button>;
      })}</div>{!paymentChoices.length && <Empty title="No remaining payment" description="These bills have been paid. Close this window to continue." />}
    </Modal>}
    {paymentInvoice && <ReceivePayment invoiceId={paymentInvoice} onClose={() => setPaymentInvoice(null)} />}
  </div>;
}
