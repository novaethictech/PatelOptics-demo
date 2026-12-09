import { Link } from 'react-router-dom';
import type { Invoice } from '../types';
import { supplierOrderItems, supplierOrdersUrl } from '../services/orderItems';
import { orderStatus, orderStatuses } from '../services/orders';

export default function InvoiceOrderStatus({ invoice }: { invoice: Invoice }) {
  if (invoice.status !== 'final' || !supplierOrderItems(invoice).length) return null;
  if (invoice.orderCancelledAt) return <Link className="order-status order-cancelled-badge" to={`${supplierOrdersUrl({ billId: invoice.id })}&status=cancelled`}>Cancelled</Link>;
  const status = orderStatus(invoice), label = orderStatuses.find(row => row.value === status)!.label;
  return <Link className={`order-status order-status-link order-${status}`} to={supplierOrdersUrl({ billId: invoice.id })} aria-label={`View ${label} order for ${invoice.customerName}, bill ${invoice.number}`}><span aria-hidden="true" />{label}</Link>;
}
