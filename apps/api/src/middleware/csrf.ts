import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF hardening on top of SameSite cookies: for state-changing requests that carry
 * an Origin or Referer header, the origin must be on the API's allow-list (the same
 * list used for CORS). Requests without either header (curl, mobile apps, webhooks)
 * are unaffected — browsers always send Origin on cross-site posts.
 */
export function originCheck(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins.map((o) => o.replace(/\/$/, '')));
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const source = (req.headers.origin ?? req.headers.referer ?? '') as string;
    if (!source) return next();
    try {
      const origin = new URL(source).origin;
      if (allowed.has(origin)) return next();
    } catch {
      // fall through to reject
    }
    next(HttpError.forbidden('Request origin is not allowed'));
  };
}
