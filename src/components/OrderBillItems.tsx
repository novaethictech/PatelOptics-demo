import { Eye, Glasses, Wrench } from 'lucide-react';
import type { BillItem, Invoice } from '../types';
import { useDatabase } from '../store';
import { money } from '../utils/format';
import { supplierOrderItems } from '../services/orderItems';

export default function OrderBillItems({ invoice, compact = false }: { invoice: Invoice; compact?: boolean }) {
  const db = useDatabase();
  const supplierIds = new Set(supplierOrderItems(invoice).map(item => item.id));
  const roots = invoice.items.filter(item => !item.parentFrameId || !invoice.items.some(parent => parent.id === item.parentFrameId));
  const line = (item: BillItem, lens = false) => {
    const category = db.products.find(product => product.id === item.productId)?.category;
    const kind = lens || item.kind === 'lens' || category === 'Lenses' || category === 'Contact Lenses' ? 'Lens' : item.kind === 'service' ? 'Service' : item.kind === 'frame' || category === 'Frames' || category === 'Sunglasses' ? 'Frame' : category || 'Item';
    return <div className={`order-item-line ${lens ? 'order-item-lens' : ''}`} key={item.id}>
    <span className="order-item-icon">{lens || item.kind === 'lens' ? <Eye size={17} /> : item.kind === 'service' ? <Wrench size={17} /> : <Glasses size={17} />}</span>
    <div><span className="order-item-kind">{kind}{item.lensCategory ? ` · ${item.lensCategory}` : ''}</span><strong>{item.name}</strong>{item.productId && <small className="sku-full">{item.sku}</small>}{item.notes && <p>{item.notes}</p>}</div>
    <span className="order-item-price"><strong>{money(item.quantity * item.price)}</strong><small>{item.quantity} × {money(item.price)}</small></span>
  </div>;
  };
  return <section className={`order-bill-groups ${compact ? 'order-items-compact' : ''}`} aria-label={invoice.orderOnly ? "Items on this order" : "Items on this bill"}>{!compact && <><h3>{invoice.orderOnly ? 'Items on this order' : 'Items on this bill'}</h3><p>Each lens is shown under its frame. Counter-only items do not go to the supplier.</p></>}{roots.map(frame => {
    const lenses = invoice.items.filter(item => item.parentFrameId === frame.id);
    const supplier = supplierIds.has(frame.id) || lenses.some(item => supplierIds.has(item.id));
    return <article className="order-item-group" key={frame.id}>{!supplier && <small className="order-counter-item">Bill only · no supplier order</small>}{line(frame)}{!!lenses.length && <div className="order-linked-lenses" aria-label={`Lenses for ${frame.name}`}>{lenses.map(lens => line(lens, true))}</div>}</article>;
  })}</section>;
}
