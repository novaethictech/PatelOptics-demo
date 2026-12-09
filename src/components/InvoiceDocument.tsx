
import BrandWordmark from './BrandWordmark';
import type { Database, Invoice } from '../types';
import { dueFor, paidFor } from '../services/calculations';
import { invoiceMoney, invoicePrintLines } from '../services/invoicePrint';
import { dateLabel } from '../utils/format';
import { invoiceContent } from '../data/invoiceContent';
import '../styles/invoice.css';

export default function InvoiceDocument({ invoice, db }: { invoice: Invoice; db: Database }) {
  const shop = invoice.shop || db.settings;
  const lines = invoicePrintLines(invoice);
  const remaining = dueFor(db, invoice);
  return <article className="invoice-document optical-invoice" aria-label={`Invoice ${invoice.number}`}>
    <p className="invoice-print-notice">PORTFOLIO DEMO · Fictional sample invoice · No actual sale or payment</p>
    <header className="optical-invoice-header">
      <div className="optical-shop">
        {shop.logo ? <img className="optical-logo" src={shop.logo} alt={`${shop.name} logo`} /> : <BrandWordmark className="optical-logo" />}
        <div><h1>{shop.name}</h1>
          {shop.address && <p className="optical-address">{shop.address}</p>}
          {shop.phone && <p>Contact: {shop.phone}</p>}
          {shop.email && <p>{shop.email}</p>}
          {shop.gstin && <p>GSTIN: {shop.gstin}</p>}
        </div>
      </div>
      <div className="optical-invoice-number"><span>INVOICE / ORDER</span><strong>{invoice.number}</strong><p>Date: {dateLabel(invoice.finalizedAt || invoice.createdAt)}</p></div>
    </header>
    <section className="optical-customer" aria-label="Customer details">
      <div><span className="optical-label">CUSTOMER DETAILS</span><h2>{invoice.customerName}</h2>
        {invoice.city && <p>City / address: {invoice.city}</p>}
        {invoice.customerPhone && <p>Contact: {invoice.customerPhone}</p>}
        {invoice.accountName ? <p>Account: {invoice.accountName}</p> : invoice.accountCustomerName && invoice.accountCustomerId !== invoice.customerId && <p>Account: {invoice.accountCustomerName}</p>}
      </div>
      <div className="optical-order-meta">
        {invoice.deliveryDate && <p><span>Expected delivery</span><strong>{dateLabel(invoice.deliveryDate)}</strong></p>}
        {invoice.bookBy && <p><span>Booked by</span><strong>{invoice.bookBy}</strong></p>}
        {invoice.reference && <p><span>Reference</span><strong>{invoice.reference}</strong></p>}
      </div>
    </section>
    <div className="optical-table-scroll"><table className="optical-items" aria-label="Invoice items">
      <colgroup><col style={{ width: '4%' }} /><col style={{ width: '38%' }} /><col style={{ width: '6%' }} /><col style={{ width: '14%' }} /><col style={{ width: '8%' }} /><col style={{ width: '13%' }} /><col style={{ width: '17%' }} /></colgroup>
      <thead><tr><th scope="col">No.</th><th scope="col">Description</th><th scope="col">Qty.</th><th scope="col">Rate</th><th scope="col">GST (%)</th><th scope="col">GST (₹)</th><th scope="col">Total (₹)</th></tr></thead>
      <tbody>{lines.map(({ item, taxRate, tax, total }, index) => {
        const frame = item.parentFrameId ? invoice.items.find(row => row.id === item.parentFrameId) : undefined;
        return <tr key={item.id}><td>{index + 1}</td><td><strong>{item.name}</strong>
          {item.sku && <small>SKU: {item.sku}</small>}
          {item.lensCategory && <small>Category: {item.lensCategory}</small>}
          {frame && <small>For frame: {frame.name}</small>}
          {item.notes && <small className="optical-item-note">{item.notes}</small>}
        </td><td>{item.quantity}</td><td>{invoiceMoney(item.price)}</td><td>{taxRate}%</td><td>{invoiceMoney(tax)}</td><td>{invoiceMoney(total)}</td></tr>;
      })}</tbody>
    </table></div>
    {invoice.totals.discount > 0 && <p className="optical-discount-note">{invoice.totals.tax > 0 ? 'Item totals include GST. ' : ''}Discount is deducted in the payment summary below.</p>}
    <div className="optical-closing"><section className="optical-settlement" aria-label="Payment summary">
      <div className="optical-payment-info"><span className="optical-label">PAYMENT DETAILS</span>
        <p>Method: {invoice.method}{invoice.method === 'Other' && invoice.methodDetails ? ` · ${invoice.methodDetails}` : ''}</p>
        <strong>{remaining > 0 ? 'Payment remaining' : remaining < 0 ? 'Credit balance' : 'Paid in full'}</strong>
        {invoice.notes && <p className="optical-order-note">{invoice.notes}</p>}
      </div>
      <dl className="optical-totals">
        <div><dt>Subtotal</dt><dd>{invoiceMoney(invoice.totals.subtotal)}</dd></div>
        <div><dt>Discount{invoice.pricing?.discountMode === 'percent' ? ` (${invoice.pricing.discountValue}%)` : ''}</dt><dd>- {invoiceMoney(invoice.totals.discount)}</dd></div>
        <div><dt>GST{invoice.pricing?.gstEnabled ? ` (${invoice.pricing.gstRate}%)` : ''}</dt><dd>{invoiceMoney(invoice.totals.tax)}</dd></div>
        <div className="optical-grand-total"><dt>Grand total</dt><dd>{invoiceMoney(invoice.totals.total)}</dd></div>
        <div><dt>Advance paid</dt><dd>{invoiceMoney(paidFor(db, invoice.id))}</dd></div>
        <div className="optical-balance"><dt>{remaining < 0 ? 'Credit balance' : 'Remaining balance'}</dt><dd>{invoiceMoney(Math.abs(remaining))}</dd></div>
      </dl>
    </section>
    <footer className="optical-invoice-footer">
      <section className="optical-terms" lang="gu" aria-label={invoiceContent.termsHeading}><h2>{invoiceContent.termsHeading}</h2><ol>{invoiceContent.terms.map(term => <li key={term}>{term}</li>)}</ol></section>
      <div className="optical-thanks"><strong lang="gu">{invoiceContent.thanks}</strong>{shop.footer && <p>{shop.footer}</p>}</div>
    </footer></div>
  </article>;
}
