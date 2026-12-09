import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import type { Database, Invoice } from '../types';
import { billWhatsAppMessage } from '../services/whatsAppBill';
import { Button } from './ui';
import DemoMessagePreview from './DemoMessagePreview';

export default function WhatsAppBill({ invoice, db }: { invoice: Invoice; db: Database }) {
  const [open, setOpen] = useState(false);
  return <><Button data-share-bill variant="secondary" onClick={() => setOpen(true)}><MessageCircle size={16} />Preview bill message</Button>{open && <DemoMessagePreview title="Sample bill message" recipient={`${invoice.customerName} · ${invoice.customerPhone}`} message={billWhatsAppMessage(invoice, db)} onClose={() => setOpen(false)} />}</>;
}
