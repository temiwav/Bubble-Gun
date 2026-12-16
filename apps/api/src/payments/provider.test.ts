import { createHmac } from 'node:crypto';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { createBachsProvider, createMockProvider } from './provider.js';

const SECRET = 'whsec_test_123';

function signedHeaders(secret: string, raw: Buffer, ts = Math.floor(Date.now() / 1000)) {
  const sig = createHmac('sha256', secret).update(`${ts}.`).update(raw).digest('hex');
  return { 'x-bachs-signature-v2': `t=${ts},v1=${sig}` };
}

const provider = createBachsProvider({
  baseUrl: 'https://sandbox-api.bachs.io',
  secretKey: 'sk_sandbox_x',
  webhookSecret: SECRET,
});
const body = Buffer.from(JSON.stringify({ id: 'evt_1', type: 'collection.succeeded' }));

afterEach(() => vi.useRealTimers());

describe('Bachs webhook signature verification', () => {
  it('accepts a correctly signed payload', () => {
    const result = provider.verifyWebhookSignature(signedHeaders(SECRET, body), body);
    expect(result).toEqual({ ok: true, payload: { id: 'evt_1', type: 'collection.succeeded' } });
  });

  it('rejects an invalid signature', () => {
    const result = provider.verifyWebhookSignature(signedHeaders('wrong_secret', body), body);
    expect(result).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('rejects a tampered body (replay attempt)', () => {
    const headers = signedHeaders(SECRET, body);
    const tampered = Buffer.from('{"id":"evt_1","type":"collection.succeeded","x":1}');
    expect(provider.verifyWebhookSignature(headers, tampered)).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
  });

  it('rejects a missing header', () => {
    expect(provider.verifyWebhookSignature({}, body)).toEqual({
      ok: false,
      reason: 'missing_signature',
    });
  });

  it('rejects a stale timestamp', () => {
    const old = Math.floor(Date.now() / 1000) - 600;
    expect(provider.verifyWebhookSignature(signedHeaders(SECRET, body, old), body)).toEqual({
      ok: false,
      reason: 'stale_timestamp',
    });
  });

  it('accepts any matching v1 among rotation candidates', () => {
    const ts = Math.floor(Date.now() / 1000);
    const good = createHmac('sha256', SECRET).update(`${ts}.`).update(body).digest('hex');
    const result = provider.verifyWebhookSignature(
      { 'x-bachs-signature-v2': `t=${ts},v1=deadbeef,v1=${good}` },
      body,
    );
    expect(result.ok).toBe(true);
  });
});

describe('mock provider', () => {
  it('issues a local simulator URL without network calls', async () => {
    const mock = createMockProvider('http://localhost:5173');
    const session = await mock.createCheckoutSession({
      amount: '100.00',
      currency: 'NGN',
      reference: 'BR-2026-0000001-FULL-1',
      customerEmail: 'a@b.c',
      successUrl: 'http://localhost:5173/ok',
      cancelUrl: 'http://localhost:5173/cancel',
      idempotencyKey: 'p1',
    });
    expect(session.checkoutUrl).toContain('/payment/simulator');
    expect(session.checkoutUrl).toContain(encodeURIComponent('BR-2026-0000001-FULL-1'));
  });
});
