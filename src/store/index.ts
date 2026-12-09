import { useSyncExternalStore } from 'react';
import type { Database } from '../types';
import { createSeed } from '../data/seed';
import { LocalStorageDemoRepository, STORAGE_KEY } from '../services/repositories/demoRepository';
import { assignPermanentBillNumbers } from '../services/billSeries';
import { assignPermanentProductSkus } from '../services/productSeries';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
export let storageError = '';
let repository: LocalStorageDemoRepository | undefined;
let database: Database;
try {
  repository = new LocalStorageDemoRepository();
  database = repository.load();
} catch {
  repository = undefined;
  database = createSeed();
  storageError = 'Session mode: browser storage is unavailable. Changes last until this page closes.';
}
export const getDatabase = () => database;
export function subscribeDatabase(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function useDatabase() { return useSyncExternalStore(subscribeDatabase, getDatabase); }
export function useDemoStorageError() { return useSyncExternalStore(subscribeDatabase, () => storageError); }
export async function updateDatabase(operation: (draft: Database) => void) {
  try {
    const before = repository ? repository.load() : database;
    const next = structuredClone(before);
    operation(next);
    assignPermanentProductSkus(next, new Set(next.products.map(row => row.id)));
    assignPermanentBillNumbers(next, new Set(next.invoices.map(row => row.id)));
    next.settings.name = 'Patel Optics - Demo';
    next.revision = before.revision + 1;
    repository?.commit(next, before.revision);
    database = next;
    if (repository) storageError = '';
    emit();
  } catch (error) {
    storageError = error instanceof Error ? error.message : 'This demo change could not be saved.';
    emit();
    throw error;
  }
}
export function resetDemoData() {
  const next = repository ? repository.reset() : createSeed();
  database = next;
  if (repository) storageError = '';
  emit();
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !repository) return;
  try { database = repository.load(); storageError = ''; emit(); }
  catch { storageError = 'Demo data changed in another tab. Reload or reset the sample data.'; emit(); }
});
