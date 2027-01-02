import { useMemo, useState, useSyncExternalStore } from 'react';
import type { OptionsType } from '../components/LogsViewer/types';

export const DEFAULT_TOP_NUMBER = 5;
export const MAX_TOP_NUMBER = 100;

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isValidTopNumber(value: unknown): value is number {
  return isPositiveInteger(value) && value <= MAX_TOP_NUMBER;
}

export function normalizeTopNumber(value: unknown) {
  // Older versions allowed larger limits. Keep the closest supported value.
  return isPositiveInteger(value) ? Math.min(value, MAX_TOP_NUMBER) : DEFAULT_TOP_NUMBER;
}

// Storage events only reach other windows. Notify mounted sidebars in this window too.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function notifyFieldTopNumberChange() {
  listeners.forEach((listener) => listener());
}

export default function useFieldTopNumber(cacheKey: string) {
  return useSyncExternalStore(subscribe, () => {
    try {
      const options = localStorage.getItem(`${cacheKey}@options`);
      return normalizeTopNumber(options && JSON.parse(options)?.topNumber);
    } catch {
      return DEFAULT_TOP_NUMBER;
    }
  });
}

// Other viewer options remain local to a query tab. Keep Top N in sync across tabs
// so saving an unrelated option cannot overwrite a newer field limit.
export function useLogOptionsWithTopNumber(cacheKey: string, readOptions: (key: string) => OptionsType) {
  const [options, setOptions] = useState(() => readOptions(cacheKey));
  const topNumber = useFieldTopNumber(cacheKey);
  const current = useMemo(() => ({ ...options, topNumber }), [options, topNumber]);
  return [current, setOptions] as const;
}
