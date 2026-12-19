import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Payment provider abstraction. Checkout and order logic depends only on this
 * interface, so a second provider can be added without touching those modules.
 */
export type CheckoutSessionRequest = {
  /** Decimal string in naira major units, e.g. "12500.00". */
  amount: string;
  currency: 'NGN';
  /** Our unique reference — never reused across payments. */
  reference: string;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
  expiresInMinutes?: number;
  /** Idempotency-Key sent to the provider for safe retries. */
  idempotencyKey: string;
};

export type CheckoutSession = {
  checkoutId: string;
  checkoutUrl: string;
  expiresAt: Date | null;
};

export type WebhookVerification =
  | { ok: true; payload: unknown }
  | { ok: false; reason: 'missing_signature' | 'bad_signature' | 'stale_timestamp' | 'bad_json' };

export type ProviderRefundRequest = {
  chargeId: string;
  amount: string;
  reference: string;
  reason?: string;
};

export interface PaymentProvider {
  readonly name: string;
  createCheckoutSession(req: CheckoutSessionRequest): Promise<CheckoutSession>;
  /** Optional: providers that support server-initiated refunds. */
  createRefund?(req: ProviderRefundRequest): Promise<{ refundId: string }>;
  /**
   * Optional: resolve fresh credentials (e.g. from the admin-managed
   * integration store) before use. Called by payment paths before
   * createCheckoutSession/verifyWebhookSignature.
   */
  refreshCredentials?(): Promise<void>;
  /** Optional: the name of the currently resolved provider (dynamic wrappers). */
  resolvedProviderName?(): Promise<string>;
  /**
   * Verify the authenticity of a webhook. `rawBody` is the exact bytes received —
   * verification happens before JSON parsing.
   */
  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer,
  ): WebhookVerification;
}

