import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseHistory, pushHistory, removeHistory } from '../lib/searchHistory';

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
    let cancelled = false;
    AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (!cancelled) setHistory(parseHistory(raw));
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
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history)).catch(() => undefined);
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
