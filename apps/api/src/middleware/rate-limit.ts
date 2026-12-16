import { rateLimit } from 'express-rate-limit';
import type { ApiError } from '@bubblerush/shared';

const tooManyRequests = (code: string): ApiError => ({
  error: { code, message: 'Too many requests. Please try again later.' },
});

/** Broad API limiter — generous, guards against accidental loops. */
export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooManyRequests('RATE_LIMITED'),
});

/** Credential-attempt limiter for login/register/reset endpoints. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooManyRequests('RATE_LIMITED'),
});
