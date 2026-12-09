import { mergeSuggestions } from '../services/staffSuggestions';
import { validOrderAnchor } from '../services/orderItems';
import type { Database } from '../types';
import { calculate, paymentValue } from '../services/calculations';
import { round } from '../utils/format';
import { stableBackupJson } from '../services/stableJson';
import { businessTables, portableDatabase, type BusinessRow, type PendingOperation } from './legacyModel';
import { productCodes } from '../services/sku';
import { assignPermanentBillNumbers, billNumberKey } from '../services/billSeries';
import { assignPermanentProductSkus, provisionalSku, resolveProductReferences } from '../services/productSeries';

const same = (a: unknown, b: unknown) => a === b || stableBackupJson(a ?? null) === stableBackupJson(b ?? null);
export class SyncConflict extends Error { constructor(message: string) { super(message); this.name = 'SyncConflict'; } }
function guardedContent(invoice: Database['invoices'][number]) {
  const value = structuredClone(invoice); delete value.numberPending; delete value.numberAliases; delete (value as Partial<typeof value>).number;
  for (const items of [value.items, ...(value.revisions || []).map(row => row.previous.items)]) for (const item of items) if (provisionalSku(item.sku) || item.originalSku && provisionalSku(item.originalSku)) { item.sku = `PRODUCT-${item.productId}`; delete item.originalSku; }
  return stableBackupJson(value);
}
function paymentsByInvoice(db: Database) {
  const payments = new Map<string, Database['payments']>();
  for (const row of db.payments) {
    const rows = payments.get(row.invoiceId);
    if (rows) rows.push(row); else payments.set(row.invoiceId, [row]);
  }
  return payments;
}
const paymentContent = (payments: Map<string, Database['payments']>, id: string) => stableBackupJson([...(payments.get(id) || [])].sort((a, b) => a.id.localeCompare(b.id)));
export function makeOperation(before: Database, after: Database, deviceId: string, id = crypto.randomUUID()): PendingOperation {
  const changes: PendingOperation['changes'] = [];
  for (const table of businessTables) {
    const old = new Map(before[table].map(row => [row.id, row]));
    const next = new Map(after[table].map(row => [row.id, row]));
    for (const key of new Set([...old.keys(), ...next.keys()])) if (!same(old.get(key), next.get(key))) changes.push({ table, id: key, ...(old.has(key) ? { before: structuredClone(old.get(key)!) } : {}), ...(next.has(key) ? { after: structuredClone(next.get(key)!) } : {}) });
  }
  const keys = new Set([...Object.keys(before.settings), ...Object.keys(after.settings)] as (keyof Database['settings'])[]);
  const nextInvoices = new Map(after.invoices.map(row => [row.id, row]));
  const correctedPayments = new Set(changes.flatMap(change => change.table === 'payments' && change.before && change.after && 'invoiceId' in change.after && 'voidedAt' in change.after && change.after.voidedAt !== ('voidedAt' in change.before ? change.before.voidedAt : undefined) ? [change.after.invoiceId] : []));
  const guardedInvoices = before.invoices.filter(invoice => invoice.status === 'final' && (!nextInvoices.has(invoice.id) || nextInvoices.get(invoice.id)?.editVersion !== invoice.editVersion || correctedPayments.has(invoice.id)));
  const payments = guardedInvoices.length ? paymentsByInvoice(before) : new Map<string, Database['payments']>();
  const guarded = guardedInvoices.map(invoice => ({ id: invoice.id, ...(invoice.numberPending ? {} : { number: invoice.number }), content: guardedContent(invoice), payments: paymentContent(payments, invoice.id) }));
  return { ...(guarded.length ? { billGuards: guarded } : {}), id, deviceId, epoch: before.seededAt, createdAt: new Date().toISOString(), changes, settings: [...keys].filter(key => !same(before.settings[key], after.settings[key])).map(key => ({ key, before: before.settings[key] ?? null, after: after.settings[key] ?? null })) };
}
export function assertRelationships(db: Database) {
  const series = db.settings.skuSeries;
  if (series && (typeof series.prefix !== 'string' || !/^[A-Z0-9/-]{0,24}$/.test(series.prefix) || provisionalSku(series.prefix) || !Number.isSafeInteger(series.next) || series.next < 1 || series.next > 100_000_000 || !Number.isInteger(series.digits) || series.digits < 1 || series.digits > 8)) throw new SyncConflict('Product SKU series is invalid.');
  for (const product of db.products) if (product.skuPending !== undefined && typeof product.skuPending !== 'boolean' || product.skuEditable !== undefined && typeof product.skuEditable !== 'boolean') throw new SyncConflict('Product SKU settings are invalid.');
  for (const table of businessTables) if (new Set(db[table].map(row => row.id)).size !== db[table].length) throw new SyncConflict(`Duplicate records in ${table}.`);
  const customerIds = new Set(db.customers.map(row => row.id)), productIds = new Set(db.products.map(row => row.id));
  const invoices = new Map(db.invoices.map(row => [row.id, row]));
  const prescriptions = new Map(db.prescriptions.map(row => [row.id, row]));
  // A single ledger pass keeps validation fast as the shop history grows. Round
  // once per bill, exactly as paidFor does, including refunds and voided entries.
  const received = new Map<string, number>();
  for (const row of db.payments) {
    if (!invoices.has(row.invoiceId) || !Number.isFinite(row.amount) || row.amount <= 0 || row.kind !== undefined && row.kind !== 'refund' || row.voidedAt && (!Number.isFinite(Date.parse(row.voidedAt)) || !row.voidReason?.trim())) throw new SyncConflict('A payment has an invalid amount or missing bill.');
    received.set(row.invoiceId, (received.get(row.invoiceId) || 0) + paymentValue(row));
  }
  const numbers = new Set<string>();
  const customerKeys = new Set<string>(), skus = new Set<string>();
  for (const customer of db.customers) {
    const phone = customer.phone.replace(/[^\d]/g, '').replace(/^91(?=\d{10}$)/, '');
    // Mobile numbers are optional. Equal names without a number do not prove
    // that two customer records belong to the same person.
    if (!phone) continue;
    const key = `${phone}:${customer.name.trim().toLowerCase()}`;
    if (customerKeys.has(key)) throw new SyncConflict(`Customer ${customer.name} already exists on another device. Review the duplicate before syncing.`);
    customerKeys.add(key);
  }
  for (const product of db.products) for (const code of new Set(productCodes(product).map(value => value.trim().toUpperCase()))) {
    if (skus.has(code)) throw new SyncConflict(`SKU ${code} is already used by another product.`);
    skus.add(code);
  }
  for (const invoice of db.invoices) {
    if (invoice.orderItemIds !== undefined && (!Array.isArray(invoice.orderItemIds) || invoice.orderItemIds.some(id => typeof id !== 'string' || !id))) throw new SyncConflict('Supplier order item references are invalid.');
    if (invoice.orderOnly && (invoice.status !== 'draft' || !invoice.orderReference || invoice.pendingPaid !== 0) || invoice.orderReference !== undefined && !/^ORD-[A-Z0-9-]{1,60}$/.test(invoice.orderReference) || invoice.orderCancelledAt !== undefined && !Number.isFinite(Date.parse(invoice.orderCancelledAt))) throw new SyncConflict('Supplier order details are invalid.');
    const number = billNumberKey(invoice.number);
    if (!number || numbers.has(number)) throw new SyncConflict(`Bill number ${invoice.number} is already in use.`);
    numbers.add(number);
    const items = new Map(invoice.items.map(item => [item.id, item]));
    if (invoice.frameOrders && Object.entries(invoice.frameOrders).some(([id, order]) => !items.has(id) || !validOrderAnchor(items.get(id)!) || order.prescription && order.prescription.customerId !== invoice.customerId)) throw new SyncConflict('A supplier order or prescription no longer matches its bill.');
    if ((invoice.customerId && !customerIds.has(invoice.customerId)) || (invoice.accountCustomerId && !customerIds.has(invoice.accountCustomerId))) throw new SyncConflict(`Customer/account for bill ${invoice.number} changed on another device.`);
    if (invoice.prescriptionId && prescriptions.get(invoice.prescriptionId)?.customerId !== invoice.customerId) throw new SyncConflict(`Prescription for bill ${invoice.number} is unavailable.`);
    if (!Number.isFinite(invoice.totals.total) || invoice.totals.total < 0) throw new SyncConflict(`Bill ${invoice.number} totals could not be verified.`);
    const paid = round(received.get(invoice.id) || 0);
    if (!Number.isFinite(paid) || paid > invoice.totals.total + .005 || paid < -.005) throw new SyncConflict(`Payments for bill ${invoice.number} would exceed its total or become negative. Review the payment before syncing.`);
    if (invoice.items.some(item => item.parentFrameId && items.get(item.parentFrameId)?.kind !== 'frame')) throw new SyncConflict(`A lens on bill ${invoice.number} has no matching frame.`);
  }
  for (const row of db.prescriptions) if (!customerIds.has(row.customerId)) throw new SyncConflict('A prescription customer is unavailable.');
  for (const row of db.movements) if (!productIds.has(row.productId)) throw new SyncConflict('A stock movement refers to a removed product.');
  for (const row of db.products) if (!Number.isInteger(row.stock) || row.stock < 0) throw new SyncConflict(`${row.name} has insufficient stock. Reconcile the sale before syncing.`);
}
/** Rebase only fields actually edited; never replace a remote workspace with a cached copy. */
export function applyOperation(remote: Database, operation: PendingOperation, cloudCommit = false): Database {
  operation = structuredClone(operation);
  // Resolve earlier queued product creations before rebasing later bill edits or stock changes.
  for (const change of operation.changes) {
    if (change.table === 'invoices') {
      if (change.before) resolveProductReferences(change.before as Database['invoices'][number], remote.products);
      if (change.after) resolveProductReferences(change.after as Database['invoices'][number], remote.products);
    }
    if (change.table === 'products' && change.before) {
      const before = change.before as Database['products'][number], current = remote.products.find(row => row.id === change.id), after = change.after as Database['products'][number] | undefined;
      if (before.skuPending && current && !current.skuPending && current.skuAliases?.includes(before.sku)) {
        if (after) {
          if (after.sku === before.sku) { after.sku = current.sku; after.skuPending = false; }
          after.skuAliases = [...new Set([...(current.skuAliases || []), ...(after.skuAliases || [])])];
        }
        before.sku = current.sku; before.skuPending = current.skuPending; before.skuAliases = current.skuAliases;
      }
    }
  }
  if (remote.seededAt !== operation.epoch) throw new SyncConflict('The workspace was replaced. Your pending work is retained on this device; export it before changing workspaces.');
  const guardedInvoices = operation.billGuards?.length ? new Map(remote.invoices.map(row => [row.id, row])) : new Map<string, Database['invoices'][number]>();
  const guardedPayments = operation.billGuards?.length ? paymentsByInvoice(remote) : new Map<string, Database['payments']>();
  for (const guard of operation.billGuards || []) {
    const invoice = guardedInvoices.get(guard.id);
    if (!invoice || guard.number !== undefined && billNumberKey(invoice.number) !== billNumberKey(guard.number) || guardedContent(invoice) !== guard.content || paymentContent(guardedPayments, guard.id) !== guard.payments) throw new SyncConflict('This bill or its payments changed on another device. Pending edits are kept here; review before syncing.');
  }
  const next = portableDatabase(remote);
  for (const change of operation.changes) {
    const rows = next[change.table] as BusinessRow[];
    const index = rows.findIndex(row => row.id === change.id), current = rows[index];
    const label = (change.after || change.before) as { name?: string; number?: string };
    const conflict = (field = '') => new SyncConflict(`${change.table}: ${label.name || label.number || change.id}${field ? ` (${field})` : ''} changed on another device. Pending work is still saved here.`);
    if (!change.before) {
      if (current && !same(current, change.after)) throw conflict();
      if (!current && change.after) rows.push(structuredClone(change.after));
    } else if (!change.after) {
      let expected = change.before;
      // A queued offline sale can receive its permanent number before its deletion syncs.
      if (change.table === 'invoices' && current && 'numberPending' in expected && expected.numberPending && 'numberAliases' in current && current.numberAliases?.includes(expected.number as string) && operation.billGuards?.some(guard => guard.id === change.id)) {
        expected = { ...expected, number: current.number, numberPending: current.numberPending, numberAliases: current.numberAliases } as BusinessRow;
      }
      if (change.table === 'movements') {
        const movement = expected as Database['movements'][number];
        const bill = remote.invoices.find(row => row.id === movement.invoiceId);
        if (bill && !bill.numberPending && bill.numberAliases?.includes(movement.note) && operation.billGuards?.some(guard => guard.id === bill.id)) expected = { ...movement, note: bill.number };
      }
      if (current && !same(current, expected)) throw conflict();
      if (current) rows.splice(index, 1);
    } else {
      if (!current) throw conflict();
      const old = change.before as unknown as Record<string, unknown>, edited = change.after as unknown as Record<string, unknown>, value = current as unknown as Record<string, unknown>;
      for (const key of new Set([...Object.keys(old), ...Object.keys(edited)])) {
        if (same(old[key], edited[key])) continue;
        if (change.table === 'invoices' && key === 'number' && old.numberPending === true && value.numberPending === false && Array.isArray(value.numberAliases) && value.numberAliases.includes(old.number)) {
          // An earlier queued finalization replaced this OFF reference with a server number.
          // Bill guards above still reject unrelated edits; a deliberate renumber may proceed.
          value.number = structuredClone(edited.number);
        } else if (change.table === 'products' && key === 'stock') {
          const delta = Number(edited.stock) - Number(old.stock);
          const ledgerDelta = operation.changes.filter(row => row.table === 'movements').reduce((sum, row) => {
            const before = row.before as Database['movements'][number] | undefined, after = row.after as Database['movements'][number] | undefined;
            return sum + (after?.productId === change.id ? after.quantity : 0) - (before?.productId === change.id ? before.quantity : 0);
          }, 0);
          if (ledgerDelta !== delta || !Number.isInteger(delta)) throw conflict(key);
          const stock = Number(value.stock) + delta;
          if (stock < 0) throw new SyncConflict(`${label.name || change.id}: not enough stock remains on the other devices. Your bill is retained locally.`);
          value.stock = stock;
        } else if (change.table === 'products' && key === 'updatedAt' && old.stock !== edited.stock) {
          value.updatedAt = [String(value.updatedAt || ''), String(edited.updatedAt || '')].sort().at(-1);
        } else {
          if (!same(value[key], old[key]) && !same(value[key], edited[key])) throw conflict(key);
          if (edited[key] === undefined) delete value[key]; else value[key] = structuredClone(edited[key]);
        }
      }
    }
  }
  for (const change of operation.settings) {
    if (change.key === 'invoiceSequences') {
      const counter = change.after as Record<string, number>;
      next.settings.invoiceSequences = Object.fromEntries([...new Set([...Object.keys(next.settings.invoiceSequences || {}), ...Object.keys(counter || {})])].map(year => [year, Math.max(next.settings.invoiceSequences?.[year] || 0, counter?.[year] || 0)]));
    } else if (change.key === 'skuSequence') next.settings.skuSequence = Math.max(next.settings.skuSequence || 0, Number(change.after) || 0);
    else if (change.key === 'bookingStaff' || change.key === 'orderStaff' || change.key === 'orderBrands' || change.key === 'orderFrameTypes' || change.key === 'orderSuppliers' || change.key === 'orderFitters' || change.key === 'productCategories') Object.assign(next.settings, { [change.key]: mergeSuggestions(next.settings[change.key] || [], Array.isArray(change.before) ? change.before as string[] : [], Array.isArray(change.after) ? change.after as string[] : []) });
    else if (change.key === 'hiddenSuggestions') {
      const before = (change.before || {}) as Record<string, string[]>, after = (change.after || {}) as Record<string, string[]>;
      const current = { ...next.settings.hiddenSuggestions };
      for (const group of new Set([...Object.keys(before), ...Object.keys(after)])) current[group] = mergeSuggestions(current[group] || [], before[group] || [], after[group] || []);
      next.settings.hiddenSuggestions = current;
    }
    else {
      if (!same(next.settings[change.key], change.before) && !same(next.settings[change.key], change.after)) throw new SyncConflict(`Shop setting ${change.key} changed on another device.`);
      if (change.after === null) delete (next.settings as unknown as Record<string, unknown>)[change.key];
      else Object.assign(next.settings, { [change.key]: structuredClone(change.after) });
    }
  }
  // Apply stock movement balances against the current server stock, not the stale device balance.
  const changedStocks = new Set(operation.changes.filter(row => row.table === 'products' && row.before && row.after && 'stock' in row.before && 'stock' in row.after && row.before.stock !== row.after.stock).map(row => row.id));
  const newMovements = operation.changes.filter(row => row.table === 'movements' && !row.before && row.after && 'productId' in row.after && changedStocks.has(row.after.productId));
  const balances = new Map<string, number>();
  for (const change of newMovements) {
    const movement = next.movements.find(row => row.id === change.id)!;
    if (!balances.has(movement.productId)) {
      const totalDelta = newMovements.reduce((sum, row) => sum + ((row.after as Database['movements'][number]).productId === movement.productId ? (row.after as Database['movements'][number]).quantity : 0), 0);
      balances.set(movement.productId, next.products.find(row => row.id === movement.productId)!.stock - totalDelta);
    }
    movement.balance = balances.get(movement.productId)! + movement.quantity;
    balances.set(movement.productId, movement.balance);
  }
  if (operation.changes.some(row => row.table === 'invoices' && row.before && !row.after && 'status' in row.before && row.before.status === 'final')) {
    for (const id of changedStocks) {
      const ledger = next.movements.filter(row => row.productId === id).sort((a, b) => a.date.localeCompare(b.date));
      let balance = next.products.find(row => row.id === id)!.stock - ledger.reduce((sum, row) => sum + row.quantity, 0);
      for (const row of ledger) { balance += row.quantity; if (balance < 0 || !Number.isSafeInteger(balance)) throw new SyncConflict('Stock history needs reconciliation before deleting this bill.'); row.balance = balance; }
    }
  }
  for (const change of operation.changes.filter(row => row.table === 'invoices' && row.after)) {
    const invoice = next.invoices.find(row => row.id === change.id)!;
    const totals = calculate(invoice.items, invoice.pricing);
    if (Math.abs(totals.total - invoice.totals.total) > .005) throw new SyncConflict(`Bill ${invoice.number} totals could not be verified.`);
  }
  if (cloudCommit) {
    assignPermanentProductSkus(next, new Set(operation.changes.filter(row => row.table === 'products' && row.after).map(row => row.id)));
    assignPermanentBillNumbers(next, new Set(operation.changes.filter(row => row.table === 'invoices' && row.after).map(row => row.id)));
  }
  for (const change of operation.changes.filter(row => row.table === 'movements' && row.after)) { const movement = next.movements.find(row => row.id === change.id); const bill = next.invoices.find(row => row.id === movement?.invoiceId); if (movement && bill && !bill.numberPending && /^(OFF|DRAFT)-/.test(movement.note)) movement.note = bill.number + (movement.note.includes(' · ') ? movement.note.slice(movement.note.indexOf(' · ')) : ''); }
  assertRelationships(next);
  next.revision = remote.revision + 1;
  return next;
}