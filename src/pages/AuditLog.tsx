import { useMemo, useState } from 'react';
import { Activity, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDatabase } from '../store';
import { Badge, Button, Card, Empty, PageHeader, SearchInput } from '../components/ui';
import { dateLabel, match, money, timeLabel } from '../utils/format';
export default function AuditLog() {
  const db = useDatabase(), navigate = useNavigate(), [query, setQuery] = useState('');
  const entries = useMemo(() => [
    ...db.invoices.map(row => ({ id: 'bill-' + row.id, date: row.finalizedAt || row.createdAt, kind: row.orderOnly ? 'Supplier order' : row.status === 'final' ? 'Bill' : 'Draft', title: `${row.number} · ${row.customerName}`, detail: row.orderOnly ? 'Unbilled sample order' : money(row.totals.total), path: row.orderOnly ? '/customers/orders?bill=' + row.id : row.status === 'final' ? '/billing/' + row.id : '/billing/new?draft=' + row.id })),
    ...db.payments.filter(row => !row.voidedAt).map(row => { const bill = db.invoices.find(bill => bill.id === row.invoiceId); return { id: 'payment-' + row.id, date: row.date, kind: 'Payment', title: `${bill?.customerName || 'Demo customer'} · ${bill?.number || ''}`, detail: `${money(row.amount)} via ${row.method}`, path: '/billing/' + row.invoiceId }; }),
    ...db.expenses.map(row => ({ id: 'expense-' + row.id, date: row.date, kind: 'Expense', title: `${row.category} · ${row.note}`, detail: money(row.amount), path: '/expenses' })),
  ].sort((a, b) => b.date.localeCompare(a.date)), [db]);
  const filtered = entries.filter(row => match(query, row.title, row.kind, row.detail));
  return <div className="page activity-page"><PageHeader title="Recent activity" description="A timeline of sample bills, supplier orders, payments and expenses." action={<Badge>Fictional records</Badge>} /><Card><div className="toolbar"><SearchInput value={query} onChange={setQuery} placeholder="Search sample activity…" /><span className="toolbar-count">{filtered.length} records</span></div>{filtered.length ? <div className="activity-feed">{filtered.slice(0, 100).map(entry => <article className="activity-feed-row" key={entry.id}><span className="record-icon"><Activity size={18} /></span><div><strong>{entry.title}</strong><small>{dateLabel(entry.date)} · {timeLabel(entry.date)} · {entry.detail}</small></div><Badge>{entry.kind}</Badge><Button variant="secondary" onClick={() => navigate(entry.path)}>View<ChevronRight size={15} /></Button></article>)}</div> : <Empty title="No matching activity" description="Try a name, bill number or payment method." />}{filtered.length > 100 && <p className="card-content form-note">Showing the latest 100 records. Search to find earlier activity.</p>}</Card></div>;
}
