import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const DEFAULT_BASE_URL = 'http://localhost:4000/api/v1';
const TOKEN_KEY = 'dstore_retailer_token';
const REQUEST_TIMEOUT_MS = 20_000;

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');

const isWeb = Platform.OS === 'web';

let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

/** AuthContext registers a callback so a 401 anywhere signs the retailer out. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

// ------------------------------------------------------------------ token storage

async function readStoredToken(): Promise<string | null> {
  try {
    if (isWeb) return await AsyncStorage.getItem(TOKEN_KEY);
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function writeStoredToken(token: string): Promise<void> {
  memoryToken = token;
  try {
    if (isWeb) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    // Storage is best-effort; the in-memory token still works for this session.
  }
}

async function removeStoredToken(): Promise<void> {
  memoryToken = null;
  try {
    if (isWeb) await AsyncStorage.removeItem(TOKEN_KEY);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function loadToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  const stored = await readStoredToken();
  memoryToken = stored;
  return stored;
}

export async function saveToken(token: string): Promise<void> {
  await writeStoredToken(token);
}

export async function clearToken(): Promise<void> {
  await removeStoredToken();
}

// ------------------------------------------------------------------ errors

export class ApiError extends Error {
  readonly status: number;
  readonly details: string[];

  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }

  /** True when the request never reached the server (offline, DNS, timeout). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Human message for any thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.isNetworkError;
}

// ------------------------------------------------------------------ request

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Attach the bearer token (default true). */
  auth?: boolean;
}

function parseErrorBody(raw: string): { message?: string; details: string[] } {
  if (!raw) return { details: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const message = record.message;
      if (Array.isArray(message)) {
        const list = message.filter((m): m is string => typeof m === 'string');
        return { message: list[0], details: list };
      }
      if (typeof message === 'string') return { message, details: [] };
      if (typeof record.error === 'string') return { message: record.error, details: [] };
    }
  } catch {
    // Non-JSON error body (proxy, gateway); fall through to the status text.
  }
  return { details: [] };
}

const STATUS_FALLBACK: Record<number, string> = {
  400: 'Please check the details and try again.',
  401: 'Your session has expired. Please sign in again.',
  403: 'You do not have permission to do that.',
  404: 'We could not find what you were looking for.',
  409: 'This already exists.',
  429: 'Too many requests. Please wait a moment and try again.',
  500: 'The server had a problem. Please try again in a moment.',
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = auth ? await loadToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new ApiError(
      0,
      aborted
        ? 'The server took too long to respond. Please check your connection and try again.'
        : "Can't reach dStore right now. Check your internet connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => '');
  if (response.ok) {
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError(response.status, 'The server sent an unexpected response. Please try again.');
    }
  }

  if (response.status === 401) {
    if (token) {
      await removeStoredToken();
      unauthorizedHandler?.();
    }
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }

  const parsed = parseErrorBody(text);
  const message =
    parsed.message ||
    (response.status >= 500
      ? STATUS_FALLBACK[500]
      : STATUS_FALLBACK[response.status] || `Request failed (${response.status}). Please try again.`);
  throw new ApiError(response.status, message, parsed.details);
}

export const api = {
  get: <T>(path: string) => apiRequest<T>(path),
  post: <T>(path: string, body?: unknown, opts: Omit<RequestOptions, 'method' | 'body'> = {}) =>
    apiRequest<T>(path, { ...opts, method: 'POST', body: body ?? {} }),
  patch: <T>(path: string, body: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
};

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}
