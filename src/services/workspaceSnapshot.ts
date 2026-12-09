import type { Database } from '../types';
export function portableDatabase(db: Database): Database {
  const copy = structuredClone(db);
  delete copy.localNumbers;
  delete copy.localPending;
  return copy;
}
