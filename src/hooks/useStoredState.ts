import { useState } from 'react';

/** State remembered in this browser only (who's logging on this device, last mode). */
export function useStoredState<T extends string>(key: string, fallback: T, valid: (v: string) => v is T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(key);
      return v != null && valid(v) ? v : fallback;
    } catch {
      return fallback;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try { localStorage.setItem(key, v); } catch { /* storage unavailable: keep in memory only */ }
  };
  return [value, set];
}
