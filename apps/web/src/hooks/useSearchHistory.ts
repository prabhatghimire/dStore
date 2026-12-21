'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseHistory, pushHistory, removeHistory } from '@/lib/searchHistory';

const HISTORY_KEY = 'dstore_search_history_v1';

interface SearchHistoryValue {
  history: string[];
  hydrated: boolean;
  remember: (query: string) => void;
  remove: (query: string) => void;
  clear: () => void;
}

/** Device-local list of recent catalogue searches (newest first). */
export function useSearchHistory(): SearchHistoryValue {
  const [history, setHistory] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      setHistory(parseHistory(window.localStorage.getItem(HISTORY_KEY)));
    } catch {
      // Storage can be blocked; start empty.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Best-effort persistence.
    }
  }, [history, hydrated]);

  const remember = useCallback((query: string) => {
    setHistory((current) => pushHistory(current, query));
  }, []);
  const remove = useCallback((query: string) => {
    setHistory((current) => removeHistory(current, query));
  }, []);
  const clear = useCallback(() => setHistory([]), []);

  return useMemo(
    () => ({ history, hydrated, remember, remove, clear }),
    [history, hydrated, remember, remove, clear],
  );
}
