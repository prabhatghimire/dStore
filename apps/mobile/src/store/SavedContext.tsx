import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSaved as isSavedIn, parseSaved, toggleSaved } from '../lib/saved';
import { Product } from '../types';

const SAVED_KEY = 'dstore_saved_v1';

interface SavedContextValue {
  items: Product[];
  hydrated: boolean;
  count: number;
  isSaved: (productId: string) => boolean;
  toggle: (product: Product) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const SavedContext = createContext<SavedContextValue | null>(null);

/** Device-local "save for later" list. Survives restarts; not tied to the session. */
export function SavedProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Product[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(SAVED_KEY)
      .then((raw) => {
        if (!cancelled) setItems(parseSaved(raw));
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
    AsyncStorage.setItem(SAVED_KEY, JSON.stringify(items)).catch(() => undefined);
  }, [items, hydrated]);

  const isSaved = useCallback((productId: string) => isSavedIn(items, productId), [items]);
  const toggle = useCallback((product: Product) => {
    setItems((current) => toggleSaved(current, product));
  }, []);
  const remove = useCallback((productId: string) => {
    setItems((current) => current.filter((p) => p.id !== productId));
  }, []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<SavedContextValue>(
    () => ({ items, hydrated, count: items.length, isSaved, toggle, remove, clear }),
    [items, hydrated, isSaved, toggle, remove, clear],
  );

  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export function useSaved(): SavedContextValue {
  const ctx = useContext(SavedContext);
  if (!ctx) throw new Error('useSaved must be used inside SavedProvider');
  return ctx;
}
