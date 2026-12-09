import type { Invoice } from '../types';
import { useDatabase } from '../store';
import { orderMessage, orderStatus } from '../services/orders';
import DemoMessagePreview from './DemoMessagePreview';
export function OrderWhatsApp({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const db = useDatabase();
  return <DemoMessagePreview title={orderStatus(invoice) === 'delivered' ? 'Sample thank-you message' : 'Sample collection message'} recipient={`${invoice.customerName} · ${invoice.customerPhone}`} message={orderMessage(invoice, db.settings, db)} onClose={onClose} />;
}
