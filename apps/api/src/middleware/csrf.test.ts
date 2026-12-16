import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './error-handler.js';
import { originCheck } from './csrf.js';

function appWithOriginCheck(origins = ['http://localhost:5173']) {
  const app = express();
  app.use(express.json());
  app.use(originCheck(origins));
  app.post('/thing', (_req, res) => res.json({ data: { ok: true } }));
  app.use(errorHandler);
  return app;
}

describe('originCheck (CSRF)', () => {
  it('allows unsafe requests with no Origin/Referer (non-browser clients)', async () => {
    const res = await request(appWithOriginCheck()).post('/thing').send({});
    expect(res.status).toBe(200);
  });

  it('allows unsafe requests from an allowed origin', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Origin', 'http://localhost:5173')
      .send({});
    expect(res.status).toBe(200);
  });

  it('rejects unsafe requests from a foreign origin', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Origin', 'https://evil.example.com')
      .send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('falls back to Referer when Origin is absent', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Referer', 'https://evil.example.com/page')
      .send({});
    expect(res.status).toBe(403);
  });

  it('does not apply to safe methods', async () => {
    const app = express();
    app.use(originCheck(['http://allowed.example']));
    app.get('/thing', (_req, res) => res.json({ data: {} }));
    const res = await request(app).get('/thing').set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(200);
  });
});
