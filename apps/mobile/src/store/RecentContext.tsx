import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { parseRecent, pushRecent } from '../lib/recent';
import { Product } from '../types';

const RECENT_KEY = 'dstore_recent_v1';

interface RecentContextValue {
  items: Product[];
  hydrated: boolean;
  remember: (product: Product) => void;
  clear: () => void;
}

const RecentContext = createContext<RecentContextValue | null>(null);

/** Device-local list of recently opened products (newest first). */
export function RecentProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Product[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(RECENT_KEY)
      .then((raw) => {
        if (!cancelled) setItems(parseRecent(raw));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(items)).catch(() => undefined);
  }, [items, hydrated]);

  const remember = useCallback((product: Product) => {
    setItems((current) => pushRecent(current, product));
  }, []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<RecentContextValue>(
    () => ({ items, hydrated, remember, clear }),
    [items, hydrated, remember, clear],
  );

  return <RecentContext.Provider value={value}>{children}</RecentContext.Provider>;
}

export function useRecent(): RecentContextValue {
  const ctx = useContext(RecentContext);
  if (!ctx) throw new Error('useRecent must be used inside RecentProvider');
  return ctx;
}
