import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocation } from 'react-router-dom';

/** Per-tab list context survives opening a record and returning. Never stores business records. */
export function useListState<T>(key: string, initial: T, parameter?: string): [T, Dispatch<SetStateAction<T>>] {
  const location = useLocation();
  const override = parameter ? new URLSearchParams(location.search).get(parameter) : null;
  const [value, setValue] = useState<T>(() => {
    if (override !== null && typeof initial === 'string') return override as T;
    try {
      const saved = JSON.parse(sessionStorage.getItem(`patel-optics-demo:list:${key}`) || 'null');
      if (saved !== null && typeof saved === typeof initial && (typeof initial !== 'object' || (!Array.isArray(saved) && Object.entries(initial as object).every(([field, value]) => typeof saved[field] === typeof value)))) return saved as T;
    } catch { /* Safe default. */ }
    return initial;
  });
  useEffect(() => { try { sessionStorage.setItem(`patel-optics-demo:list:${key}`, JSON.stringify(value)); } catch { /* Filters still work in memory. */ } }, [key, value]);
  useEffect(() => { if (override !== null) setValue(override as T); }, [override]);
  return [value, setValue];
}
