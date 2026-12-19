import { Router } from 'express';
import { simulatePaymentSchema, type SimulatePaymentInput } from '@bubblerush/shared';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { validate } from '../../middleware/validate.js';
import type { PrismaClient } from '@prisma/client';
import type { PaymentProvider } from '../../payments/provider.js';
import type { PaymentService } from './payment.service.js';

/**
 * Payment status + dev simulation routes. The webhook is mounted separately on
 * the app with `express.raw()` so the signature can be verified on the raw body.
 */
export function createPaymentsRouter(
  db: PrismaClient,
  payments: PaymentService,
  provider: PaymentProvider,
): Router {
  const router = Router();

  /**
   * GET /payments/status?reference= — pollable payment status for the
   * result page. Returns only non-sensitive status fields.
   */
  router.get('/status', async (req, res) => {
    const reference = String(req.query.reference ?? '');
    if (!reference) throw HttpError.badRequest('reference is required');
    const payment = await db.payment.findUnique({
      where: { reference },
      select: {
        status: true,
        reference: true,
        paidAt: true,
        order: { select: { orderNumber: true, status: true, paymentStatus: true } },
      },
    });
    if (!payment) throw HttpError.notFound('Payment not found');
    res.json({ data: payment });
  });

  /**
   * Dev-only simulated payment — never mounted in production, and only active
   * while the resolved provider is the mock (admin-configured Bachs disables it).
   * Runs the same confirmation/failure path as a verified webhook.
   */
  if (env.NODE_ENV !== 'production') {
    router.post('/simulate', validate({ body: simulatePaymentSchema }), async (_req, res) => {
      const resolved = provider.resolvedProviderName
        ? await provider.resolvedProviderName()
        : provider.name;
      if (resolved !== 'MOCK') {
        throw HttpError.notFound('Payment simulation is only available with the mock provider');
      }
      const { reference, outcome } = res.locals.validated!.body as SimulatePaymentInput;
      res.json({ data: await payments.simulate(reference, outcome) });
    });
  }

  return router;
}

/** Raw-body webhook router for Bachs. */
export function createWebhookRouter(
  payments: PaymentService,
  onWebhookReceived?: () => void,
): Router {
  const router = Router();
  router.post('/bachs', async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
    const result = await payments.handleWebhook(raw, req.headers);
    onWebhookReceived?.();
    res.status(result.status).json({ data: result });
  });
  return router;
}
