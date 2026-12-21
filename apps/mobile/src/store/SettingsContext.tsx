import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, getSettings } from '../api/catalog';
import { Settings } from '../types';
import { useAuth } from './AuthContext';

const SETTINGS_KEY = 'dstore_settings_v1';

interface SettingsContextValue {
  settings: Settings;
  /** True once fresh settings came back from the API this session. */
  synced: boolean;
  refresh: () => Promise<Settings | null>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function sanitize(value: unknown): Settings | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Record<string, unknown>;
  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
  return {
    deliveryCharge: num(s.deliveryCharge, DEFAULT_SETTINGS.deliveryCharge),
    freeDeliveryAbove: num(s.freeDeliveryAbove, DEFAULT_SETTINGS.freeDeliveryAbove),
    minOrderValue: num(s.minOrderValue, DEFAULT_SETTINGS.minOrderValue),
    storeNotice: typeof s.storeNotice === 'string' ? s.storeNotice : '',
    officePhone: typeof s.officePhone === 'string' ? s.officePhone : '',
  };
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [synced, setSynced] = useState(false);

  const refresh = useCallback(async (): Promise<Settings | null> => {
    try {
      const fresh = await getSettings();
      const clean = sanitize(fresh) ?? DEFAULT_SETTINGS;
      setSettings(clean);
      setSynced(true);
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(clean)).catch(() => undefined);
      return clean;
    } catch {
      setSynced(false);
      return null;
    }
  }, []);

  // Use cached numbers immediately, then refresh when a retailer is signed in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SETTINGS_KEY);
        const cached = sanitize(raw ? JSON.parse(raw) : null);
        if (cached && !cancelled) setSettings(cached);
      } catch {
        // Ignore a bad cache; defaults apply.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status !== 'signedIn') {
      setSynced(false);
      return;
    }
    void refresh();
  }, [status, refresh]);

  const value = useMemo<SettingsContextValue>(() => ({ settings, synced, refresh }), [settings, synced, refresh]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
