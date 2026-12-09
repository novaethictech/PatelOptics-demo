import { useMemo, useState } from 'react';
import { accountSearchText } from '../services/billingAccounts';
import { searchableBillReferences } from '../services/billSeries';
import { useListState } from '../hooks/useListState';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, FileText, Plus, ReceiptText, SlidersHorizontal, Wallet } from 'lucide-react';
import { useDatabase } from '../store';
import DeleteRecordButton from '../components/DeleteRecordButton';
import InvoiceOrderStatus from '../components/InvoiceOrderStatus';
import ReceivePayment from '../components/ReceivePayment';
import { indexedPayment, paymentIndex } from '../services/paymentIndex';
import { dateKey, dateLabel, timeLabel, money, validRange } from '../utils/format';
import type { DateRange } from '../types';
import { ResponsiveTable, Button, Card, DateFields, Empty, ErrorMessage, Field, Metric, PageHeader, SearchInput, Status } from '../components/ui';
import '../styles/payment-access.css';

export default function Billing() {
  const db = useDatabase();
  const navigate = useNavigate();
  const [query, setQuery] = useListState('billing:query', '', 'q');
  const [status, setStatus] = useListState('billing:status', 'All statuses');
  const [range, setRange] = useListState<DateRange>('billing:range', { from: '', to: '' });
  const [sort, setSort] = useListState('billing:sort', 'Newest first');
  const [filtersOpen, setFiltersOpen] = useState(Boolean(range.from || range.to || sort !== 'Newest first'));
  const [limit, setLimit] = useState(25);
  const [paymentInvoice, setPaymentInvoice] = useState<string | null>(null);
  const payments = useMemo(() => paymentIndex(db.payments), [db.payments]);
  const records = useMemo(() => db.invoices.filter(invoice => !invoice.orderOnly).map(invoice => ({
    invoice, ...indexedPayment(invoice, payments),
    date: dateKey(invoice.finalizedAt || invoice.createdAt),
    search: [...searchableBillReferences(invoice), invoice.customerName, invoice.customerPhone, accountSearchText(db, invoice)].filter(Boolean).join('\n').toLowerCase(),
  })).sort(({ invoice: a }, { invoice: b }) => sort === 'Bill number' ? b.number.localeCompare(a.number, undefined, { numeric: true }) : (b.finalizedAt || b.createdAt).localeCompare(a.finalizedAt || a.createdAt) || b.number.localeCompare(a.number, undefined, { numeric: true })), [db, payments, sort]);
  const search = query.trim().toLowerCase();
  const filtered = records.filter(row => row.search.includes(search) && (status === 'All statuses' || status === row.status) && (!range.from || row.date >= range.from) && (!range.to || row.date <= range.to));
  const final = filtered.filter(row => row.invoice.status === 'final');
  const changeStatus = (next: string) => { setStatus(next); setLimit(25); };
  const activeFilters = Boolean(range.from || range.to || sort !== 'Newest first');
  return <div className="page bill-history-page">
    <PageHeader title="Bill history" description="Find bills, receive payments and continue drafts." action={<Button onClick={() => navigate('/billing/new')}><Plus size={17} />New bill</Button>} />
    <div className="metrics-grid three history-metrics">
      <Metric label="Sales" value={money(final.reduce((sum, row) => sum + row.invoice.totals.total, 0))} detail="In this view · including tax" icon={<Wallet size={18} />} tone="featured" />
      <Metric label="Completed bills" value={final.length} detail={filtered.filter(row => row.invoice.status === 'draft').length + ' drafts'} icon={<ReceiptText size={18} />} />
      <Metric label="Balance due" value={money(final.reduce((sum, row) => sum + row.remaining, 0))} detail="In this view" icon={<FileText size={18} />} tone="kpi-warning" />
    </div>
    <Card className="history-card">
      <div className="toolbar history-toolbar"><SearchInput value={query} onChange={value => { setQuery(value); setLimit(25); }} placeholder="Search bill, customer or mobile…" /><Button variant="secondary" aria-expanded={filtersOpen} aria-controls="bill-history-filters" onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={16} />Filters{activeFilters && <span className="filter-active-dot" aria-label="Filters applied" />}</Button></div>
      <div className="history-status-filter" role="group" aria-label="Payment status filter">{['All statuses', 'Paid', 'Partial', 'Unpaid', 'Draft'].map(value => <button key={value} type="button" aria-pressed={status === value} onClick={() => changeStatus(value)}>{value === 'All statuses' ? 'All' : value}</button>)}</div>
      <div id="bill-history-filters" className="history-filter-fields" hidden={!filtersOpen}><Field label="Sort bills"><select value={sort} onChange={event => { setSort(event.target.value); setLimit(25); }}><option>Newest first</option><option>Bill number</option></select></Field><DateFields value={range} onChange={value => { setRange(value); setLimit(25); }} />{activeFilters && <Button variant="ghost" onClick={() => { setRange({ from: '', to: '' }); setSort('Newest first'); setLimit(25); }}>Reset filters</Button>}</div>
      <ErrorMessage message={validRange(range) ? '' : 'Choose an end date on or after the start date.'} />
      <div className="table-wrap"><ResponsiveTable><thead><tr><th>Bill</th><th>Customer</th><th>Date & time</th><th>Amount</th><th>Balance</th><th>Payment</th><th>Order</th><th>Actions</th></tr></thead><tbody>{filtered.slice(0, limit).map(({ invoice, remaining, status: paymentStatus }) => <tr key={invoice.id}>
        <td><button className="invoice-link" onClick={() => navigate(invoice.status === 'draft' ? '/billing/new?draft=' + invoice.id : '/billing/' + invoice.id)}><ReceiptText size={16} />{invoice.status === 'draft' ? 'Draft' : invoice.number}</button>{invoice.numberPending && <small>Number being assigned</small>}</td>
        <td><strong>{invoice.customerName}</strong>{invoice.customerPhone && <small>{invoice.customerPhone}</small>}{invoice.accountName && <small>Account: {invoice.accountName}</small>}</td>
        <td data-label="Date & time">{dateLabel(invoice.finalizedAt || invoice.createdAt)}<small>{timeLabel(invoice.finalizedAt || invoice.createdAt)}</small></td>
        <td data-label="Total" className="numeric strong">{money(invoice.totals.total)}</td>
        <td className={'numeric ' + (remaining > 0 ? 'payment-remaining' : '')}>{invoice.status === 'draft' ? '—' : money(remaining)}</td>
        <td><Status status={paymentStatus} /></td>
        <td><InvoiceOrderStatus invoice={invoice} /></td>
        <td><div className="history-bill-actions">{invoice.status === 'final' && <Button variant="secondary" onClick={() => setPaymentInvoice(invoice.id)} aria-label={'Receive payment for bill ' + invoice.number}><Wallet size={14} />{remaining > 0 ? 'Receive payment' : 'Payment / discount'}</Button>}<button className="text-link" onClick={() => navigate(invoice.status === 'draft' ? '/billing/new?draft=' + invoice.id : '/billing/' + invoice.id)}>{invoice.status === 'draft' ? 'Continue' : 'View bill'}<ArrowUpRight size={15} /></button>{invoice.status === 'draft' && <DeleteRecordButton type="draft" id={invoice.id} label={invoice.customerName} />}</div></td>
      </tr>)}</tbody></ResponsiveTable></div>
      {!filtered.length && <Empty title="No bills found" description="Try another search or start a new bill." action={<Button onClick={() => navigate('/billing/new')}><Plus size={16} />New bill</Button>} />}
      <div className="card-bottom"><span>{Math.min(limit, filtered.length)} of {filtered.length} bills</span>{filtered.length > limit && <Button variant="secondary" onClick={() => setLimit(value => value + 25)}>Show 25 more</Button>}</div>
    </Card>
    {paymentInvoice && <ReceivePayment invoiceId={paymentInvoice} onClose={() => setPaymentInvoice(null)} />}
  </div>;
}
