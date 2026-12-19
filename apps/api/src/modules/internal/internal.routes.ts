import { Router, type Request, type Response } from 'express';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import type { PaymentService } from '../payments/payment.service.js';
import type { EmailService } from '../email/email.service.js';

/**
 * Internal ops endpoints invoked by the hosting platform's scheduler
 * (e.g. Vercel Cron on serverless, where no in-process timer can run).
 * Protected by a shared secret sent as `Authorization: Bearer <CRON_SECRET>`;
 * Vercel sends the CRON_SECRET env var automatically on cron invocations.
 * A missing/empty CRON_SECRET disables the route entirely (404, not 401 —
 * the endpoint shouldn't be enumerable).
 */
export function createInternalRouter({
  payments,
  email,
}: {
  payments: PaymentService;
  email?: EmailService;
}): Router {
  const router = Router();

  const authed = (req: Request) =>
    Boolean(env.CRON_SECRET) && req.headers.authorization === `Bearer ${env.CRON_SECRET}`;

  const sweep = async (req: Request, res: Response) => {
    if (!authed(req)) {
      throw new HttpError(404, 'NOT_FOUND', 'Not found');
    }
    const expired = await payments.releaseExpiredReservations();
    res.json({ expired });
  };

  router.get('/sweep', sweep);
  router.post('/sweep', sweep);

  // Diagnostics: sends a real email synchronously and reports the provider
  // result — verifies the Resend integration inside the deployed runtime
  // without going through fire-and-forget task draining.
  router.post('/email-test', async (req: Request, res: Response) => {
    if (!authed(req)) {
      throw new HttpError(404, 'NOT_FOUND', 'Not found');
    }
    if (!email) {
      throw new HttpError(503, 'UNAVAILABLE', 'Email service not configured');
    }
    const to = typeof req.body?.to === 'string' ? req.body.to : null;
    if (!to || !to.includes('@')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Body must include { to: "email" }');
    }
    const result = await email.send({
      to,
      subject: 'BubbleRush — email pipeline test',
      html: '<p>This is an internal diagnostics email from the BubbleRush API.</p>',
      template: 'internal.email_test',
    });
    res.json({ data: result });
  });
  return router;
}
