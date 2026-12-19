import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * True for http origins on a loopback host (any port). Only ever used when the
 * server is running outside production — Vite picks a different port when 5173
 * is occupied, which must not break local development. Never applied in prod.
 */
export function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Normalize an allowed-origin string to a bare `protocol://host[:port]` origin. */
export function normalizeOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return value.trim().replace(/\/+$/, '');
  }
}

/**
 * CSRF hardening on top of SameSite cookies: for state-changing requests that carry
 * an Origin or Referer header, the origin must be on the API's allow-list (the same
 * list used for CORS). Requests without either header (curl, mobile apps, webhooks)
 * are unaffected — browsers always send Origin on cross-site posts.
 *
 * `allowDevLoopback` additionally trusts http loopback origins on any port —
 * intended for development only, never enabled in production.
 */
export function originCheck(
  allowedOrigins: string[],
  opts: { allowDevLoopback?: boolean } = {},
): RequestHandler {
  const isAllowed = createOriginValidator(allowedOrigins, opts);
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const source = (req.headers.origin ?? req.headers.referer ?? '') as string;
    if (!source) return next();
    try {
      if (isAllowed(new URL(source).origin)) return next();
    } catch {
      // fall through to reject
    }
    next(HttpError.forbidden('Request origin is not allowed'));
  };
}

/** Shared predicate so CORS and originCheck use identical trusted-origin logic. */
export function createOriginValidator(
  allowedOrigins: string[],
  opts: { allowDevLoopback?: boolean } = {},
): (origin: string) => boolean {
  const allowed = new Set(allowedOrigins.map(normalizeOrigin));
  return (origin) =>
    allowed.has(normalizeOrigin(origin)) ||
    (opts.allowDevLoopback === true && isLoopbackOrigin(origin));
}
