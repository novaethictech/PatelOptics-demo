import { useSyncExternalStore } from 'react';

const tasks = new Set<symbol>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
/** Track overlapping actions without blocking the rest of the workspace. */
export function beginLoading() {
  const task = Symbol(); tasks.add(task); notify();
  return () => { if (tasks.delete(task)) notify(); };
}
export function useLoading() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => tasks.size > 0);
}
