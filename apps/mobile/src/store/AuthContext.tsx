import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  fetchMe,
  fetchProfile,
  updateProfile as apiUpdateProfile,
  UpdateProfilePayload,
} from '../api/auth';
import {
  clearToken,
  errorMessage,
  isApiError,
  loadToken,
  saveToken,
  setUnauthorizedHandler,
} from '../api/client';
import { registerDeviceForPush, resetPushRegistration } from '../lib/notifications';
import { Retailer, User } from '../types';

export type AuthStatus =
  | 'bootstrapping'
  | 'signedOut'
  | 'signedIn'
  | 'pending'
  | 'suspended'
  | 'offline';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  retailer: Retailer | null;
  /** Retailer with stats from GET /me/profile; falls back to `retailer`. */
  profile: Retailer | null;
  /** One-off message for the sign-in screen (session expired, signed out, etc.). */
  notice: string | null;
  /** Why bootstrap is stuck in `offline`. */
  error: string | null;
}

interface AuthContextValue extends AuthState {
  signInWithToken: (token: string) => Promise<void>;
  signOut: (notice?: string) => Promise<void>;
  retryBootstrap: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateMyProfile: (payload: UpdateProfilePayload) => Promise<Retailer>;
  clearNotice: () => void;
}

const INITIAL: AuthState = {
  status: 'bootstrapping',
  user: null,
  retailer: null,
  profile: null,
  notice: null,
  error: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Keep profile-only fields (stats) when a lighter retailer object arrives. */
function mergeRetailer(current: Retailer | null, next: Retailer | null): Retailer | null {
  if (!next) return current;
  if (!current || current.id !== next.id) return next;
  return { ...current, ...next, stats: next.stats ?? current.stats };
}

function statusFor(retailer: Retailer | null): AuthStatus {
  if (!retailer) return 'signedOut';
  if (retailer.status === 'PENDING') return 'pending';
  if (retailer.status === 'SUSPENDED') return 'suspended';
  return 'signedIn';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(INITIAL);
  const stateRef = useRef(state);
  stateRef.current = state;

  const signedOutState = useCallback((notice: string | null): AuthState => {
    return { ...INITIAL, status: 'signedOut', notice };
  }, []);

  /** Load the full profile (with stats) after the session is already usable. */
  const loadProfileInBackground = useCallback(async () => {
    try {
      const profile = await fetchProfile();
      setState((prev) => {
        if (!prev.user || prev.retailer?.id !== profile.id) return prev;
        const retailer = mergeRetailer(prev.retailer, profile);
        const nextStatus = statusFor(retailer);
        return {
          ...prev,
          status: nextStatus === 'signedOut' ? prev.status : nextStatus,
          retailer,
          profile,
          error: null,
        };
      });
    } catch {
      // Profile stats are a nice-to-have; the session stays usable.
    }
  }, []);

  const applyMe = useCallback(
    async (opts: { persistToken?: string; notice?: string | null; keepExistingOnNetworkError?: boolean } = {}) => {
      try {
        if (opts.persistToken) await saveToken(opts.persistToken);
        const me = await fetchMe();
        if (me.user.role !== 'RETAILER' || !me.retailer) {
          await clearToken();
          setState(signedOutState('This account cannot use the retailer app. Please contact the office.'));
          return;
        }
        const status = statusFor(me.retailer);
        if (status === 'signedOut') {
          await clearToken();
          setState(signedOutState('This account is not active. Please contact the office.'));
          return;
        }
        setState((prev) => {
          const retailer = mergeRetailer(prev.retailer?.id === me.retailer!.id ? prev.retailer : null, me.retailer);
          return {
            status,
            user: me.user,
            retailer,
            profile: retailer,
            notice: opts.notice ?? null,
            error: null,
          };
        });
        if (status === 'signedIn') void loadProfileInBackground();
      } catch (error) {
        if (isApiError(error) && error.status === 401) {
          await clearToken();
          setState(signedOutState(opts.notice ?? 'Your session has expired. Please sign in again.'));
          return;
        }
        if (opts.persistToken) {
          // A brand-new sign in must either establish the session or fail loudly.
          await clearToken();
          throw error;
        }
        if (opts.keepExistingOnNetworkError && stateRef.current.user) {
          // Already signed in and merely refreshing: keep what we have.
          return;
        }
        setState((prev) => ({
          ...prev,
          status: 'offline',
          error: errorMessage(error),
        }));
      }
    },
    [loadProfileInBackground, signedOutState],
  );

  const bootstrap = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'bootstrapping', error: null }));
    const token = await loadToken();
    if (!token) {
      setState(signedOutState(null));
      return;
    }
    await applyMe({});
  }, [applyMe, signedOutState]);

  // Initial bootstrap + 401 handler.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      // The client already removed the stored token.
      setState((prev) => {
        if (prev.status === 'signedOut' || prev.status === 'bootstrapping') return prev;
        return { ...INITIAL, status: 'signedOut', notice: 'Your session has expired. Please sign in again.' };
      });
    });
    void bootstrap();
    return () => setUnauthorizedHandler(null);
  }, [bootstrap]);

  const signInWithToken = useCallback(
    async (token: string) => {
      resetPushRegistration();
      await applyMe({ persistToken: token });
    },
    [applyMe],
  );

  const signOut = useCallback(async (notice?: string) => {
    await clearToken();
    setState(signedOutState(notice ?? null));
  }, [signedOutState]);

  const retryBootstrap = useCallback(async () => {
    await bootstrap();
  }, [bootstrap]);

  const refreshSession = useCallback(async () => {
    const current = stateRef.current;
    if (current.status !== 'signedIn') return;
    await applyMe({ keepExistingOnNetworkError: true });
  }, [applyMe]);

  const refreshProfile = useCallback(async () => {
    if (stateRef.current.status !== 'signedIn') return;
    try {
      const profile = await fetchProfile();
      setState((prev) => {
        if (!prev.user) return prev;
        return {
          ...prev,
          retailer: mergeRetailer(prev.retailer, profile),
          profile,
        };
      });
    } catch (error) {
      // A 403 usually means the office suspended the account — re-check status.
      if (isApiError(error) && error.status === 403) {
        await refreshSession();
      }
      // Network errors are non-fatal; screens keep showing the last known figures.
    }
  }, [refreshSession]);

  const updateMyProfile = useCallback(async (payload: UpdateProfilePayload) => {
    const updated = await apiUpdateProfile(payload);
    setState((prev) => ({
      ...prev,
      retailer: mergeRetailer(prev.retailer, updated),
      profile: mergeRetailer(prev.profile, updated),
    }));
    return updated;
  }, []);

  const clearNotice = useCallback(() => {
    setState((prev) => (prev.notice ? { ...prev, notice: null } : prev));
  }, []);

  // Re-check account status whenever the app returns to the foreground.
  const appState = useRef<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const cameToForeground = appState.current.match(/inactive|background/) && next === 'active';
      appState.current = next;
      if (cameToForeground && stateRef.current.status === 'signedIn') {
        void refreshSession();
      }
    });
    return () => sub.remove();
  }, [refreshSession]);

  // Register the push token once per signed-in user (stubbed send until Phase 2).
  const pushUserId = state.status === 'signedIn' ? state.user?.id ?? null : null;
  useEffect(() => {
    if (!pushUserId) return;
    void registerDeviceForPush();
  }, [pushUserId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signInWithToken,
      signOut,
      retryBootstrap,
      refreshSession,
      refreshProfile,
      updateMyProfile,
      clearNotice,
    }),
    [
      state,
      signInWithToken,
      signOut,
      retryBootstrap,
      refreshSession,
      refreshProfile,
      updateMyProfile,
      clearNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
