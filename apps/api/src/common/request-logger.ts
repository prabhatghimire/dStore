import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'X-Request-Id';
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const HEALTH_PATH = '/api/v1/health';

type Next = () => void;

interface LoggedRequest {
  headers?: Record<string, string | string[] | undefined>;
  method?: string;
  originalUrl?: string;
  url?: string;
  path?: string;
  user?: { sub?: string; role?: string; retailerId?: string };
  id?: string;
  requestId?: string;
}

interface LoggedResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  on(event: 'finish', listener: () => void): void;
}

/**
 * Accept the caller's correlation id only when it is short and URL/header-safe;
 * otherwise mint a fresh UUID so log lines can never be forged or bloated.
 */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  const raw = Array.isArray(incoming) ? incoming[0] : incoming;
  const value = typeof raw === 'string' ? raw.trim() : '';
  return REQUEST_ID_PATTERN.test(value) ? value : randomUUID();
}

/** URL path without the query string, so search terms and phone numbers never reach logs. */
export function requestPath(req: LoggedRequest): string {
  const raw = req.originalUrl || req.path || req.url || '/';
  return raw.split('?')[0] || '/';
}

export interface RequestLoggerOptions {
  log?: (line: string) => void;
  now?: () => number;
}

/**
 * Express middleware: echoes or assigns `X-Request-Id` on every response and
 * writes one JSON line per finished request (`REQUEST_LOG=off` mutes the line
 * but keeps the header). `/api/v1/health` is never logged to keep probe noise out.
 */
export function createRequestLogger({
  log = (line) => process.stdout.write(`${line}\n`),
  now = () => Date.now(),
}: RequestLoggerOptions = {}) {
  return (req: LoggedRequest, res: LoggedResponse, next: Next): void => {
    const requestId = resolveRequestId(req.headers?.['x-request-id']);
    req.id = requestId;
    req.requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    const path = requestPath(req);
    if (path === HEALTH_PATH || process.env.REQUEST_LOG === 'off') {
      next();
      return;
    }

    const startedAt = now();
    res.on('finish', () => {
      const entry: Record<string, unknown> = {
        level: 'info',
        msg: 'request',
        time: new Date().toISOString(),
        requestId,
        method: req.method || 'GET',
        path,
        status: res.statusCode,
        durationMs: Math.max(0, now() - startedAt),
      };
      const user = req.user;
      if (user?.sub) entry.userId = user.sub;
      if (user?.role) entry.role = user.role;
      if (user?.retailerId) entry.retailerId = user.retailerId;
      log(JSON.stringify(entry));
    });
    next();
  };
}

export const requestLogger = createRequestLogger();
