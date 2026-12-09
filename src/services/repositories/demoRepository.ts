import type { Database } from '../../types';
import { createSeed } from '../../data/seed';

export const STORAGE_KEY = 'patel-optics-demo:sample-data:v1';
export interface BusinessRepository {
  load(): Database;
  commit(next: Database, expectedRevision: number): void;
  reset(): Database;
}
export class LocalStorageDemoRepository implements BusinessRepository {
  constructor(privateStorage: Storage = localStorage) { this.storage = privateStorage; }
  private storage: Storage;
  load() {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeed();
      this.storage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const data = JSON.parse(raw) as Database;
    if (data.schemaVersion !== 1 || !Array.isArray(data.invoices) || !Array.isArray(data.products)
      || !Array.isArray(data.customers) || !Array.isArray(data.payments) || !Array.isArray(data.prescriptions)
      || !Array.isArray(data.movements) || !Array.isArray(data.expenses) || !Array.isArray(data.backups)
      || !data.settings || !Number.isInteger(data.revision)) throw new Error('Stored data cannot be read. Existing data has been preserved. Export it before resetting the demo.');
    return data;
  }
  commit(next: Database, expectedRevision: number) {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw && (JSON.parse(raw) as Database).revision !== expectedRevision) {
      throw new Error('Data changed in another tab. Refresh this page and try again.');
    }
    try { this.storage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch { throw new Error('The browser could not save this change. Storage may be full or disabled. Export your data and free browser storage, then try again.'); }
  }
  reset() {
    const db = createSeed();
    this.storage.setItem(STORAGE_KEY, JSON.stringify(db));
    return db;
  }
}
