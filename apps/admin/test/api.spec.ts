import {
  api,
  API_URL,
  ApiError,
  clearSession,
  errorMessage,
  getStoredUser,
  getToken,
  request,
  saveSession,
} from '../src/lib/api';
import type { AdminUser } from '../src/lib/types';

const ADMIN: AdminUser = {
  id: 'u1',
  name: 'Shop Admin',
  email: 'admin@dstore.local',
  phone: null,
  role: 'ADMIN',
};

function fakeWindow(pathname = '/') {
  const store = new Map<string, string>();
  const calls = { assigned: [] as string[], events: [] as string[] };
  const localStorage = {
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  };
  const win = {
    localStorage,
    location: {
      pathname,
      assign: (url: string) => void calls.assigned.push(url),
    },
    dispatchEvent: (event: Event) => {
      calls.events.push(event.type);
      return true;
    },
  };
  return { win, store, calls };
}

function fakeResponse(status: number, body?: unknown) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as unknown as Response;
}

describe('admin api client', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    delete (global as any).window;
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete (global as any).window;
  });

  it('exposes API_URL without a trailing slash', () => {
    expect(API_URL).toMatch(/^https?:\/\//);
    expect(API_URL.endsWith('/')).toBe(false);
  });

  it('constructs ApiError with status and details', () => {
    const err = new ApiError('Nope', 422, ['a', 'b']);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ApiError');
    expect(err.message).toBe('Nope');
    expect(err.status).toBe(422);
    expect(err.details).toEqual(['a', 'b']);
    expect(new ApiError('x', 400).details).toEqual([]);
  });

  describe('session storage', () => {
    it('is a no-op without a browser window', () => {
      expect(getToken()).toBeNull();
      expect(getStoredUser()).toBeNull();
      expect(() => saveSession('token', ADMIN)).not.toThrow();
      expect(() => clearSession()).not.toThrow();
    });

    it('saves, reads and clears the token and user', () => {
      const { win, store } = fakeWindow();
      (global as any).window = win;

      saveSession('jwt-1', ADMIN);
      expect(store.get('dstore_admin_token')).toBe('jwt-1');
      expect(getToken()).toBe('jwt-1');
      expect(getStoredUser()).toEqual(ADMIN);

      clearSession();
      expect(getToken()).toBeNull();
      expect(getStoredUser()).toBeNull();
    });

    it('ignores corrupt stored user JSON and throwing storage', () => {
      const { win, store } = fakeWindow();
      (global as any).window = win;
      store.set('dstore_admin_user', '{not-json');
      expect(getStoredUser()).toBeNull();

      win.localStorage.getItem = () => {
        throw new Error('blocked');
      };
      expect(getToken()).toBeNull();
      expect(getStoredUser()).toBeNull();
    });
  });

  describe('request', () => {
    it('GETs JSON without auth headers or a token', async () => {
      fetchMock.mockResolvedValue(fakeResponse(200, { ok: true }));
      const result = await request<{ ok: boolean }>('/health');

      expect(result).toEqual({ ok: true });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`${API_URL}/health`);
      expect(init).toMatchObject({ method: 'GET', cache: 'no-store' });
      expect(init.headers).toEqual({ Accept: 'application/json' });
      expect(init.body).toBeUndefined();
    });

    it('attaches the bearer token and JSON body for authenticated writes', async () => {
      const { win } = fakeWindow();
      (global as any).window = win;
      saveSession('jwt-2', ADMIN);
      fetchMock.mockResolvedValue(fakeResponse(200, { id: 'o1' }));

      await api.post('/orders/o1/status', { status: 'APPROVED' });

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(`${API_URL}/orders/o1/status`);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-2',
      });
      expect(init.body).toBe(JSON.stringify({ status: 'APPROVED' }));
    });

    it('skips empty query values and encodes the rest', async () => {
      fetchMock.mockResolvedValue(fakeResponse(200, { items: [] }));
      await api.get('/orders', { status: 'PLACED', search: 'ram & co', skip: 0, take: 20, retailerId: '' , x: undefined, y: null });
      expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/orders?status=PLACED&search=ram+%26+co&skip=0&take=20`);

      fetchMock.mockClear();
      await api.get('/orders', { status: '' });
      expect(fetchMock.mock.calls[0][0]).toBe(`${API_URL}/orders`);
    });

    it('supports patch and delete helpers', async () => {
      fetchMock.mockResolvedValue(fakeResponse(200, {}));
      await api.patch('/settings', { deliveryCharge: 50 });
      await api.delete('/products/p1');
      expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
      expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
    });

    it('returns null for empty bodies and tolerates non-JSON success bodies', async () => {
      fetchMock.mockResolvedValueOnce(fakeResponse(204));
      expect(await request('/ping')).toBeNull();
      fetchMock.mockResolvedValueOnce(fakeResponse(200, 'plain text'));
      expect(await request('/ping')).toBeNull();
    });

    it('wraps network failures in a friendly ApiError', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));
      await expect(request('/orders')).rejects.toMatchObject({
        name: 'ApiError',
        status: 0,
        message: 'Cannot reach the server. Check your connection and try again.',
      });
    });

    it('normalises API error payloads', async () => {
      fetchMock.mockResolvedValueOnce(fakeResponse(400, { message: 'Please give a reason for cancelling this order.' }));
      await expect(request('/orders/x/status', { method: 'POST', body: {} })).rejects.toMatchObject({
        message: 'Please give a reason for cancelling this order.',
        status: 400,
        details: [],
      });

      fetchMock.mockResolvedValueOnce(fakeResponse(500, { message: ['name must be a string', 'price must be positive'] }));
      const validation: any = await request('/products').catch((e: unknown) => e);
      expect(validation).toBeInstanceOf(ApiError);
      expect(validation.message).toBe('name must be a string');
      expect(validation.details).toEqual(['name must be a string', 'price must be positive']);

      fetchMock.mockResolvedValueOnce(fakeResponse(404, { error: 'Not Found' }));
      await expect(request('/missing')).rejects.toMatchObject({ message: 'Not Found', status: 404 });

      fetchMock.mockResolvedValueOnce(fakeResponse(400));
      await expect(request('/bad')).rejects.toMatchObject({ message: 'Request failed', status: 400 });

      fetchMock.mockResolvedValueOnce(fakeResponse(500));
      await expect(request('/crash')).rejects.toMatchObject({
        message: 'The server ran into a problem. Please try again.',
        status: 500,
      });

      fetchMock.mockResolvedValueOnce(fakeResponse(500, { message: 'Internal server error' }));
      await expect(request('/crash-with-message')).rejects.toMatchObject({
        message: 'Internal server error',
        status: 500,
      });
    });
  });

  describe('expired sessions (401)', () => {
    it('clears the session, notifies listeners and redirects to login with expired flag', async () => {
      const { win, store, calls } = fakeWindow('/orders');
      (global as any).window = win;
      saveSession('jwt-old', ADMIN);
      fetchMock.mockResolvedValue(fakeResponse(401, { message: 'Unauthorized' }));

      await expect(request('/orders')).rejects.toMatchObject({
        status: 401,
        message: 'Your session has expired. Please sign in again.',
      });
      expect(store.has('dstore_admin_token')).toBe(false);
      expect(store.has('dstore_admin_user')).toBe(false);
      expect(calls.events).toEqual(['dstore:unauthorized']);
      expect(calls.assigned).toEqual(['/login?expired=1']);
    });

    it('does not redirect when already on the login page', async () => {
      const { win, calls } = fakeWindow('/login');
      (global as any).window = win;
      fetchMock.mockResolvedValue(fakeResponse(401, { message: 'Unauthorized' }));

      await expect(request('/orders')).rejects.toThrow('Your session has expired. Please sign in again.');
      expect(calls.events).toEqual(['dstore:unauthorized']);
      expect(calls.assigned).toEqual([]);
    });

    it('passes through login failures and unauthenticated requests without expiring the session', async () => {
      const { win, calls } = fakeWindow('/login');
      (global as any).window = win;

      fetchMock.mockResolvedValueOnce(fakeResponse(401, { message: 'Invalid email or password' }));
      await expect(api.post('/auth/admin/login', { email: 'a', password: 'b' })).rejects.toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });

      fetchMock.mockResolvedValueOnce(fakeResponse(401, { message: 'Login required' }));
      await expect(request('/auth/me', { auth: false })).rejects.toMatchObject({ message: 'Login required' });

      fetchMock.mockResolvedValueOnce(fakeResponse(403, { message: 'Forbidden' }));
      await expect(request('/admin-only')).rejects.toMatchObject({ status: 403, message: 'Forbidden' });

      expect(calls.events).toEqual([]);
      expect(calls.assigned).toEqual([]);
    });
  });

  describe('errorMessage', () => {
    it('returns ApiError messages verbatim', () => {
      expect(errorMessage(new ApiError('Credit limit exceeded', 400))).toBe('Credit limit exceeded');
    });

    it('turns browser network failures into a connection hint', () => {
      expect(errorMessage(new TypeError('Failed to fetch'))).toBe('Cannot reach the server. Check your connection and try again.');
      expect(errorMessage(new Error('NetworkError when attempting to fetch resource.'))).toBe(
        'Cannot reach the server. Check your connection and try again.',
      );
      expect(errorMessage(new Error('Load failed'))).toBe('Cannot reach the server. Check your connection and try again.');
    });

    it('keeps other error messages and falls back for unknown values', () => {
      expect(errorMessage(new Error('Something specific'))).toBe('Something specific');
      expect(errorMessage('a string')).toBe('Something went wrong. Please try again.');
      expect(errorMessage(null)).toBe('Something went wrong. Please try again.');
      expect(errorMessage({ message: 'nope' })).toBe('Something went wrong. Please try again.');
    });
  });
});
