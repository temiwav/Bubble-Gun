import { Router } from 'express';
import {
  auditLogQuerySchema,
  businessSettingsSchema,
  couponInputSchema,
  createStaffSchema,
  customerQuerySchema,
  dashboardQuerySchema,
  deliveryZoneInputSchema,
  discountInputSchema,
  inventoryAdjustSchema,
  inventoryQuerySchema,
  paginationQuerySchema,
  paymentQuerySchema,
  refundQuerySchema,
  refundRequestSchema,
  refundReviewSchema,
  reportQuerySchema,
  staffQuerySchema,
  updateStaffSchema,
  type AuditLogQuery,
  type BusinessSettingsInput,
  type CouponInput,
  type CreateStaffInput,
  type CustomerQuery,
  type DashboardQuery,
  type DeliveryZoneInput,
  type DiscountInput,
  type InventoryAdjustInput,
  type InventoryQuery,
  type PaymentQuery,
  type RefundQuery,
  type RefundRequestInput,
  type RefundReviewInput,
  type ReportQuery,
  type StaffQuery,
  type UpdateStaffInput,
} from '@bubblerush/shared';
import { validate } from '../../middleware/validate.js';
import { requirePerm, requireRole } from '../../middleware/auth.js';
import { auditLog } from '../../lib/audit.js';
import type { ManagementService } from './management.service.js';
import type { AdminService } from './admin.service.js';
import type { PrismaClient } from '@prisma/client';

