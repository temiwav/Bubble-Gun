import { Router, type Request } from 'express';
import {
  adminOrderNoteSchema,
  adminOrderQuerySchema,
  adminUpdateOrderStatusSchema,
  collectDeliveryBalanceSchema,
  guestOrderAccessSchema,
  paginationQuerySchema,
  type AdminOrderNoteInput,
  type AdminOrderQuery,
  type AdminUpdateOrderStatusInput,
  type CollectDeliveryBalanceInput,
  type GuestOrderAccessInput,
} from '@bubblerush/shared';
import { auditLog } from '../../lib/audit.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { PrismaClient } from '@prisma/client';
import type { OrdersService } from './orders.service.js';

export function createOrdersRouter(db: PrismaClient, orders: OrdersService): Router {
  const router = Router();

  /** GET /orders — signed-in customer's order list. */
  router.get('/', requireAuth(), validate({ query: paginationQuerySchema }), async (req, res) => {
    const q = res.locals.validated!.query as { page: number; pageSize: number };
    res.json({ data: await orders.listForUser(res.locals.user!.id, q.page, q.pageSize) });
  });

  /** GET /orders/track — guest order lookup with order number + access token. */
  router.get('/track', validate({ query: guestOrderAccessSchema }), async (_req, res) => {
    const { orderNumber, token } = res.locals.validated!.query as GuestOrderAccessInput;
    res.json({ data: await orders.getForGuest(orderNumber, token) });
  });

  /** GET /orders/:orderNumber — customer order detail (owner only). */
  router.get('/:orderNumber', requireAuth(), async (req, res) => {
    res.json({ data: await orders.getForUser(res.locals.user!.id, req.params.orderNumber!) });
  });

  return router;
}

export function createAdminOrdersRouter(db: PrismaClient, orders: OrdersService): Router {
  const router = Router();
  router.use(requireRole('STAFF'));
  const audit = (req: Request, entry: Parameters<typeof auditLog>[2]) => auditLog(db, req, entry);

  router.get('/', validate({ query: adminOrderQuerySchema }), async (_req, res) => {
    res.json({ data: await orders.listAdmin(res.locals.validated!.query as AdminOrderQuery) });
  });

  router.get('/:id', async (req, res) => {
    res.json({ data: await orders.getAdmin(req.params.id!) });
  });

  router.post('/:id/status', validate({ body: adminUpdateOrderStatusSchema }), async (req, res) => {
    const input = res.locals.validated!.body as AdminUpdateOrderStatusInput;
    const order = await orders.updateStatus(res.locals.user!, req.params.id!, input);
    await audit(req, {
      action: 'order.status',
      entityType: 'Order',
      entityId: order.id,
      metadata: { after: { status: input.status, note: input.note } },
    });
    res.json({ data: order });
  });

  router.post(
    '/:id/balance-collection',
    validate({ body: collectDeliveryBalanceSchema }),
    async (req, res) => {
      const input = res.locals.validated!.body as CollectDeliveryBalanceInput;
      const result = await orders.collectDeliveryBalance(res.locals.user!, req.params.id!, input);
      await audit(req, {
        action: 'order.balance_collected',
        entityType: 'Order',
        entityId: req.params.id!,
        metadata: { after: { amount: input.amount, channel: input.channel } },
      });
      res.status(201).json({ data: result });
    },
  );

  router.post('/:id/notes', validate({ body: adminOrderNoteSchema }), async (req, res) => {
    const input = res.locals.validated!.body as AdminOrderNoteInput;
    const note = await orders.addNote(res.locals.user!, req.params.id!, input.body);
    res.status(201).json({ data: note });
  });

  return router;
}
