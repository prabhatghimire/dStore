'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, clearSession, getStoredUser, getToken, saveSession } from './api';
import type { AdminUser, LoginResponse } from './types';

interface AuthState {
  user: AdminUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setReady(true);
      return;
    }
    const cached = getStoredUser();
    if (cached) setUser(cached);

    // Confirm the token is still valid and pick up the fresh user.
    api
      .get<{ user: AdminUser }>('/auth/me')
      .then((res) => {
        if (res.user && (res.user.role === 'ADMIN' || res.user.role === 'MANAGER')) {
          setUser(res.user);
          saveSession(token, res.user);
        } else {
          clearSession();
          setUser(null);
        }
      })
      .catch(() => {
        // 401 is handled by api.ts (clear + redirect); network errors keep the cached user.
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('dstore:unauthorized', onUnauthorized);
    return () => window.removeEventListener('dstore:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<LoginResponse>('/auth/admin/login', { email, password });
    saveSession(res.token, res.user);
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    router.replace('/login');
  }, [router]);

  const value = useMemo<AuthState>(() => ({ user, ready, login, logout }), [user, ready, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