export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly code: 'UNAVAILABLE' | 'TIMEOUT' | 'REJECTED' | 'MISCONFIGURED',
    readonly statusCode = 502,
  ) {
    super(message);
    this.name = 'PaymentProviderError';
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

// ── Bachs ────────────────────────────────────────────────────────

export type BachsConfig = {
  baseUrl: string;
  secretKey: string;
  webhookSecret: string;
};

/**
 * Bachs provider — implemented against the official documentation at
 * https://docs.bachs.io (see docs/PAYMENT_INTEGRATION.md for the full mapping):
 * - `POST /v1/checkout-sessions` with Bearer auth and `Idempotency-Key`.
 * - Webhooks: `X-Bachs-Signature-V2` header `t=...,v1=...`; HMAC-SHA256 over
 *   `<timestamp>.<raw body>`; accept any matching v1 value (secret rotation);
 *   300-second timestamp tolerance.
 */
export function createBachsProvider(config: BachsConfig): PaymentProvider {
  if (!config.secretKey) {
    throw new PaymentProviderError('BACHS_SECRET_KEY is not configured', 'MISCONFIGURED', 500);
  }

  async function createCheckoutSession(req: CheckoutSessionRequest): Promise<CheckoutSession> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${config.baseUrl}/v1/checkout-sessions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.secretKey}`,
          'idempotency-key': req.idempotencyKey,
        },
        body: JSON.stringify({
          pricing: { currency: req.currency, amount: req.amount },
          customer: { email: req.customerEmail },
          reference: req.reference,
          success_url: req.successUrl,
          cancel_url: req.cancelUrl,
          metadata: req.metadata,
          expires_in_minutes: req.expiresInMinutes,
        }),
      });
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        const msg = typeof body?.message === 'string' ? body.message : `Bachs error ${res.status}`;
        throw new PaymentProviderError(msg, res.status >= 500 ? 'UNAVAILABLE' : 'REJECTED');
      }
      const checkoutId = body?.checkout_id ?? body?.id;
      const checkoutUrl = body?.checkout_url;
      if (typeof checkoutId !== 'string' || typeof checkoutUrl !== 'string') {
        throw new PaymentProviderError('Malformed Bachs checkout response', 'UNAVAILABLE');
      }
      return {
        checkoutId,
        checkoutUrl,
        expiresAt: typeof body?.expires_at === 'string' ? new Date(body.expires_at) : null,
      };
    } catch (err) {
      if (err instanceof PaymentProviderError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new PaymentProviderError('Bachs request timed out', 'TIMEOUT');
      }
      throw new PaymentProviderError('Bachs is unreachable', 'UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  }

  function verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer,
  ): WebhookVerification {
    if (!config.webhookSecret) {
      throw new PaymentProviderError(
        'BACHS_WEBHOOK_SECRET is not configured',
        'MISCONFIGURED',
        500,
      );
    }
    const raw = headers['x-bachs-signature-v2'];
    const header = Array.isArray(raw) ? raw[0] : raw;
    if (!header) return { ok: false, reason: 'missing_signature' };

    let timestamp: string | undefined;
    const signatures: string[] = [];
    for (const part of header.split(',')) {
      const [k, v] = part.trim().split('=');
      if (k === 't') timestamp = v;
      else if (k === 'v1' && v) signatures.push(v);
    }
    if (!timestamp || signatures.length === 0) return { ok: false, reason: 'missing_signature' };

    const ageSec = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (!Number.isFinite(ageSec) || ageSec > 300) {
      return { ok: false, reason: 'stale_timestamp' };
    }

    const expected = createHmac('sha256', config.webhookSecret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest();
    const valid = signatures.some((sig) => {
      const given = Buffer.from(sig, 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
    if (!valid) return { ok: false, reason: 'bad_signature' };

    try {
      return { ok: true, payload: JSON.parse(rawBody.toString('utf8')) };
    } catch {
      return { ok: false, reason: 'bad_json' };
    }
  }

  /**
   * Bachs refund: `POST /v1/refunds` with the charge id — the documented refund
   * mechanism (see docs/PAYMENT_INTEGRATION.md). Idempotent via our reference.
   */
  async function createRefund(req: ProviderRefundRequest): Promise<{ refundId: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${config.baseUrl}/v1/refunds`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.secretKey}`,
          'idempotency-key': req.reference,
        },
        body: JSON.stringify({
          charge_id: req.chargeId,
          amount: req.amount,
          reference: req.reference,
          reason: req.reason,
        }),
      });
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        const msg =
          typeof body?.message === 'string' ? body.message : `Bachs refund error ${res.status}`;
        throw new PaymentProviderError(msg, res.status >= 500 ? 'UNAVAILABLE' : 'REJECTED');
      }
      const refundId = body?.refund_id ?? body?.id;
      if (typeof refundId !== 'string') {
        throw new PaymentProviderError('Malformed Bachs refund response', 'UNAVAILABLE');
      }
      return { refundId };
    } catch (err) {
      if (err instanceof PaymentProviderError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new PaymentProviderError('Bachs refund request timed out', 'TIMEOUT');
      }
      throw new PaymentProviderError('Bachs is unreachable', 'UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  }

  return { name: 'BACHS', createCheckoutSession, createRefund, verifyWebhookSignature };
}

// ── Development mock provider ────────────────────────────────────

/**
 * Mock provider for development and tests: no credentials, no network calls.
 * Checkout URLs point at the storefront's payment-simulator page, which calls
 * the dev-only `POST /payments/simulate` endpoint — that route runs the same
 * confirmation code path a real webhook takes.
 */
export function createMockProvider(webBaseUrl: string): PaymentProvider {
  if (process.env.NODE_ENV === 'production') {
    throw new PaymentProviderError(
      'The mock payment provider must never run in production',
      'MISCONFIGURED',
      500,
    );
  }
  return {
    name: 'MOCK',
    async createCheckoutSession(req) {
      const checkoutId = `chk_mock_${req.reference}`;
      return {
        checkoutId,
        checkoutUrl: `${webBaseUrl}/payment/simulator?reference=${encodeURIComponent(req.reference)}`,
        expiresAt: req.expiresInMinutes
          ? new Date(Date.now() + req.expiresInMinutes * 60_000)
          : null,
      };
    },
    verifyWebhookSignature(_headers, rawBody) {
      try {
        return { ok: true, payload: JSON.parse(rawBody.toString('utf8')) };
      } catch {
        return { ok: false, reason: 'bad_json' };
      }
    },
  };
}

// ── Dynamic provider (Iteration 6) ──────────────────────────────

export type ResolvedBachs = {
  environment: 'sandbox' | 'live';
  apiKey: string;
  webhookSecret: string | null;
};

/**
 * Resolves payment credentials per request: admin-managed integration secrets
 * take precedence, then env-var credentials, then the mock fallback (dev only).
 * Caches the resolved provider for `ttlMs` to avoid a DB hit per request.
 */
export function createDynamicProvider(opts: {
  resolveBachs: () => Promise<ResolvedBachs | null>;
  envBachs: BachsConfig | null;
  /** Dev-only fallback; null in production so missing credentials fail loudly per request. */
  mock: PaymentProvider | null;
  ttlMs?: number;
}): PaymentProvider {
  const ttl = opts.ttlMs ?? 30_000;
  let cached: { provider: PaymentProvider; at: number } | null = null;

  async function resolve(): Promise<PaymentProvider> {
    if (cached && Date.now() - cached.at < ttl) return cached.provider;
    let provider = opts.mock;
    const runtime = await opts.resolveBachs().catch(() => null);
    const bachsConfig: BachsConfig | null = runtime
      ? {
          baseUrl:
            runtime.environment === 'live'
              ? 'https://api.bachs.io'
              : 'https://sandbox-api.bachs.io',
          secretKey: runtime.apiKey,
          webhookSecret: runtime.webhookSecret ?? '',
        }
      : opts.envBachs;
    if (bachsConfig?.secretKey) provider = createBachsProvider(bachsConfig);
    if (!provider) {
      throw new PaymentProviderError(
        'No payment provider configured — set Bachs credentials in admin → Integrations or via env vars',
        'MISCONFIGURED',
        500,
      );
    }
    cached = { provider, at: Date.now() };
    return provider;
  }

  return {
    name: 'DYNAMIC',
    async resolvedProviderName() {
      return (await resolve()).name;
    },
    async refreshCredentials() {
      cached = null;
      await resolve();
    },
    async createCheckoutSession(req) {
      return (await resolve()).createCheckoutSession(req);
    },
    async createRefund(req) {
      const p = await resolve();
      if (!p.createRefund) {
        throw new PaymentProviderError('Active provider does not support refunds', 'REJECTED');
      }
      return p.createRefund(req);
    },
    verifyWebhookSignature(headers, rawBody) {
      if (!cached?.provider) {
        throw new PaymentProviderError(
          'Payment provider not initialized — call refreshCredentials() first',
          'MISCONFIGURED',
          500,
        );
      }
      return cached.provider.verifyWebhookSignature(headers, rawBody);
    },
  };
}
