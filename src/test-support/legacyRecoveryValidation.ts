import type { Database } from '../types';
import { businessTables, portableDatabase, type PendingOperation } from './legacyModel';
import { assertRelationships } from './legacyMerge';
import { calculate } from '../services/calculations';
import { stableBackupJson } from '../services/stableJson';
import { validBackupRecord } from './legacyImportValidation';

export interface RecoverySnapshot { format: 'patel-optics-recovery-v2'; createdAt: string; database: Database; pendingOperations: PendingOperation[]; sha256: string }
export function canonicalDatabase(value: Database) {
  const db = portableDatabase(value);
  for (const table of businessTables) (db[table] as { id: string }[]).sort((a, b) => a.id.localeCompare(b.id));
  return db;
}
export async function contentHash(value: unknown) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stableBackupJson(value)));
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function object(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function strings(value: Record<string, unknown>, fields: string[]) { return fields.every(field => typeof value[field] === 'string'); }
/** Validates shape, money, identifiers and relationships before any recovery writes. */
export function validateRecoveryDatabase(value: unknown): Database {
  if (!object(value) || value.schemaVersion !== 1 || !Number.isInteger(value.revision) || Number(value.revision) < 0 || typeof value.seededAt !== 'string' || !Number.isFinite(Date.parse(value.seededAt)) || !object(value.settings)) throw new Error('This is not a complete Patel Optics workspace.');
  const settings = value.settings;
  if (!strings(settings, ['name', 'owner', 'address', 'phone', 'email', 'gstin', 'logo', 'invoicePrefix', 'paymentMethod', 'footer', 'theme']) || !settings.name || !settings.owner || ['compact', 'notifications', 'taxEnabled'].some(key => typeof settings[key] !== 'boolean') || typeof settings.taxRate !== 'number' || !Number.isFinite(settings.taxRate)) throw new Error('Recovery shop settings are invalid.');
  let count = 0;
  for (const table of businessTables) {
    if (!Array.isArray(value[table]) || (value[table] as unknown[]).some(row => !object(row) || typeof row.id !== 'string' || !row.id || row.id.length > 300)) throw new Error(`Recovery ${table} records are invalid.`);
    count += (value[table] as unknown[]).length;
  }
  if (count > 200_000) throw new Error('This recovery contains too many records for this device.');
  const db = canonicalDatabase(value as unknown as Database);
  for (const table of businessTables) if (table !== 'backups') for (const row of db[table]) if (!validBackupRecord(table, row)) throw new Error(`Recovery ${table} contains an invalid record.`);
  for (const backup of db.backups) if (!strings(backup as unknown as Record<string, unknown>, ['date', 'filename', 'format', 'scope']) || !Number.isFinite(backup.size) || backup.size < 0) throw new Error('A backup history record is invalid.');
  for (const customer of db.customers) if (!strings(customer as unknown as Record<string, unknown>, ['name', 'phone', 'email', 'notes', 'createdAt'])) throw new Error('A customer is incomplete.');
  for (const product of db.products) if (!strings(product as unknown as Record<string, unknown>, ['name', 'sku', 'brand', 'category', 'description', 'createdAt']) || ![product.cost, product.price, product.stock, product.minStock].every(number => typeof number === 'number' && Number.isFinite(number) && number >= 0) || typeof product.archived !== 'boolean') throw new Error('A product is incomplete.');
  for (const rx of db.prescriptions) if (!rx.date || !rx.customerId || !rx.left || !rx.right || [rx.left, rx.right].some(eye => !strings(eye as unknown as Record<string, unknown>, ['sph', 'cyl', 'axis', 'add', 'va']))) throw new Error('A prescription is incomplete.');
  for (const invoice of db.invoices) {
    if (!['draft', 'final'].includes(invoice.status) || !strings(invoice as unknown as Record<string, unknown>, ['number', 'customerName', 'customerPhone', 'createdAt', 'notes', 'method']) || !Array.isArray(invoice.items) || !object(invoice.totals) || !Number.isFinite(invoice.pendingPaid)) throw new Error('A bill is incomplete.');
    for (const item of invoice.items) if (!item || !strings(item as unknown as Record<string, unknown>, ['id', 'name', 'sku']) || ![item.quantity, item.price, item.cost, item.discount, item.taxRate].every(number => typeof number === 'number' && Number.isFinite(number) && number >= 0) || !Number.isInteger(item.quantity) || item.quantity < 1) throw new Error(`Bill ${invoice.number} has an invalid item.`);
    const totals = calculate(invoice.items, invoice.pricing);
    if (Object.keys(totals).some(key => !Number.isFinite(invoice.totals[key as keyof typeof totals]) || Math.abs(totals[key as keyof typeof totals] - invoice.totals[key as keyof typeof totals]) > .005)) throw new Error(`Bill ${invoice.number} totals failed verification.`);
  }
  for (const payment of db.payments) if (!payment.invoiceId || !payment.date || !payment.method || !Number.isFinite(payment.amount) || payment.amount <= 0) throw new Error('A payment is invalid.');
  for (const expense of db.expenses) if (!expense.date || !expense.method || !expense.category || typeof expense.note !== 'string' || !Number.isFinite(expense.amount) || expense.amount <= 0) throw new Error('An expense is invalid.');
  for (const movement of db.movements) if (!movement.productId || !movement.date || !Number.isFinite(movement.quantity) || !Number.isFinite(movement.balance) || movement.balance < 0) throw new Error('A stock movement is invalid.');
  assertRelationships(db);
  return db;
}
export async function createRecoverySnapshot(database: Database, pendingOperations: PendingOperation[] = [], createdAt = new Date().toISOString()): Promise<RecoverySnapshot> {
  const core = { format: 'patel-optics-recovery-v2' as const, createdAt, database: canonicalDatabase(database), pendingOperations: structuredClone(pendingOperations) };
  return { ...core, sha256: await contentHash(core) };
}
export async function verifyRecoverySnapshot(value: unknown): Promise<RecoverySnapshot> {
  if (!object(value) || value.format !== 'patel-optics-recovery-v2' || typeof value.createdAt !== 'string' || typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256) || !Array.isArray(value.pendingOperations)) throw new Error('Recovery snapshot format is invalid.');
  const { sha256, ...core } = value;
  if (await contentHash(core) !== sha256) throw new Error('Recovery integrity check failed. This file is incomplete or changed.');
  validateRecoveryDatabase(value.database);
  return value as unknown as RecoverySnapshot;
}