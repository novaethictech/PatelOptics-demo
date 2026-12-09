import type { Database, NumberBlock } from '../types';

export const businessTables = ['products', 'customers', 'prescriptions', 'invoices', 'payments', 'movements', 'expenses', 'backups'] as const;
export type BusinessTable = typeof businessTables[number];
export type BusinessRow = Database[BusinessTable][number];
export interface RecordChange { table: BusinessTable; id: string; before?: BusinessRow; after?: BusinessRow }
export interface SettingChange { key: keyof Database['settings']; before: unknown; after: unknown }
export interface PendingOperation { id: string; deviceId: string; epoch: string; createdAt: string; changes: RecordChange[]; settings: SettingChange[]; billGuards?: { id: string; number?: string; content: string; payments: string }[] }
export interface LocalWorkspace {
  version: number; deviceId: string; base: Database; view: Database; queue: PendingOperation[];
  numbers: { bills: Record<string, NumberBlock>; products?: NumberBlock }; lastSyncedAt?: string;
  conflict?: string;
}
export interface SyncStatus { phase: 'starting' | 'online' | 'offline' | 'syncing' | 'conflict' | 'error'; pending: number; message: string; lastSyncedAt?: string; durable: boolean }
export function portableDatabase(db: Database): Database {
  const copy = structuredClone(db); delete copy.localNumbers; delete copy.localPending; return copy;
}