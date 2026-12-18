'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './api';

interface ResourceState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export interface Resource<T> extends ResourceState<T> {
  reload: () => void;
  setData: (updater: T | ((current: T | null) => T | null)) => void;
}

/**
 * Small data-loading hook: runs `load` whenever `deps` change (or reload() is called),
 * ignores stale responses, and exposes loading / error / data.
 */
export function useResource<T>(load: () => Promise<T>, deps: unknown[]): Resource<T> {
  const [state, setState] = useState<ResourceState<T>>({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadRef
      .current()
      .then((data) => {
        if (seq.current === id) setState({ data, loading: false, error: null });
      })
      .catch((err) => {
        if (seq.current === id) setState({ data: null, loading: false, error: errorMessage(err) });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater: T | ((current: T | null) => T | null)) => {
    setState((s) => ({
      ...s,
      data: typeof updater === 'function' ? (updater as (c: T | null) => T | null)(s.data) : updater,
    }));
  }, []);

  return { ...state, reload, setData };
}

/** Debounces a rapidly changing value (e.g. search box). */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
