import type {
  AppNotification,
  CategoryListResponse,
  KhataStatement,
  Order,
  OrderListResponse,
  OrderPaymentMethod,
  OrderStatus,
  NotificationListResponse,
  Product,
  ProductListResponse,
  Retailer,
  Settings,
  User,
} from './types';

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

const TOKEN_KEY = 'dstore_retailer_token';
const USER_KEY = 'dstore_retailer_user';

/** Endpoints that never carry a retailer session (sign-in and registration). */
export const PUBLIC_AUTH_PATHS = ['/auth/otp/request', '/auth/otp/verify', '/auth/register'];

export class ApiError extends Error {
  status: number;
  details: string[];

  constructor(message: string, status: number, details: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  auth?: boolean;
}

// ------------------------------------------------------------- session storage

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function saveToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage can fail in private mode; the caller still holds the token in state.
  }
}

export function saveSession(token: string, user: User): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Best-effort persistence.
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Best-effort cleanup.
  }
}

// ------------------------------------------------------------------- requests

export function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
  return `${url}${buildQuery(query)}`;
}

function normaliseError(payload: unknown, status: number): ApiError {
  let message =
    status >= 500 ? 'The server ran into a problem. Please try again.' : 'Request failed';
  const details: string[] = [];
  if (payload && typeof payload === 'object') {
    const body = payload as { message?: unknown; error?: unknown };
    if (Array.isArray(body.message)) {
      details.push(...body.message.map(String));
      message = details[0] ?? message;
    } else if (typeof body.message === 'string') {
      message = body.message;
    } else if (typeof body.error === 'string') {
      message = body.error;
    }
  }
  return new ApiError(message, status, details);
}

/** Human-readable message from any thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) {
    if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
      return 'Cannot reach the server. Check your connection and try again.';
    }
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    if (res.status === 401 && auth && !PUBLIC_AUTH_PATHS.includes(path)) {
      clearSession();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('dstore:unauthorized'));
        if (window.location.pathname !== '/login') {
          window.location.assign('/login?expired=1');
        }
      }
      throw new ApiError('Your session has expired. Please sign in again.', 401);
    }
    throw normaliseError(payload, res.status);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, QueryValue>) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

// ------------------------------------------------------------------ auth API

export interface OtpRequestResponse {
  sent: boolean;
  /** Only returned by the API outside production (development convenience code). */
  devCode?: string;
}

export interface VerifyOtpResponse {
  token: string;
  retailer: Retailer;
}

export interface RegisterPayload {
  phone: string;
  name: string;
  shopName: string;
  address?: string;
  area?: string;
}

export interface RegisterResponse {
  status: 'PENDING';
  message: string;
}

export interface MeResponse {
  user: User;
  retailer: Retailer | null;
}

export interface UpdateProfilePayload {
  shopName?: string;
  address?: string;
  area?: string;
}

/** Step 1 of sign in: ask the API to send a 6-digit code to an approved retailer. */
export function requestOtp(phone: string): Promise<OtpRequestResponse> {
  return request<OtpRequestResponse>('/auth/otp/request', {
    method: 'POST',
    body: { phone },
    auth: false,
  });
}

/** Step 2 of sign in: exchange phone + code for a 7-day retailer token. */
export function verifyOtp(phone: string, code: string): Promise<VerifyOtpResponse> {
  return request<VerifyOtpResponse>('/auth/otp/verify', {
    method: 'POST',
    body: { phone, code },
    auth: false,
  });
}

/** Request a new retailer account (lands in PENDING until the office approves it). */
export function registerRetailer(payload: RegisterPayload): Promise<RegisterResponse> {
  return request<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: payload,
    auth: false,
  });
}

/** Validate the stored token and load the current user + retailer status. */
export function fetchMe(): Promise<MeResponse> {
  return api.get<MeResponse>('/auth/me');
}

/** Full shop profile with order stats (includes credit figures). */
export function fetchProfile(): Promise<Retailer> {
  return api.get<Retailer>('/me/profile');
}

/** Shop name, address and area are self-service; PAN/VAT and limits are office-controlled. */
export function updateProfile(payload: UpdateProfilePayload): Promise<Retailer> {
  return api.patch<Retailer>('/me/profile', payload);
}

// --------------------------------------------------------------- catalog API

export interface ProductQuery {
  search?: string;
  categoryId?: string;
  featured?: boolean;
  take?: number;
  skip?: number;
}

/** Active categories with product counts. */
export function listCategories(): Promise<CategoryListResponse> {
  return api.get<CategoryListResponse>('/categories');
}

export function listProducts(query: ProductQuery = {}): Promise<ProductListResponse> {
  return api.get<ProductListResponse>('/products', {
    search: query.search?.trim() || undefined,
    categoryId: query.categoryId || undefined,
    featured: query.featured ? 'true' : undefined,
    take: query.take,
    skip: query.skip,
  });
}

export function getProduct(id: string): Promise<Product> {
  return api.get<Product>(`/products/${encodeURIComponent(id)}`);
}

/** Store-wide numbers: delivery charge, free-delivery threshold, minimum order value, notice. */
export function getSettings(): Promise<Settings> {
  return api.get<Settings>('/settings');
}

export const DEFAULT_SETTINGS: Settings = {
  deliveryCharge: 100,
  freeDeliveryAbove: 5000,
  minOrderValue: 1000,
  storeNotice: '',
  officePhone: '',
};

// ---------------------------------------------------------------- orders API

export interface CreateOrderPayload {
  items: { productId: string; qty: number }[];
  paymentMethod: OrderPaymentMethod;
  notes?: string;
  /** ISO timestamp; the API keeps the UTC date part as the requested delivery date. */
  deliveryDate?: string;
}

export interface OrdersQuery {
  status?: OrderStatus | 'ALL';
  search?: string;
  take?: number;
  skip?: number;
}

/** Place an order. Never optimistic — the server validates stock, MOQ, minimum value and credit. */
export function createOrder(payload: CreateOrderPayload): Promise<Order> {
  return api.post<Order>('/orders', payload);
}

export function listOrders(query: OrdersQuery = {}): Promise<OrderListResponse> {
  return api.get<OrderListResponse>('/me/orders', {
    status: query.status && query.status !== 'ALL' ? query.status : undefined,
    search: query.search?.trim() || undefined,
    take: query.take,
    skip: query.skip,
  });
}

export function getOrder(id: string): Promise<Order> {
  return api.get<Order>(`/me/orders/${encodeURIComponent(id)}`);
}

// ------------------------------------------------------- notifications API

export interface NotificationsQuery {
  take?: number;
  skip?: number;
}

export function listNotifications(query: NotificationsQuery = {}): Promise<NotificationListResponse> {
  return api.get<NotificationListResponse>('/me/notifications', {
    take: query.take,
    skip: query.skip,
  });
}

export function markNotificationRead(id: string): Promise<AppNotification> {
  return api.patch<AppNotification>(`/me/notifications/${encodeURIComponent(id)}/read`, {});
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return api.post<{ updated: number }>('/me/notifications/read-all');
}

// ---------------------------------------------------------------- khata API

export interface KhataQuery {
  take?: number;
  skip?: number;
}

/**
 * Khata statement: balance, credit limit, pending credit (open CREDIT orders not yet
 * dispatched), available credit and ledger entries newest-first.
 */
export function getKhata(query: KhataQuery = {}): Promise<KhataStatement> {
  return api.get<KhataStatement>('/me/khata', { take: query.take, skip: query.skip });
}
