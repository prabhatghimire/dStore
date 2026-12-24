import {
  createRequestLogger,
  REQUEST_ID_HEADER,
  requestPath,
  resolveRequestId,
} from '../../src/common/request-logger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface FakeRequest {
  headers: Record<string, string | undefined>;
  method: string;
  originalUrl: string;
  user?: { sub?: string; role?: string; retailerId?: string };
  id?: string;
  requestId?: string;
}

function makeReq(overrides: Partial<FakeRequest> = {}): FakeRequest {
  return {
    headers: {},
    method: 'GET',
    originalUrl: '/api/v1/products?search=soap&phone=9800000001',
    ...overrides,
  };
}

function makeRes(statusCode = 200) {
  const headers: Record<string, string> = {};
  const listeners: Array<() => void> = [];
  return {
    statusCode,
    headers,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    on(event: 'finish', listener: () => void) {
      if (event === 'finish') listeners.push(listener);
    },
    finish(nextStatus?: number) {
      if (nextStatus !== undefined) this.statusCode = nextStatus;
      listeners.forEach((listener) => listener());
    },
  };
}

describe('request logger middleware', () => {
  const originalLogFlag = process.env.REQUEST_LOG;

  beforeEach(() => {
    delete process.env.REQUEST_LOG;
  });

  afterEach(() => {
    if (originalLogFlag === undefined) delete process.env.REQUEST_LOG;
    else process.env.REQUEST_LOG = originalLogFlag;
  });

  describe('resolveRequestId', () => {
    it.each([
      'e2e-req_1.abc',
      '6fec7ca3-e57e-4110-952c-bd2f26496c9f',
      'a'.repeat(64),
    ])('accepts the caller id %p', (value) => {
      expect(resolveRequestId(value)).toBe(value);
    });

    it.each([
      undefined,
      '',
      'has space',
      'slash/inside',
      'a'.repeat(65),
      ['bad id'],
    ])('replaces %p with a fresh UUID', (value) => {
      const id = resolveRequestId(value as string | string[] | undefined);
      expect(id).toMatch(UUID);
    });

    it('uses the first header when an array is supplied', () => {
      expect(resolveRequestId(['first-id', 'second-id'])).toBe('first-id');
    });
  });

  describe('requestPath', () => {
    it('drops the query string and falls back to root', () => {
      expect(requestPath({ originalUrl: '/api/v1/products?search=soap' })).toBe('/api/v1/products');
      expect(requestPath({})).toBe('/');
    });
  });

  it('assigns and echoes a request id, then logs one JSON line on finish', () => {
    let clock = 1_000;
    const lines: string[] = [];
    const middleware = createRequestLogger({ log: (line) => lines.push(line), now: () => clock });
    const req = makeReq();
    const res = makeRes();
    let nextCalls = 0;

    middleware(req, res, () => {
      nextCalls += 1;
    });

    expect(nextCalls).toBe(1);
    expect(req.id).toMatch(UUID);
    expect(req.requestId).toBe(req.id);
    expect(res.headers['x-request-id']).toBe(req.id);
    expect(lines).toHaveLength(0);

    clock = 1_037;
    res.finish(201);

    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({
      level: 'info',
      msg: 'request',
      requestId: req.id,
      method: 'GET',
      path: '/api/v1/products',
      status: 201,
      durationMs: 37,
    });
    expect(new Date(entry.time).toString()).not.toBe('Invalid Date');
    expect(lines[0]).not.toContain('soap');
    expect(lines[0]).not.toContain('9800000001');
    expect(entry).not.toHaveProperty('userId');
    expect(entry).not.toHaveProperty('role');
  });

  it('keeps a safe caller id and attaches the signed-in user summary', () => {
    const lines: string[] = [];
    const middleware = createRequestLogger({ log: (line) => lines.push(line), now: () => 50 });
    const req = makeReq({
      headers: { 'x-request-id': ' trace-123 ' },
      method: 'POST',
      originalUrl: '/api/v1/orders',
      user: { sub: 'user-1', role: 'RETAILER', retailerId: 'shop-1' },
    });
    const res = makeRes();

    middleware(req, res, () => undefined);
    res.finish(201);

    expect(res.headers['x-request-id']).toBe('trace-123');
    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({
      requestId: 'trace-123',
      method: 'POST',
      path: '/api/v1/orders',
      status: 201,
      durationMs: 0,
      userId: 'user-1',
      role: 'RETAILER',
      retailerId: 'shop-1',
    });
  });

  it('never leaks the bearer token or query string into the log line', () => {
    const lines: string[] = [];
    const middleware = createRequestLogger({ log: (line) => lines.push(line), now: () => 10 });
    const req = makeReq({
      headers: { authorization: 'Bearer super-secret-token', 'x-request-id': 'bad id' },
      originalUrl: '/api/v1/products?search=secret',
    });
    const res = makeRes();

    middleware(req, res, () => undefined);
    res.finish(200);

    expect(lines[0]).not.toContain('super-secret-token');
    expect(lines[0]).not.toContain('secret');
    expect(JSON.parse(lines[0]).requestId).toMatch(UUID);
  });

  it('skips health probes but still sets the request id header', () => {
    const lines: string[] = [];
    const middleware = createRequestLogger({ log: (line) => lines.push(line), now: () => 0 });
    const req = makeReq({ originalUrl: '/api/v1/health' });
    const res = makeRes();

    middleware(req, res, () => undefined);
    res.finish(200);

    expect(lines).toHaveLength(0);
    expect(res.headers[REQUEST_ID_HEADER.toLowerCase()]).toMatch(UUID);
  });

  it('mutes the log line when REQUEST_LOG=off but keeps the header and next()', () => {
    process.env.REQUEST_LOG = 'off';
    const lines: string[] = [];
    const middleware = createRequestLogger({ log: (line) => lines.push(line) });
    const req = makeReq({ headers: { 'x-request-id': 'muted-1' } });
    const res = makeRes();
    let nextCalls = 0;

    middleware(req, res, () => {
      nextCalls += 1;
    });
    res.finish(200);

    expect(nextCalls).toBe(1);
    expect(res.headers['x-request-id']).toBe('muted-1');
    expect(lines).toHaveLength(0);
  });
});
