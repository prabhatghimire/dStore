'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, getSettings } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Settings } from '@/lib/types';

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

function readStoredSettings(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SETTINGS_KEY);
  } catch {
    return null;
  }
}

function writeStoredSettings(settings: Settings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Cache persistence is best-effort.
  }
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
      writeStoredSettings(clean);
      return clean;
    } catch {
      setSynced(false);
      return null;
    }
  }, []);

  // Use cached numbers immediately, then refresh when a retailer is signed in.
  useEffect(() => {
    try {
      const raw = readStoredSettings();
      const cached = sanitize(raw ? JSON.parse(raw) : null);
      if (cached) setSettings(cached);
    } catch {
      // Ignore a bad cache; defaults apply.
    }
  }, []);

  useEffect(() => {
    if (status !== 'signedIn') {
      setSynced(false);
      return;
    }
    void refresh();
  }, [status, refresh]);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, synced, refresh }),
    [settings, synced, refresh],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
