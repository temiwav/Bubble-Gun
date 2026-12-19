import { Router, type Request, type Response } from 'express';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import type { PaymentService } from '../payments/payment.service.js';

/**
 * Internal ops endpoints invoked by the hosting platform's scheduler
 * (e.g. Vercel Cron on serverless, where no in-process timer can run).
 * Protected by a shared secret sent as `Authorization: Bearer <CRON_SECRET>`;
 * Vercel sends the CRON_SECRET env var automatically on cron invocations.
 * A missing/empty CRON_SECRET disables the route entirely (404, not 401 —
 * the endpoint shouldn't be enumerable).
 */
export function createInternalRouter({ payments }: { payments: PaymentService }): Router {
  const router = Router();

  const sweep = async (req: Request, res: Response) => {
    if (!env.CRON_SECRET || req.headers.authorization !== `Bearer ${env.CRON_SECRET}`) {
      throw new HttpError(404, 'NOT_FOUND', 'Not found');
    }
    const expired = await payments.releaseExpiredReservations();
    res.json({ expired });
  };

  router.get('/sweep', sweep);
  router.post('/sweep', sweep);
  return router;
}
