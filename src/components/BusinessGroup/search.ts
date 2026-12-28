import { createContext, useState } from 'react';

const storageKey = 'businessGroupSearchValue';

export function useBusinessGroupSearch() {
  const [value, setValue] = useState(() => sessionStorage.getItem(storageKey) ?? '');
  const onChange = (next: string) => {
    setValue(next);
    sessionStorage.setItem(storageKey, next);
  };
  return { value, onChange };
}

export const BusinessGroupSearchContext = createContext<ReturnType<typeof useBusinessGroupSearch> | null>(null);
