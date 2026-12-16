import express from 'express';
import request from 'supertest';
import { rateLimit } from 'express-rate-limit';
import { describe, expect, it } from 'vitest';
import type { ApiError } from '@bubblerush/shared';

/**
 * The production `authLimiter` allows 20 req / 15 min — too many for a test.
 * This reproduces the same configuration with a tiny limit to prove the
 * limiter engages and returns the standard error envelope.
 */
function limitedApp(limit: number) {
  const app = express();
  app.set('trust proxy', false);
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: {
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' },
      } satisfies ApiError,
    }),
  );
  app.post('/auth/login', (_req, res) => res.status(200).json({ data: {} }));
  return app;
}

describe('rate limiting', () => {
  it('allows requests under the limit then returns 429 RATE_LIMITED', async () => {
    const app = limitedApp(3);
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post('/auth/login')).status).toBe(200);
    }
    const blocked = await request(app).post('/auth/login');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // Standard API error envelope is preserved.
    expect(Object.keys(blocked.body)).toEqual(['error']);
  });
});
