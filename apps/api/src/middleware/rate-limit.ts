import { rateLimit } from 'express-rate-limit';
import type { ApiError } from '@bubblerush/shared';
import { env } from '../config/env.js';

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
  limit: env.AUTH_RATE_LIMIT,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooManyRequests('RATE_LIMITED'),
});
