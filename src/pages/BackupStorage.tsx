import { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { resetDemoData, useDatabase } from '../store';
import { report } from '../services/calculations';
import { download, generateExport, type ExportFormat } from '../services/exports';
import { dateLabel, money, number } from '../utils/format';
import { DEMO_HISTORY_DAYS } from '../data/seed';
import { Badge, Button, Card, Confirm, ErrorMessage, Field, PageHeader, SectionHeader, toast, useFormAction } from '../components/ui';

export default function BackupStorage() {
  const db = useDatabase(), totals = report(db, { from: '', to: '' });
  const [format, setFormat] = useState<ExportFormat>('Excel'), [reset, setReset] = useState(false);
  const { error, busy, run } = useFormAction();
  const dates = totals.invoices.map(row => row.finalizedAt || row.createdAt).sort();
  return <div className="page">
    <PageHeader eyebrow="PORTFOLIO SHOWCASE" title="Patel Optics - Demo" description="A complete optical shop workspace, filled with fictional sample records." action={<Badge>Browser-only demo</Badge>} />
    <div className="demo-summary">
      <Card><small>Sample billed sales</small><strong>{money(totals.sales)}</strong><small>{number(totals.invoices.length)} completed bills</small></Card>
      <Card><small>Customer profiles</small><strong>{number(db.customers.length)}</strong><small>Fictional names & placeholder contacts</small></Card>
      <Card><small>Catalog products</small><strong>{number(db.products.length)}</strong><small>Frames, lenses, sunglasses & care</small></Card>
      <Card><small>History</small><strong>{DEMO_HISTORY_DAYS} days</strong><small>{dates.length ? `${dateLabel(dates[0])} – ${dateLabel(dates.at(-1)!)}` : 'Reset to reload sample history'}</small></Card>
    </div>
    <div className="demo-info-grid"><Card><SectionHeader title="Explore the shop" subtitle="Real workflows using invented business records" /><div className="card-content">
      <p className="demo-intro">Browse the dashboard, create a bill, receive a sample payment, adjust inventory, manage lens orders and inspect business reports. Your changes are saved only in this browser.</p>
      <ul className="demo-facts"><li><strong>Populated business history</strong>Paid, partial and unpaid invoices, payment methods, stock movements and expenses over roughly four months.</li><li><strong>Customer care & orders</strong>{db.prescriptions.length} fictional eye prescriptions and {db.invoices.filter(row => row.orderOnly).length} unbilled supplier orders, alongside collection and delivery workflows.</li><li><strong>Every record is a sample</strong>Names, products, brands, staff, suppliers, addresses, contacts and transactions are invented. Message tools preview sample text.</li><li><strong>Ready to reset</strong>Restore the original ₹8,00,000 sample sales ledger at any time. Reset dates follow the day you open the demo.</li></ul>
    </div></Card><div><Card><SectionHeader title="Download sample records" subtitle="Try the export workflow with fictional data" /><div className="card-content"><p className="demo-intro">Export the current demo workspace, including any sample entries you create.</p><div className="demo-export-form"><Field label="File format"><select value={format} onChange={event => setFormat(event.target.value as ExportFormat)}>{(['Excel', 'CSV', 'JSON', 'ZIP', 'PDF summary'] as ExportFormat[]).map(value => <option key={value}>{value}</option>)}</select></Field><Button disabled={busy} onClick={() => run(async () => { download(await generateExport(db, { from: '', to: '' }, 'All available records', format)); toast('Sample export downloaded'); })}><Download size={16} />{busy ? 'Preparing…' : 'Export demo'}</Button></div><ErrorMessage message={error} /></div></Card><Card className="demo-reset-card"><SectionHeader title="Local workspace" /><div className="card-content"><p className="demo-intro">No sign-in or server setup is required. Browser storage is isolated from the original shop application. Clearing browser storage restores the samples on your next visit.</p></div></Card></div></div>
    <Card className="demo-reset-card"><SectionHeader title="Restore sample data" /><div className="card-content"><div><strong>Start the portfolio walkthrough again</strong><p className="form-note">Replace this browser’s demo edits with the original fictional records. Download an export first if you want to keep your edits.</p></div><Button variant="secondary" onClick={() => setReset(true)}><RotateCcw size={16} />Reset demo data</Button></div></Card>
    {reset && <Confirm title="Reset demo data?" description="This replaces demo records in this browser with fresh fictional samples, including exactly ₹8,00,000 of billed sales. Your original project is separate." confirm="Reset samples" onClose={() => setReset(false)} onConfirm={() => { resetDemoData(); toast('Sample data restored'); }} />}
  </div>;
}
