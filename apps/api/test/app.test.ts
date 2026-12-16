import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { healthStatusSchema, readinessStatusSchema } from '@bubblerush/shared';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { HttpError } from '../src/lib/http-error.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { validate } from '../src/middleware/validate.js';

function buildApp(databaseOk = true) {
  return createApp({
    logger: pino({ level: 'silent' }),
    corsOrigins: ['http://localhost:5173'],
    checkDatabase: async () => databaseOk,
    version: 'test',
    db: {} as PrismaClient,
    storage: {
      put: async (storageKey: string) => ({ storageKey, url: `/uploads/${storageKey}` }),
      delete: async () => undefined,
    },
  });
}

describe('GET /api/v1/health', () => {
  it('returns liveness status', async () => {
    const res = await request(buildApp()).get('/api/v1/health');
    expect(res.status).toBe(200);
    const data = healthStatusSchema.parse(res.body.data);
    expect(data.status).toBe('ok');
    expect(data.service).toBe('bubblerush-api');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('echoes a caller-provided request id', async () => {
    const res = await request(buildApp()).get('/api/v1/health').set('x-request-id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('sets security headers and hides x-powered-by', async () => {
    const res = await request(buildApp()).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('GET /api/v1/health/ready', () => {
  it('returns 200 when the database is reachable', async () => {
    const res = await request(buildApp(true)).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(readinessStatusSchema.parse(res.body.data).checks.database).toBe('ok');
  });

  it('returns 503 when the database is unreachable', async () => {
    const res = await request(buildApp(false)).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.data.checks.database).toBe('unavailable');
  });
});

describe('error handling', () => {
  it('returns a NOT_FOUND envelope for unknown routes', async () => {
    const res = await request(buildApp()).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(buildApp())
      .post('/api/v1/health')
      .set('content-type', 'application/json')
      .send('{"bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('validate middleware', async () => {
  const express = (await import('express')).default;

  function buildValidationApp() {
    const app = express();
    app.use(express.json());
    app.post(
      '/items/:id',
      validate({
        params: z.object({ id: z.string().min(3) }),
        body: z.object({ quantity: z.number().int().min(1) }),
      }),
      (_req, res) => res.json({ data: res.locals.validated }),
    );
    app.get('/boom', () => {
      throw new Error('secret internal detail');
    });
    app.get('/forbidden', () => {
      throw HttpError.forbidden();
    });
    app.use(errorHandler);
    return app;
  }

  it('passes parsed values through on success', async () => {
    const res = await request(buildValidationApp()).post('/items/abc').send({ quantity: 5 });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ params: { id: 'abc' }, body: { quantity: 5 } });
  });

  it('returns VALIDATION_ERROR with field details on failure', async () => {
    const res = await request(buildValidationApp()).post('/items/a').send({ quantity: 0 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map(
      (d: { location: string; path: string }) => `${d.location}.${d.path}`,
    );
    expect(paths).toEqual(expect.arrayContaining(['params.id', 'body.quantity']));
  });

  it('hides internal error messages behind INTERNAL_ERROR', async () => {
    const res = await request(buildValidationApp()).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });

  it('maps HttpError to its status code', async () => {
    const res = await request(buildValidationApp()).get('/forbidden');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
