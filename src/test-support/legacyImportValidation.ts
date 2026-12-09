import { billNumberKey } from '../services/billSeries';
import { stableBackupJson } from '../services/stableJson';
import { discountError } from '../services/discounts';
import { productCodes, skuCodesOverlap } from '../services/sku';
import type { BillPricing, Customer, Database, DateRange } from '../types';
import { canonicalPhone, samePhone } from '../utils/internationalPhone';
import { dateKey, validRange } from '../utils/format';
import { calculate, paymentValue } from '../services/calculations';
import { needsDelivery } from '../services/orderItems';

const tables = ['products', 'customers', 'prescriptions', 'invoices', 'payments', 'movements', 'expenses'] as const;
type Table = typeof tables[number];
type Entry = Database[Table][number];
export interface ImportPreview {
  selected: Record<Table, Entry[]>;
  duplicates: Record<Table, number>;
  conflicts: string[];
  total: number;
}
function obj(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function strings(value: Record<string, unknown>, keys: string[]) { return keys.every(key => typeof value[key] === 'string'); }
function numbers(value: Record<string, unknown>, keys: string[]) { return keys.every(key => typeof value[key] === 'number' && Number.isFinite(value[key])); }
function between(value: unknown, min: number, max: number) { return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max; }
function paymentMethod(value: unknown) { return ['Cash', 'Online', 'UPI', 'Card', 'Other'].includes(value as string); }
function date(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d\d-\d\d/.test(value) && Number.isFinite(Date.parse(value)); }
function optionalStrings(value: Record<string, unknown>, keys: string[]) { return keys.every(key => value[key] === undefined || typeof value[key] === 'string'); }
function validPhone(value: Record<string, unknown>) { try { canonicalPhone(value.phone as string, value.countryCode as string | undefined); return true; } catch { return false; } }
function customerKey(value: Customer) { return !value.phone.trim() ? `id:${value.id}` : `${canonicalPhone(value.phone, value.countryCode).replace(/^\+91(?=\d{10}$)/, '')}|${value.name.trim().toLowerCase()}`; }
function validInvoice(value: Record<string, unknown>): boolean {
  if (value.orderOnly !== undefined && typeof value.orderOnly !== 'boolean' || value.orderOnly && value.status !== 'draft') return false;
  if (value.orderReference !== undefined && (typeof value.orderReference !== 'string' || !/^ORD-[A-Z0-9-]{1,60}$/.test(value.orderReference))) return false;
  if (value.orderItemIds !== undefined && (!Array.isArray(value.orderItemIds) || !value.orderItemIds.every(id => typeof id === 'string' && !!id))) return false;
  if (value.orderOnly && !value.orderReference || value.orderCancelledAt !== undefined && !date(value.orderCancelledAt)) return false;
  if (value.revisions !== undefined && (!Array.isArray(value.revisions) || value.revisions.length > 20 || !value.revisions.every(revision => obj(revision) && strings(revision, ['id', 'reason', 'by']) && date(revision.at) && obj(revision.previous) && revision.previous.revisions === undefined && validInvoice(revision.previous)))) return false;
  if (value.editVersion !== undefined && (!Number.isSafeInteger(value.editVersion) || Number(value.editVersion) < 0)) return false;
  if (value.frameOrders !== undefined && (!obj(value.frameOrders) || !Object.values(value.frameOrders).every(order => validInvoice({ ...value, frameOrders: undefined, order })))) return false;
  if (value.orderReviewRequired !== undefined && typeof value.orderReviewRequired !== 'boolean') return false;
  if (value.numberPending !== undefined && typeof value.numberPending !== 'boolean') return false;
  if (value.numberAliases !== undefined && (!Array.isArray(value.numberAliases) || !value.numberAliases.every(number => typeof number === 'string'))) return false;
  if (value.order !== undefined) {
    const order = value.order;
    const fields = ['productType', 'size', 'index', 'supplier', 'fitterName'];
    if (!obj(order) || !['pending', 'process', 'arrived', 'delivered'].includes(order.status as string) || !strings(order, ['brandType', 'frameType', 'orderBy', 'updatedAt']) || !date(order.updatedAt)) return false;
    if (!obj(order.left) || !obj(order.right) || !strings(order.left, fields) || !strings(order.right, fields)) return false;
    if (![order.brandType, order.frameType, order.orderBy].every(text => typeof text === 'string' && text.length <= 150)) return false;
    if (![...fields.map(key => (order.left as Record<string, unknown>)[key]), ...fields.map(key => (order.right as Record<string, unknown>)[key])].every(text => typeof text === 'string' && text.length <= 150)) return false;
    if (['processingAt', 'arrivedAt', 'deliveredAt'].some(key => order[key] !== undefined && !date(order[key]))) return false;
    if (order.prescription !== undefined) {
      const prescription = order.prescription;
      if (!obj(prescription) || !validBackupRecord('prescriptions', prescription) || prescription.customerId !== value.customerId) return false;
    }
  }
  if (value.paymentMode !== undefined && !['full', 'partial', 'unpaid'].includes(value.paymentMode as string)) return false;
  if (!optionalStrings(value, ['accountCustomerId', 'accountCustomerName', 'accountName', 'bookBy', 'reference', 'city', 'deliveryDate', 'methodDetails'])) return false;
  if (typeof value.accountName === 'string' && value.accountName.length > 150) return false;
  if (value.noDeliveryDate !== undefined && typeof value.noDeliveryDate !== 'boolean' || value.noDeliveryDate && value.deliveryDate !== undefined) return false;
  if (value.deliveryDate !== undefined && !date(value.deliveryDate)) return false;
  if (value.pricing !== undefined) {
    const p = value.pricing;
    if (!obj(p) || !['percent', 'amount'].includes(p.discountMode as string) || !between(p.discountValue, 0, 1e10) || typeof p.gstEnabled !== 'boolean' || !between(p.gstRate, 0, 100)) return false;
  }
  if (!strings(value, ['number', 'status', 'customerName', 'customerPhone', 'notes', 'method']) || !paymentMethod(value.method) || !['draft', 'final'].includes(value.status as string) || !date(value.createdAt) || (value.finalizedAt !== undefined && !date(value.finalizedAt)) || (value.customerId !== undefined && typeof value.customerId !== 'string') || (value.prescriptionId !== undefined && typeof value.prescriptionId !== 'string') || !between(value.pendingPaid, 0, 1e10) || !obj(value.totals) || !numbers(value.totals, ['subtotal', 'discount', 'tax', 'total', 'cost']) || !Array.isArray(value.items)) return false;
  if (value.status === 'final' && (!value.items.length || !date(value.finalizedAt))) return false;
  if (!value.items.every(item => obj(item) && strings(item, ['id', 'name', 'sku']) && (item.originalSku === undefined || typeof item.originalSku === 'string') && (item.productId === undefined || typeof item.productId === 'string') && between(item.quantity, 1, 1e7) && Number.isInteger(item.quantity) && between(item.price, 0, 1e8) && between(item.cost, 0, 1e8) && between(item.discount, 0, 1e10) && !discountError(item as unknown as Database['invoices'][number]['items'][number]) && between(item.taxRate, 0, 100))) return false;
  const lines = value.items as Record<string, unknown>[];
  if (lines.some(item => !optionalStrings(item, ['kind', 'parentFrameId', 'lensCategory', 'notes']) || (typeof item.notes === 'string' && item.notes.length > 1000) || (item.kind !== undefined && !['frame', 'lens', 'item', 'service'].includes(item.kind as string)) || (item.parentFrameId && (item.kind !== 'lens' || !lines.some(frame => frame.id === item.parentFrameId && frame.kind === 'frame'))))) return false;
  if (value.pricing && value.status === 'final') {
    if (!value.customerId || !(value.bookBy as string)?.trim() || needsDelivery({ items: value.items as Database['invoices'][number]['items'] }) && !value.noDeliveryDate && !date(value.deliveryDate)) return false;
  }
  const calculated = calculate(value.items as Database['invoices'][number]['items'], value.pricing as BillPricing | undefined);
  if (value.pricing && ((value.pricing as BillPricing).discountValue > ((value.pricing as BillPricing).discountMode === 'percent' ? 100 : calculated.subtotal))) return false;
  return Object.entries(calculated).every(([key, amount]) => value.totals && (value.totals as Record<string, unknown>)[key] === amount) && (value.pendingPaid as number) <= calculated.total;
}
export function validBackupRecord(table: Table, value: unknown): value is Entry {
  if (!obj(value) || typeof value.id !== 'string' || !value.id.trim() || value.id.length > 250) return false;
  switch (table) {
    case 'products': return strings(value, ['name', 'sku', 'brand', 'description', 'category']) && !!value.name && !!value.sku && (value.skuAliases === undefined || (Array.isArray(value.skuAliases) && value.skuAliases.every(code => typeof code === 'string' && !!code.trim()))) && !!(value.category as string).trim() && (value.category as string).trim().length <= 60 && between(value.cost, 0, 1e8) && between(value.price, 0, 1e8) && between(value.stock, 0, 1e7) && Number.isInteger(value.stock) && between(value.minStock, 0, 1e7) && Number.isInteger(value.minStock) && typeof value.archived === 'boolean' && date(value.createdAt);
    case 'customers': return strings(value, ['name', 'phone', 'email', 'notes']) && !!value.name && optionalStrings(value, ['firstName', 'middleName', 'lastName', 'city', 'country', 'countryCode']) && validPhone(value) && date(value.createdAt);
    case 'prescriptions': return strings(value, ['customerId', 'pd', 'notes']) && date(value.date) && date(value.createdAt) && [value.left, value.right].every(eye => obj(eye) && strings(eye, ['sph', 'cyl', 'axis', 'add', 'va']) && optionalStrings(eye, ['pd']) && (eye.pd === undefined || eye.pd === '' || Number.isFinite(Number(eye.pd)) && Number(eye.pd) > 0));
    case 'invoices': return validInvoice(value);
    case 'payments': return strings(value, ['invoiceId', 'method']) && paymentMethod(value.method) && date(value.date) && between(value.amount, 0.01, 1e10) && (value.kind === undefined || value.kind === 'refund') && (value.voidedAt === undefined || date(value.voidedAt) && typeof value.voidReason === 'string' && !!value.voidReason.trim()) && optionalStrings(value, ['replacesId', 'voidReason']);
    case 'movements': return strings(value, ['productId', 'type', 'note']) && ['Opening', 'Restock', 'Adjustment', 'Sale'].includes(value.type as string) && (value.invoiceId === undefined || typeof value.invoiceId === 'string') && date(value.date) && numbers(value, ['quantity', 'balance']) && Number.isInteger(value.quantity) && Number.isInteger(value.balance) && between(value.balance, 0, 1e7);
    case 'expenses': return strings(value, ['category', 'note', 'method']) && ['Rent', 'Electricity', 'Product related', 'Maintenance', 'Other'].includes(value.category as string) && paymentMethod(value.method) && date(value.date) && between(value.amount, 0.01, 1e8);
  }
}

/** Read only. Never writes or changes the current workspace. */
export function previewImport(payload: unknown, current: Database, range: DateRange): ImportPreview {
  if (!validRange(range) || (range.from && !date(range.from)) || (range.to && !date(range.to))) throw new Error('Choose a valid date range.');
  if (!obj(payload) || !obj(payload.metadata) || payload.metadata.application !== 'Patel Optics' || payload.metadata.schemaVersion !== 1) throw new Error('Choose a valid Patel Optics JSON backup.');
  const records = payload.metadata.complete === true ? payload.database : payload.records;
  if (!obj(records)) throw new Error('Backup records are missing.');
  const selected = Object.fromEntries(tables.map(table => [table, []])) as unknown as Record<Table, Entry[]>;
  const duplicates = Object.fromEntries(tables.map(table => [table, 0])) as Record<Table, number>;
  const conflicts: string[] = [];
  const blockedBills = new Set<string>();
  const limited = !!range.from || !!range.to;
  const dates: Record<Table, (row: Record<string, unknown>) => unknown> = { products: row => row.createdAt, customers: row => row.createdAt, prescriptions: row => row.date, invoices: row => row.finalizedAt || row.createdAt, payments: row => row.date, movements: row => row.date, expenses: row => row.date };
  const source = new Map<Table, Map<string, Entry>>();
  for (const table of tables) {
    const list = records[table];
    if (!Array.isArray(list)) throw new Error(`Backup is missing ${table}.`);
    const seen = new Set<string>(); const entries = new Map<string, Entry>(); source.set(table, entries);
    for (const raw of list) {
      if (!validBackupRecord(table, raw)) throw new Error(`Backup has an invalid ${table} record.`);
      if (seen.has(raw.id)) throw new Error(`Backup contains duplicate ${table} identifiers.`);
      seen.add(raw.id);
      entries.set(raw.id, raw);
      if (limited) {
        const key = dateKey(dates[table](raw as unknown as Record<string, unknown>) as string);
        if ((range.from && key < range.from) || (range.to && key > range.to)) continue;
      }
      if (current[table].some(row => row.id === raw.id)) { duplicates[table]++; if ((table === 'payments' || table === 'invoices') && stableBackupJson(current[table].find(row => row.id === raw.id)) !== stableBackupJson(raw)) { blockedBills.add(table === 'payments' ? (raw as Database['payments'][number]).invoiceId : raw.id); conflicts.push(`${table} ${raw.id}: existing record differs. Add-only import cannot overwrite bill/payment history; use a verified full restore to recover a complete version.`); } continue; }
      if (table === 'customers' && current.customers.some(row => samePhone(row, raw as Customer) && row.name.trim().toLowerCase() === (raw as Customer).name.trim().toLowerCase())) { conflicts.push(`Customer ${raw.id}: name and phone already used by another record.`); continue; }
      if (table === 'products' && current.products.some(row => skuCodesOverlap(row, raw as Database['products'][number]))) { conflicts.push(`Product ${raw.id}: SKU already used by another record.`); continue; }
      if (table === 'invoices' && (raw as Database['invoices'][number]).status === 'final' && current.invoices.some(row => row.status === 'final' && billNumberKey(row.number) === billNumberKey((raw as Database['invoices'][number]).number))) { conflicts.push(`Invoice ${raw.id}: bill number already used by another record.`); continue; }
      selected[table].push(raw);
    }
  }
  for (const table of ['customers', 'products', 'invoices'] as const) {
    const used = new Set<string>();
    selected[table] = selected[table].filter(entry => {
      const natural = table === 'customers' ? customerKey(entry as Customer) : table === 'products' ? (entry as Database['products'][number]).sku.trim().toLowerCase() : (entry as Database['invoices'][number]).status === 'final' ? billNumberKey((entry as Database['invoices'][number]).number) : '';
      const keys = table === 'products' ? productCodes(entry as Database['products'][number]).map(code => code.trim().toLowerCase()) : natural ? [natural] : [];
      if (keys.some(key => used.has(key))) { conflicts.push(`${table} ${entry.id}: duplicate value within the backup.`); return false; }
      keys.forEach(key => used.add(key));
      return true;
    });
  }
  const naturalConflict = (table: Table, entry: Entry) => {
    if (table === 'customers') return [...current.customers, ...selected.customers].some(row => row.id !== entry.id && customerKey(row as Customer) === customerKey(entry as Customer));
    if (table === 'products') return [...current.products, ...selected.products].some(row => row.id !== entry.id && skuCodesOverlap(row as Database['products'][number], entry as Database['products'][number]));
    if (table === 'invoices' && (entry as Database['invoices'][number]).status === 'final') return [...current.invoices, ...selected.invoices].some(row => row.id !== entry.id && (row as Database['invoices'][number]).status === 'final' && billNumberKey((row as Database['invoices'][number]).number) === billNumberKey((entry as Database['invoices'][number]).number));
    return false;
  };
  const dependencies = (table: Table, entry: Entry): [Table, string][] => {
    if (table === 'prescriptions') return [['customers', (entry as Database['prescriptions'][number]).customerId]];
    if (table === 'payments') return [['invoices', (entry as Database['payments'][number]).invoiceId]];
    if (table === 'movements') { const row = entry as Database['movements'][number]; return [['products', row.productId], ...(row.invoiceId ? [['invoices', row.invoiceId] as [Table, string]] : [])]; }
    if (table === 'invoices') { const row = entry as Database['invoices'][number]; return [...(row.customerId ? [['customers', row.customerId] as [Table, string]] : []), ...(row.accountCustomerId ? [['customers', row.accountCustomerId] as [Table, string]] : []), ...(row.prescriptionId ? [['prescriptions', row.prescriptionId] as [Table, string]] : []), ...row.items.flatMap(item => item.productId ? [['products', item.productId] as [Table, string]] : [])]; }
    return [];
  };
  // Include related master records from outside the date range where needed; reject missing or ambiguous references.
  const ensureRelated = (table: Table, id: string, trail: Set<string>): boolean => {
    if (table === 'invoices' && blockedBills.has(id)) return false;
    const existing = current[table].find(entry => entry.id === id);
    if (existing) {
      const incoming = source.get(table)?.get(id);
      if (table === 'invoices' && incoming) {
        const a = existing as Database['invoices'][number], b = incoming as Database['invoices'][number];
        if (a.number !== b.number || a.status !== b.status || a.customerId !== b.customerId || a.totals.total !== b.totals.total) return false;
      }
      return true;
    }
    const key = `${table}/${id}`;
    if (trail.has(key)) return false;
    const entry = selected[table].find(value => value.id === id) || source.get(table)?.get(id);
    if (!entry || naturalConflict(table, entry)) return false;
    const next = new Set(trail).add(key);
    if (!dependencies(table, entry).every(([target, targetId]) => ensureRelated(target, targetId, next))) return false;
    if (table === 'invoices') {
      const invoice = entry as Database['invoices'][number];
      const prescription = invoice.prescriptionId && [...current.prescriptions, ...selected.prescriptions as Database['prescriptions']].find(row => row.id === invoice.prescriptionId);
      if (invoice.prescriptionId && (!prescription || !invoice.customerId || prescription.customerId !== invoice.customerId)) return false;
    }
    if (!selected[table].some(value => value.id === id)) selected[table].push(entry);
    return true;
  };
  for (const table of ['prescriptions', 'invoices', 'payments', 'movements'] as const) {
    selected[table] = selected[table].filter(entry => {
      if (!ensureRelated(table, entry.id, new Set())) { conflicts.push(`${table} ${entry.id}: a related record is missing or conflicts with an existing record.`); return false; }
      return true;
    });
  }
  const invoices = [...current.invoices, ...(selected.invoices as Database['invoices'])];
  const totals = new Map<string, number>();
  for (const payment of current.payments) totals.set(payment.invoiceId, (totals.get(payment.invoiceId) || 0) + paymentValue(payment));
  const ledger = [...current.payments, ...selected.payments as Database['payments']];
  const correctedBills = new Set(ledger.filter(payment => payment.kind === 'refund' || payment.voidedAt).map(payment => payment.invoiceId));
  selected.payments = selected.payments.filter(entry => {
    const payment = entry as Database['payments'][number], invoice = invoices.find(row => row.id === payment.invoiceId);
    const paid = Math.round((correctedBills.has(payment.invoiceId) ? ledger.filter(row => row.invoiceId === payment.invoiceId).reduce((sum, row) => sum + paymentValue(row), 0) : (totals.get(payment.invoiceId) || 0) + paymentValue(payment)) * 100) / 100;
    if (!invoice || invoice.status !== 'final' || paid > invoice.totals.total || paid < 0) { conflicts.push(`payments ${payment.id}: would exceed the invoice balance, become negative or refers to a draft.`); return false; }
    totals.set(payment.invoiceId, paid); return true;
  });
  return { selected, duplicates, conflicts, total: tables.reduce((sum, table) => sum + selected[table].length, 0) };
}

/** Add eligible records only; existing rows and shop settings are never overwritten. */
export function applyImportToDraft(draft: Database, payload: unknown, range: DateRange): ImportPreview {
  const preview = previewImport(payload, draft, range);
  if (preview.total > 400) throw new Error('This import contains more than 400 records. Select a shorter date range and try again.');
  for (const table of tables) (draft[table] as Entry[]).push(...structuredClone(preview.selected[table]));
  return preview;
}
/** Restartable batches respect the same dependency order as the preview. */
export function applyImportBatch(draft: Database, payload: unknown, range: DateRange, limit = 200): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('Invalid import batch size.');
  const preview = previewImport(payload, draft, range);
  let added = 0;
  for (const table of tables) {
    if (table === 'payments') {
      const processed = new Set<string>();
      const payments = preview.selected.payments as Database['payments'];
      for (const entry of payments) {
        if (processed.has(entry.id)) continue;
        const corrected = [...draft.payments, ...payments].some(row => row.invoiceId === entry.invoiceId && (row.kind === 'refund' || row.voidedAt));
        const group = corrected ? payments.filter(row => row.invoiceId === entry.invoiceId) : [entry];
        if (group.length > limit) throw new Error('This payment correction needs a verified full restore; it cannot be split across import batches.');
        if (group.length > limit - added) break;
        draft.payments.push(...structuredClone(group));
        group.forEach(row => processed.add(row.id)); added += group.length;
      }
    } else {
      const rows = preview.selected[table].slice(0, limit - added);
      (draft[table] as Entry[]).push(...structuredClone(rows)); added += rows.length;
    }
    if (added === limit) break;
  }
  return added;
}