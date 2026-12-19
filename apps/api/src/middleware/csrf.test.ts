import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './error-handler.js';
import { createOriginValidator, isLoopbackOrigin, originCheck } from './csrf.js';

function appWithOriginCheck(
  origins = ['http://localhost:5173'],
  opts?: { allowDevLoopback?: boolean },
) {
  const app = express();
  app.use(express.json());
  app.use(originCheck(origins, opts));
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

  it('normalizes configured origins with paths and trailing slashes', async () => {
    const res = await request(appWithOriginCheck(['https://app.bubblerush.ng/']))
      .post('/thing')
      .set('Origin', 'https://app.bubblerush.ng')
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

  it('rejects an allowed hostname on a different port without dev loopback', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Origin', 'http://localhost:5174')
      .send({});
    expect(res.status).toBe(403);
  });

  it('allows loopback origins on any port when dev loopback is enabled', async () => {
    const app = appWithOriginCheck(['http://localhost:5173'], { allowDevLoopback: true });
    for (const origin of [
      'http://localhost:5174',
      'http://127.0.0.1:5175',
      'http://localhost:3000',
    ]) {
      const res = await request(app).post('/thing').set('Origin', origin).send({});
      expect(res.status).toBe(200);
    }
  });

  it('still rejects foreign origins when dev loopback is enabled', async () => {
    const res = await request(appWithOriginCheck([], { allowDevLoopback: true }))
      .post('/thing')
      .set('Origin', 'https://evil.example.com')
      .send({});
    expect(res.status).toBe(403);
  });

  it('rejects non-http loopback-looking origins even in dev mode', async () => {
    const res = await request(appWithOriginCheck([], { allowDevLoopback: true }))
      .post('/thing')
      .set('Origin', 'file://localhost/etc/passwd')
      .send({});
    expect(res.status).toBe(403);
  });

  it('falls back to Referer when Origin is absent', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Referer', 'https://evil.example.com/page')
      .send({});
    expect(res.status).toBe(403);
  });

  it('accepts an allowed Referer when Origin is absent', async () => {
    const res = await request(appWithOriginCheck())
      .post('/thing')
      .set('Referer', 'http://localhost:5173/checkout')
      .send({});
    expect(res.status).toBe(200);
  });

  it('does not apply to safe methods', async () => {
    const app = express();
    app.use(originCheck(['http://allowed.example']));
    app.get('/thing', (_req, res) => res.json({ data: {} }));
    const res = await request(app).get('/thing').set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(200);
  });
});

describe('createOriginValidator / isLoopbackOrigin', () => {
  it('matches exact origins and normalizes input', () => {
    const isAllowed = createOriginValidator(['https://app.bubblerush.ng/', 'http://localhost:5173']);
    expect(isAllowed('https://app.bubblerush.ng/some/page')).toBe(true);
    expect(isAllowed('http://localhost:5173')).toBe(true);
    expect(isAllowed('https://other.bubblerush.ng')).toBe(false);
    expect(isAllowed('https://app.bubblerush.ng.evil.com')).toBe(false);
  });

  it('detects loopback origins only over http', () => {
    expect(isLoopbackOrigin('http://localhost:5174')).toBe(true);
    expect(isLoopbackOrigin('http://127.0.0.1:8080')).toBe(true);
    expect(isLoopbackOrigin('https://localhost:5173')).toBe(false);
    expect(isLoopbackOrigin('http://localhost.evil.com')).toBe(false);
    expect(isLoopbackOrigin('http://127.0.0.1.evil.com')).toBe(false);
  });
});
