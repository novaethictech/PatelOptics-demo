import AnimatedNumber from '../components/AnimatedNumber';
import { indexedPayment, paymentIndex } from '../services/paymentIndex';
import { isInventoryProduct } from '../services/inventoryPolicy';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, Clock3, Eye, Package, Plus, ReceiptText, Users, Wallet } from 'lucide-react';
import { useDatabase } from '../store';
import { report } from '../services/calculations';
import { dateKey, dateLabel, daysAgo, money, number, timeLabel } from '../utils/format';
import { ArrowLink, Badge, Button, Card, Empty, PageHeader, SectionHeader, Status, ResponsiveTable } from '../components/ui';
import SalesChart from '../components/charts/SalesChart';
import OverviewMetric from '../components/OverviewMetric';

export default function Dashboard() {
  const db = useDatabase(); const navigate = useNavigate(); const [period, setPeriod] = useState('Daily');
  const todayKey = dateKey();
  const today = useMemo(() => report(db, { from: todayKey, to: todayKey }), [db, todayKey]);
  const history = useMemo(() => Array.from({ length: 7 }, (_, i) => { const day = dateKey(new Date(new Date(`${todayKey}T12:00:00+05:30`).getTime() - (6 - i) * 86400000)); return report(db, { from: day, to: day }); }), [db, todayKey]);
  const yesterday = history[5];
  const comparison = (current: number, previous: number) => previous > 0 ? `${current >= previous ? '↑' : '↓'}${Math.abs((current - previous) / previous * 100).toFixed(0)}% vs yesterday` : current > 0 ? 'New activity today' : 'No change vs yesterday';
  const active = useMemo(() => db.products.filter(p => isInventoryProduct(p) && !p.archived), [db.products]); const low = active.filter(p => p.stock <= p.minStock);
  const invoices = useMemo(() => db.invoices.filter(i => i.status === 'final').sort((a, b) => (b.finalizedAt || b.createdAt).localeCompare(a.finalizedAt || a.createdAt)), [db.invoices]);
  const payments = useMemo(() => paymentIndex(db.payments), [db.payments]);
  const pending = invoices.filter(i => indexedPayment(i, payments).remaining > 0); const remainingPayment = pending.reduce((sum, i) => sum + indexedPayment(i, payments).remaining, 0);
  const chartData = useMemo(() => {
    const totals = new Map<string, number>();
    const hourly = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false });
    for (const invoice of period === 'Daily' ? today.invoices : invoices) {
      const date = invoice.finalizedAt || invoice.createdAt;
      const key = period === 'Daily' ? String(Number(hourly.format(new Date(date)))) : dateKey(date);
      totals.set(key, (totals.get(key) || 0) + invoice.totals.total);
    }
    if (period === 'Daily') return Array.from({ length: 24 }, (_, hour) => ({ label: (hour % 12 || 12) + (hour >= 12 ? 'pm' : 'am'), sales: totals.get(String(hour)) || 0 }));
    const labels = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...(period === 'Weekly' ? { weekday: 'short' as const } : { day: 'numeric' as const, month: 'short' as const }) });
    return Array.from({ length: period === 'Weekly' ? 7 : 30 }, (_, index) => {
      const key = dateKey(daysAgo((period === 'Weekly' ? 6 : 29) - index));
      return { label: labels.format(new Date(key + 'T12:00:00+05:30')), sales: totals.get(key) || 0 };
    });
  }, [period, today.invoices, invoices]);
  const chartTotal = chartData.reduce((sum, d) => sum + d.sales, 0);
  const age = (date: string) => Math.max(0, Math.floor((new Date(`${dateKey()}T12:00:00+05:30`).getTime() - new Date(`${dateKey(date)}T12:00:00+05:30`).getTime()) / 86400000));
  return <div className="page dashboard-page"><PageHeader title="Overview" description="Sales, stock and collections at your counter." action={<div className="date-chip"><CalendarDays size={15} />{dateLabel(dateKey(), true)}</div>} />
    <div className="dashboard-action-row" aria-label="Quick actions"><Button variant="secondary" onClick={() => navigate('/billing/new')}><Plus size={16} />New bill <kbd>F2</kbd></Button><Button variant="ghost" onClick={() => navigate('/inventory?new=1')}><Package size={16} />Add product</Button><Button variant="ghost" onClick={() => navigate('/customers?new=1')}><Users size={16} />Add customer</Button><Button variant="ghost" onClick={() => navigate('/prescriptions?new=1')}><Eye size={16} />Record eye test</Button></div>
    <div className="metrics-grid four overview-metrics"><OverviewMetric label="Today's sales" value={today.sales} monetary detail={`${today.invoices.length} completed bills today`} icon={<Wallet size={18} />} tone="featured" history={history.map(day => day.sales)} trend={comparison(today.sales, yesterday.sales)} /><OverviewMetric label="Bills today" value={today.invoices.length} detail="Completed invoices" icon={<ReceiptText size={18} />} history={history.map(day => day.invoices.length)} trend={comparison(today.invoices.length, yesterday.invoices.length)} /><OverviewMetric label="Low stock" value={low.length} detail="At or below minimum" icon={<Package size={18} />} tone={low.length ? 'kpi-danger' : ''} trend="Live inventory" /><OverviewMetric label="Pending payments" value={remainingPayment} monetary detail={`${pending.length} invoices with a balance`} icon={<Clock3 size={18} />} tone={remainingPayment > 0 ? 'kpi-warning' : ''} history={history.map(day => day.remainingPayment)} trend="By bill date · last 7 days" /></div>
    <div className="operations-grid"><Card className="sales-card" tone="primary"><SectionHeader title="Sales overview" subtitle="Completed invoices · INR" action={<div className="segmented" aria-label="Sales chart period">{['Daily', 'Weekly', 'Monthly'].map(p => <button key={p} aria-pressed={period === p} className={period === p ? 'selected' : ''} onClick={() => setPeriod(p)}>{p}</button>)}</div>} /><div className="chart-summary"><strong><AnimatedNumber key={period} value={chartTotal} monetary /></strong><span>{period === 'Daily' ? 'Today · all hours' : period === 'Weekly' ? 'Last 7 days' : 'Last 30 days'}</span></div>{chartData.some(d => d.sales > 0) ? <SalesChart data={chartData} height={260} /> : <div className="chart-empty"><ReceiptText size={22} /><strong>{period === 'Daily' ? 'No sales yet today' : 'No sales in this period'}</strong><span>Completed bills will appear here.</span></div>}<div className="card-bottom"><span>Sales recorded in your workspace</span><ArrowLink onClick={() => navigate('/reports')}>Reports</ArrowLink></div></Card>
    <Card className="pending-card"><SectionHeader title="Pending payments" subtitle="Remaining payments" action={<Badge tone={pending.length ? 'amber' : 'neutral'}>{pending.length}</Badge>} /><div className="operations-list">{pending.slice(0, 5).map(i => <button key={i.id} className="pending-row" onClick={() => navigate(`/billing/${i.id}`)}><span><strong>{i.customerName}</strong><small>{i.number} · {age(i.finalizedAt || i.createdAt)} days since bill</small></span><strong className="text-amber numeric">{money(indexedPayment(i, payments).remaining)}</strong><ChevronAction /></button>)}{!pending.length && <Empty title="No pending payments" description="All completed bills are paid." />}</div><div className="card-bottom"><span>Age is measured from bill date</span><ArrowLink onClick={() => navigate('/billing')}>All bills</ArrowLink></div></Card></div>
    <div className="operations-grid operations-records"><Card><SectionHeader title="Recent bills" subtitle="Latest completed invoices" action={<ArrowLink onClick={() => navigate('/billing')}>View all</ArrowLink>} /><div className="table-wrap dashboard-table"><ResponsiveTable><thead><tr><th>Invoice / customer</th><th>Date</th><th className="numeric">Amount</th><th>Status</th></tr></thead><tbody>{invoices.slice(0, 5).map(i => <tr key={i.id}><td><button className="table-title" onClick={() => navigate(`/billing/${i.id}`)}>{i.customerName}</button><small>{i.number}</small></td><td>{dateLabel(i.finalizedAt || i.createdAt)}<small>{timeLabel(i.finalizedAt || i.createdAt)}</small></td><td className="numeric strong">{money(i.totals.total)}</td><td><Status status={indexedPayment(i, payments).status} /></td></tr>)}</tbody></ResponsiveTable></div>{!invoices.length && <Empty title="No completed bills" description="Create a bill to start recording sales." />}</Card>
    <Card><SectionHeader title="Low stock items" subtitle="Restock before your next sale" action={<Badge tone={low.length ? 'red' : 'neutral'}>{low.length}</Badge>} /><div className="operations-list">{low.slice(0, 5).map(p => <div className="inventory-alert-row" key={p.id}><span><strong>{p.name}</strong><small>{p.brand} · Minimum {p.minStock}</small></span><Badge tone="red">{p.stock} left</Badge><Button variant="secondary" onClick={() => navigate(`/inventory?restock=${p.id}`)} aria-label={`Restock ${p.name}`}><Plus size={14} />Restock</Button></div>)}{!low.length && <Empty title="Stock levels are healthy" description="All active products are above minimum stock." />}</div><div className="card-bottom"><span>{number(active.length)} active products · {number(active.reduce((s, p) => s + p.stock, 0))} units</span><ArrowLink onClick={() => navigate('/inventory')}>Inventory</ArrowLink></div></Card></div>
  </div>;
}
function ChevronAction() { return <ArrowUpRight size={14} className="muted" />; }