export function createManagementRouter(
  mgmt: ManagementService,
  admin: AdminService,
  db: PrismaClient,
): Router {
  const router = Router();

  // Everything here requires at least STAFF; finer perms per route below.
  router.use(requireRole('STAFF'));

  // ── Dashboard & reports ─────────────────────────────────────────
  router.get('/dashboard', validate({ query: dashboardQuerySchema }), async (_req, res) => {
    res.json({ data: await mgmt.getDashboard(res.locals.validated!.query as DashboardQuery) });
  });

  router.get('/reports', validate({ query: reportQuerySchema }), async (_req, res) => {
    const report = await mgmt.getReport(res.locals.validated!.query as ReportQuery);
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="${report.filename}"`);
    res.send(report.csv);
  });

  // ── Inventory ───────────────────────────────────────────────────
  router.get('/inventory', validate({ query: inventoryQuerySchema }), async (_req, res) => {
    res.json({ data: await mgmt.listInventory(res.locals.validated!.query as InventoryQuery) });
  });
  router.get(
    '/inventory/:variantId/movements',
    validate({ query: paginationQuerySchema }),
    async (req, res) => {
      res.json({
        data: await mgmt.listInventoryMovements(
          req.params.variantId!,
          res.locals.validated!.query as { page: number; pageSize: number },
        ),
      });
    },
  );
  router.post(
    '/inventory/:variantId/adjust',
    requirePerm('inventory'),
    validate({ body: inventoryAdjustSchema }),
    async (req, res) => {
      const input = res.locals.validated!.body as InventoryAdjustInput;
      const result = await mgmt.adjustInventory(req.params.variantId!, input, res.locals.user!.id);
      await auditLog(db, req, {
        action: 'inventory.adjust',
        entityType: 'ProductVariant',
        entityId: req.params.variantId!,
        metadata: { delta: input.delta, reason: input.reason, after: result.quantityOnHand },
      });
      res.json({ data: result });
    },
  );

  // ── Customers ───────────────────────────────────────────────────
  router.get('/customers', validate({ query: customerQuerySchema }), async (_req, res) => {
    res.json({ data: await mgmt.listCustomers(res.locals.validated!.query as CustomerQuery) });
  });
  router.get('/customers/:id', async (req, res) => {
    res.json({ data: await mgmt.getCustomer(req.params.id!) });
  });

  // ── Promotions ──────────────────────────────────────────────────
  router.get('/promotions/discounts', async (_req, res) => {
    res.json({ data: await mgmt.listDiscounts() });
  });
  router.post(
    '/promotions/discounts',
    requirePerm('promotions'),
    validate({ body: discountInputSchema }),
    async (req, res) => {
      const d = await mgmt.upsertDiscount(res.locals.validated!.body as DiscountInput);
      await auditLog(db, req, {
        action: 'discount.create',
        entityType: 'Discount',
        entityId: d.id,
      });
      res.status(201).json({ data: d });
    },
  );
  router.patch(
    '/promotions/discounts/:id',
    requirePerm('promotions'),
    validate({ body: discountInputSchema }),
    async (req, res) => {
      const d = await mgmt.upsertDiscount(
        res.locals.validated!.body as DiscountInput,
        req.params.id!,
      );
      await auditLog(db, req, {
        action: 'discount.update',
        entityType: 'Discount',
        entityId: d.id,
      });
      res.json({ data: d });
    },
  );
  router.get('/promotions/coupons', async (_req, res) => {
    res.json({ data: await mgmt.listCoupons() });
  });
  router.post(
    '/promotions/coupons',
    requirePerm('promotions'),
    validate({ body: couponInputSchema }),
    async (req, res) => {
      const c = await mgmt.upsertCoupon(res.locals.validated!.body as CouponInput);
      await auditLog(db, req, { action: 'coupon.create', entityType: 'Coupon', entityId: c.id });
      res.status(201).json({ data: c });
    },
  );
  router.patch(
    '/promotions/coupons/:id',
    requirePerm('promotions'),
    validate({ body: couponInputSchema }),
    async (req, res) => {
      const c = await mgmt.upsertCoupon(res.locals.validated!.body as CouponInput, req.params.id!);
      await auditLog(db, req, { action: 'coupon.update', entityType: 'Coupon', entityId: c.id });
      res.json({ data: c });
    },
  );

  // ── Finance: payments ───────────────────────────────────────────
  router.get(
    '/payments',
    requirePerm('payments'),
    validate({ query: paymentQuerySchema }),
    async (_req, res) => {
      res.json({ data: await mgmt.listPayments(res.locals.validated!.query as PaymentQuery) });
    },
  );
  router.get('/payments/:id', requirePerm('payments'), async (req, res) => {
    res.json({ data: await mgmt.getPayment(req.params.id!) });
  });

  // ── Refunds ─────────────────────────────────────────────────────
  router.get(
    '/refunds',
    requirePerm('refunds'),
    validate({ query: refundQuerySchema }),
    async (_req, res) => {
      res.json({ data: await mgmt.listRefunds(res.locals.validated!.query as RefundQuery) });
    },
  );
  router.post(
    '/refunds',
    requirePerm('refunds'),
    validate({ body: refundRequestSchema }),
    async (req, res) => {
      const input = res.locals.validated!.body as RefundRequestInput;
      const r = await mgmt.requestRefund(input, res.locals.user!.id);
      await auditLog(db, req, {
        action: 'refund.request',
        entityType: 'Refund',
        entityId: r.id,
        metadata: { paymentId: input.paymentId, amount: input.amount },
      });
      res.status(201).json({ data: r });
    },
  );
  router.post(
    '/refunds/:id/review',
    requirePerm('refunds'),
    validate({ body: refundReviewSchema }),
    async (req, res) => {
      const input = res.locals.validated!.body as RefundReviewInput;
      const r = await mgmt.reviewRefund(req.params.id!, input, res.locals.user!);
      await auditLog(db, req, {
        action: `refund.${input.decision.toLowerCase()}`,
        entityType: 'Refund',
        entityId: r.id,
        metadata: { status: r.status },
      });
      res.json({ data: r });
    },
  );

  // ── Staff & roles (ADMIN only) ──────────────────────────────────
  router.get(
    '/staff',
    requirePerm('staffManagement'),
    validate({ query: staffQuerySchema }),
    async (_req, res) => {
      res.json({ data: await mgmt.listStaff(res.locals.validated!.query as StaffQuery) });
    },
  );
  router.post(
    '/staff',
    requirePerm('staffManagement'),
    validate({ body: createStaffSchema }),
    async (req, res) => {
      const input = res.locals.validated!.body as CreateStaffInput;
      const s = await mgmt.createStaff(input);
      await auditLog(db, req, {
        action: 'staff.create',
        entityType: 'User',
        entityId: s.id,
        metadata: { role: input.role },
      });
      res.status(201).json({ data: s });
    },
  );
  router.patch(
    '/staff/:id',
    requirePerm('staffManagement'),
    validate({ body: updateStaffSchema }),
    async (req, res) => {
      const { updated, before } = await mgmt.updateStaff(
        req.params.id!,
        res.locals.validated!.body as UpdateStaffInput,
        res.locals.user!,
      );
      await auditLog(db, req, {
        action: 'staff.update',
        entityType: 'User',
        entityId: updated.id,
        metadata: { before, after: { role: updated.role, isActive: updated.isActive } },
      });
      res.json({ data: updated });
    },
  );

  // ── Audit logs (read-only, MANAGER+) ────────────────────────────
  router.get(
    '/audit-logs',
    requirePerm('auditLog'),
    validate({ query: auditLogQuerySchema }),
    async (_req, res) => {
      res.json({ data: await mgmt.listAuditLogs(res.locals.validated!.query as AuditLogQuery) });
    },
  );

  // ── Business settings (ADMIN only) ──────────────────────────────
  router.put(
    '/settings/business',
    requirePerm('businessSettings'),
    validate({ body: businessSettingsSchema }),
    async (req, res) => {
      const s = await mgmt.updateBusinessSettings(
        res.locals.validated!.body as BusinessSettingsInput,
      );
      await auditLog(db, req, {
        action: 'settings.business_update',
        entityType: 'StoreSettings',
        entityId: '1',
      });
      res.json({ data: s });
    },
  );

  // ── Delivery zones (MANAGER+) ───────────────────────────────────
  router.get('/delivery-zones', async (_req, res) => {
    res.json({ data: await mgmt.listDeliveryZones() });
  });
  router.put(
    '/delivery-zones/:state',
    requirePerm('deliverySettings'),
    validate({ body: deliveryZoneInputSchema.omit({ state: true }) }),
    async (req, res) => {
      const input = res.locals.validated!.body as Omit<DeliveryZoneInput, 'state'>;
      const z = await mgmt.upsertDeliveryZone(req.params.state!, input);
      await auditLog(db, req, {
        action: 'delivery_zone.upsert',
        entityType: 'DeliveryZone',
        entityId: req.params.state,
      });
      res.json({ data: z });
    },
  );
  router.delete('/delivery-zones/:state', requirePerm('deliverySettings'), async (req, res) => {
    await mgmt.deleteDeliveryZone(req.params.state!);
    await auditLog(db, req, {
      action: 'delivery_zone.delete',
      entityType: 'DeliveryZone',
      entityId: req.params.state,
    });
    res.status(204).send();
  });

  return router;
}
