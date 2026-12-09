import type { Database, Invoice, Payment } from '../types';
import { paymentFingerprint } from './billAmendments';
import { stableBackupJson } from './stableJson';
import { ensure } from './transactions';
import { now, uid } from '../utils/format';

export function hardDeleteBillTransaction(db: Database, expected: Invoice, expectedPayments: Payment[], confirmation: string) {
  ensure(confirmation === 'Delete', 'Type Delete exactly to permanently remove this bill.');
  const invoice = db.invoices.find(row => row.id === expected.id && row.status === 'final');
  ensure(invoice && stableBackupJson(invoice) === stableBackupJson(expected), 'This bill changed. Close and reopen the deletion dialog.');
  ensure(paymentFingerprint(db.payments.filter(row => row.invoiceId === invoice.id)) === paymentFingerprint(expectedPayments), 'Payments changed. Reopen the deletion dialog before deleting.');
  const restored = new Map<string, number>();
  for (const item of invoice.items) if (item.productId) restored.set(item.productId, (restored.get(item.productId) || 0) + item.quantity);
  const removed = db.movements.filter(row => row.invoiceId === invoice.id);
  for (const movement of removed) if (!restored.has(movement.productId)) restored.set(movement.productId, 0);
  const movements = db.movements.filter(row => row.invoiceId !== invoice.id).map(row => ({ ...row }));
  const stock = new Map<string, number>();
  for (const [id, quantity] of restored) {
    const product = db.products.find(row => row.id === id);
    ensure(product && Number.isSafeInteger(quantity) && quantity >= 0 && product.stock + quantity <= 1e7, 'A frame is missing or its stock cannot be restored. Review inventory before deleting.');
    stock.set(id, product.stock + quantity);
    // Older imports may lack some stock movements. Fill only that difference.
    const adjustment = quantity + removed.filter(row => row.productId === id).reduce((sum, row) => sum + row.quantity, 0);
    if (adjustment) movements.push({ id: uid(), productId: id, type: 'Adjustment', quantity: adjustment, balance: 0, date: now(), note: 'Inventory correction after permanent bill removal' });
  }
  for (const [id, balance] of stock) {
    const ledger = movements.filter(row => row.productId === id).sort((a, b) => a.date.localeCompare(b.date));
    let running = balance - ledger.reduce((sum, row) => sum + row.quantity, 0);
    for (const movement of ledger) { running += movement.quantity; ensure(Number.isSafeInteger(running) && running >= 0, 'Stock history needs reconciliation before this bill can be deleted.'); movement.balance = running; }
  }
  // Mutation starts only after every consistency check passed.
  for (const [id, balance] of stock) db.products.find(row => row.id === id)!.stock = balance;
  db.invoices = db.invoices.filter(row => row.id !== invoice.id);
  db.payments = db.payments.filter(row => row.invoiceId !== invoice.id);
  db.movements = movements;
}
