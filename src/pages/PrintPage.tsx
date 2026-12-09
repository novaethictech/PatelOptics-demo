import BrandWordmark from '../components/BrandWordmark';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { useDatabase } from '../store';
import { Button, Empty, ErrorMessage } from '../components/ui';
import { prepareInvoicePrint } from '../services/invoicePrint';
import InvoiceDocument from '../components/InvoiceDocument';
import { PrescriptionView } from './Prescriptions';
import { dateLabel } from '../utils/format';
export default function PrintPage() {
  const db = useDatabase();
  const navigate = useNavigate();
  const { kind, id } = useParams();
  const invoice = db.invoices.find(i => i.id === id && i.status === 'final');
  const rx = db.prescriptions.find(p => p.id === id);
  const customer = db.customers.find(c => c.id === rx?.customerId);
  const root = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false), [printError, setPrintError] = useState('');
  useEffect(() => {
    const previousTitle = document.title;
    if (kind === 'invoice' && invoice) document.title = `${invoice.number} - ${invoice.shop?.name || db.settings.name}`;
    return () => { document.title = previousTitle; };
  }, [kind, invoice, db.settings.name]);
  async function print() {
    if (!root.current || printing) return;
    setPrinting(true); setPrintError('');
    try {
      if (kind === 'invoice') await prepareInvoicePrint(root.current);
      window.print();
    } catch {
      setPrintError('Print fonts could not load. Reopen this preview and try again.');
    } finally { setPrinting(false); }
  }
  if (kind === 'invoice' && !invoice || kind === 'prescription' && !rx || !['invoice', 'prescription'].includes(kind || '')) return <Empty title="Document not found" description="Open a saved invoice or prescription from your workspace." action={<Button onClick={() => navigate(kind === "prescription" ? "/prescriptions" : "/billing")}>Return to records</Button>} />;
  return <div className="print-page" ref={root}><div className="print-toolbar no-print"><Button variant="secondary" onClick={() => navigate(kind === "invoice" ? `/billing/${id}` : `/prescriptions?view=${id}`)}>Return to record</Button><span>A4 print preview · Choose “Save as PDF” in your browser to download.</span><Button disabled={printing} onClick={print}><Printer size={17} />{printing ? 'Preparing print…' : 'Print / save PDF'}</Button></div><div className="no-print"><ErrorMessage message={printError} /></div>{kind === 'invoice' && invoice ? <InvoiceDocument invoice={invoice} db={db} /> : rx && <article className="prescription-document"><div className="invoice-header"><div className="invoice-brand">{db.settings.logo ? <img src={db.settings.logo} alt="Shop logo" /> : <BrandWordmark />}<div><h2>{db.settings.name}</h2><p>Eye prescription record</p></div></div><div><strong>{dateLabel(rx.date)}</strong><p>Test date</p></div></div>{db.settings.address && <p>{db.settings.address}</p>}{db.settings.phone && <p>{db.settings.phone}</p>}<div className="invoice-parties"><div><span className="eyebrow">CUSTOMER</span><h2>{customer?.name}</h2><p>{customer?.phone}</p></div><span>Reference: {rx.id}</span></div><PrescriptionView prescription={rx} /><footer className="invoice-footer"><p>Recorded by {db.settings.owner} · {db.settings.name}</p><span>Contains private customer information</span></footer></article>}</div>;
}
