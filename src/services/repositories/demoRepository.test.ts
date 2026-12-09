import { describe, expect, it } from 'vitest';
import { LocalStorageDemoRepository, STORAGE_KEY } from './demoRepository';

class MemoryStorage implements Storage {
  entries = new Map<string, string>();
  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  key(index: number) { return [...this.entries.keys()][index] || null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) { this.entries.set(key, value); }
}
describe('local repository', () => {
  it('persists and reloads committed data', () => {
    const storage = new MemoryStorage(); const repo = new LocalStorageDemoRepository(storage);
    const db = repo.load(); db.settings.owner = 'Demo Tester'; db.revision++;
    repo.commit(db, 0);
    expect(new LocalStorageDemoRepository(storage).load().settings.owner).toBe('Demo Tester');
    expect(storage.length).toBe(1);
  });
  it('rejects a known stale revision instead of overwriting it', () => {
    const repo = new LocalStorageDemoRepository(new MemoryStorage());
    const db = repo.load(); db.revision++;
    repo.commit(db, 0);
    expect(() => repo.commit(db, 0)).toThrow('another tab');
  });
  it('retains corrupt data until an explicit reset', () => {
    const storage = new MemoryStorage(); const repo = new LocalStorageDemoRepository(storage);
    storage.setItem(STORAGE_KEY, 'invalid data');
    expect(() => repo.load()).toThrow();
    expect(storage.getItem(STORAGE_KEY)).toBe('invalid data');
    const reset = repo.reset();
    expect(reset.products).toHaveLength(60);
    expect(repo.load()).toEqual(reset);
  });
  it('surfaces a failed storage write', () => {
    const storage = new MemoryStorage(); const repo = new LocalStorageDemoRepository(storage); const db = repo.load();
    storage.setItem = () => { throw new Error('Quota exceeded'); };
    expect(() => repo.commit({ ...db, revision: 1 }, 0)).toThrow('could not save');
    expect(repo.load().revision).toBe(0);
  });
});
