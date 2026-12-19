import { randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient, User } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import argon2 from 'argon2';
import type {
  AuditLogQuery,
  BusinessSettingsInput,
  CouponInput,
  CreateStaffInput,
  CustomerQuery,
  DashboardQuery,
  DiscountInput,
  InventoryAdjustInput,
  InventoryQuery,
  PaymentQuery,
  RefundQuery,
  RefundRequestInput,
  RefundReviewInput,
  ReportQuery,
  StaffQuery,
  UpdateStaffInput,
} from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import type { PaymentProvider } from '../../payments/provider.js';

const ARGON2_OPTIONS = {
  type: argon2.argon2id as 0 | 1 | 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export type ManagementDeps = {
  db: PrismaClient;
  provider?: PaymentProvider;
  /** COD commitment-fee refund policy, e.g. 'delivery_failed_only'. */
  codCommitmentRefundPolicy?: string;
};

const page = (q: { page: number; pageSize: number }) => ({
  skip: (q.page - 1) * q.pageSize,
  take: q.pageSize,
});

const meta = (total: number, q: { page: number; pageSize: number }) => ({
  page: q.page,
  pageSize: q.pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
});

/** Resolve a dashboard/report date range to [from, to). */
export function resolveDateRange(q: DashboardQuery): { from: Date; to: Date } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(startOfToday.getTime() + 86_400_000);
  switch (q.range) {
    case 'today':
      return { from: startOfToday, to };
    case '7d':
      return { from: new Date(to.getTime() - 7 * 86_400_000), to };
    case 'month':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to };
    case 'custom': {
      if (!q.from || !q.to) throw HttpError.badRequest('Custom range needs `from` and `to`');
      const from = new Date(q.from);
      const toExclusive = new Date(new Date(q.to).getTime() + 86_400_000);
      if (
        Number.isNaN(from.getTime()) ||
        Number.isNaN(toExclusive.getTime()) ||
        from >= toExclusive
      ) {
        throw HttpError.badRequest('Invalid custom range');
      }
      return { from, to: toExclusive };
    }
    case '30d':
    default:
      return { from: new Date(to.getTime() - 30 * 86_400_000), to };
  }
}

const csvEscape = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const toCsv = (rows: (string | number | null | undefined)[][], header: string[]) =>
  [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');

const dec = (v: Decimal | number | string | null | undefined) => new Decimal(v ?? 0);

export function createManagementService(deps: ManagementDeps) {
  const { db } = deps;

  // ── Dashboard ──────────────────────────────────────────────────

  async function getDashboard(q: DashboardQuery) {
    const { from, to } = resolveDateRange(q);
    const [
      ordersInRange,
      orderCount,
      statusCounts,
      paymentAgg,
      outstandingAgg,
      refundAgg,
      customers,
      products,
      outOfStock,
      recentOrders,
      recentPayments,
      bestSellers,
      salesByDay,
      todayPayments,
      pendingRefunds,
    ] = await Promise.all([
      db.order.findMany({
        where: { placedAt: { gte: from, lt: to } },
        select: { total: true, paymentStatus: true },
      }),
      db.order.count({ where: { placedAt: { gte: from, lt: to } } }),
      db.order.groupBy({
        by: ['status'],
        where: { placedAt: { gte: from, lt: to } },
        _count: true,
      }),
      // Money actually collected in range (verified payments only).
      db.payment.aggregate({
        _sum: { amount: true },
        where: { status: 'SUCCEEDED', paidAt: { gte: from, lt: to } },
      }),
      // Outstanding COD balance across all confirmed COD orders (not just range).
      db.order.aggregate({
        _sum: { amountDueOnDelivery: true },
        where: { paymentOption: 'PAY_ON_DELIVERY', paymentStatus: 'COMMITMENT_PAID' },
      }),
      db.refund.aggregate({
        _sum: { amount: true },
        where: { status: 'SUCCEEDED', processedAt: { gte: from, lt: to } },
      }),
      db.user.count({ where: { role: 'CUSTOMER' } }),
      db.product.count({ where: { status: { not: 'ARCHIVED' } } }),
      db.inventory.count({ where: { quantityOnHand: { lte: 0 } } }),
      db.order.findMany({
        orderBy: { placedAt: 'desc' },
        take: 8,
        select: {
          orderNumber: true,
          email: true,
          total: true,
          status: true,
          paymentStatus: true,
          placedAt: true,
        },
      }),
      db.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          reference: true,
          provider: true,
          purpose: true,
          status: true,
          amount: true,
          paidAt: true,
          order: { select: { orderNumber: true } },
        },
      }),
      db.orderItem.groupBy({
        by: ['productId', 'productName'],
        where: {
          order: { placedAt: { gte: from, lt: to }, status: { notIn: ['CANCELLED', 'FAILED'] } },
        },
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 5,
      }),
      db.$queryRaw<{ day: Date; orders: bigint; revenue: Decimal }[]>`
        SELECT date_trunc('day', placed_at) AS day,
               count(*)::bigint AS orders,
               COALESCE(sum(total), 0) AS revenue
        FROM orders
        WHERE placed_at >= ${from} AND placed_at < ${to}
          AND status NOT IN ('CANCELLED','FAILED')
        GROUP BY 1 ORDER BY 1
      `,
      // Collected today (verified payments only) — independent of the range filter.
      db.payment.aggregate({
        _sum: { amount: true },
        where: {
          status: 'SUCCEEDED',
          paidAt: {
            gte: new Date(new Date().toDateString()),
          },
        },
      }),
      db.refund.count({ where: { status: { in: ['REQUESTED', 'PROCESSING'] } } }),
    ]);

    // Low-stock count: on_hand ≤ threshold (variant-level or default 10).
    const lowStockRows = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*)::bigint AS n FROM inventory i
      WHERE i.quantity_on_hand > 0
        AND i.quantity_on_hand <= COALESCE(i.low_stock_threshold, 10)
    `;

    const grossSales = ordersInRange
      .filter((o) => !['UNPAID'].includes(o.paymentStatus))
      .reduce((s, o) => s.add(dec(o.total)), new Decimal(0));

    const statusMap = Object.fromEntries(statusCounts.map((s) => [s.status, s._count]));

    return {
      range: { from, to },
      totals: {
        totalOrders: orderCount,
        grossSales: grossSales.toFixed(2),
        collectedPayments: dec(paymentAgg._sum.amount).toFixed(2),
        outstandingCodBalances: dec(outstandingAgg._sum.amountDueOnDelivery).toFixed(2),
        refundedAmount: dec(refundAgg._sum.amount).toFixed(2),
        totalCustomers: customers,
        totalProducts: products,
        lowStockCount: Number(lowStockRows[0]?.n ?? 0),
        outOfStockCount: outOfStock,
        collectedToday: dec(todayPayments._sum.amount).toFixed(2),
        pendingRefunds,
      },
      ordersByStatus: {
        pending: statusMap['PENDING_PAYMENT'] ?? 0,
        confirmed: statusMap['CONFIRMED'] ?? 0,
        processing:
          (statusMap['PROCESSING'] ?? 0) +
          (statusMap['PACKED'] ?? 0) +
          (statusMap['DISPATCHED'] ?? 0) +
          (statusMap['OUT_FOR_DELIVERY'] ?? 0) +
          (statusMap['READY_FOR_PICKUP'] ?? 0),
        delivered: statusMap['DELIVERED'] ?? 0,
        cancelled: (statusMap['CANCELLED'] ?? 0) + (statusMap['FAILED'] ?? 0),
      },
      recentOrders,
      recentPayments,
      bestSellers: bestSellers.map((b) => ({
        productId: b.productId,
        productName: b.productName,
        quantity: b._sum.quantity ?? 0,
        revenue: dec(b._sum.lineTotal).toFixed(2),
      })),
      salesTrend: salesByDay.map((r) => ({
        day: r.day,
        orders: Number(r.orders),
        revenue: dec(r.revenue).toFixed(2),
      })),
    };
  }

  // ── Reports + CSV ──────────────────────────────────────────────

  async function getReport(q: ReportQuery): Promise<{ filename: string; csv: string }> {
    const { from, to } = resolveDateRange(q);
    switch (q.report) {
      case 'sales': {
        const rows = await db.$queryRaw<{ day: Date; orders: bigint; revenue: Decimal }[]>`
          SELECT date_trunc('day', placed_at) AS day, count(*)::bigint AS orders,
                 COALESCE(sum(total),0) AS revenue
          FROM orders WHERE placed_at >= ${from} AND placed_at < ${to}
            AND status NOT IN ('CANCELLED','FAILED')
          GROUP BY 1 ORDER BY 1`;
        return {
          filename: `sales-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((r) => [
              r.day.toISOString().slice(0, 10),
              Number(r.orders),
              r.revenue.toFixed(2),
            ]),
            ['date', 'orders', 'revenue'],
          ),
        };
      }
      case 'payments': {
        const rows = await db.payment.findMany({
          where: { createdAt: { gte: from, lt: to } },
          orderBy: { createdAt: 'asc' },
          include: { order: { select: { orderNumber: true } } },
        });
        return {
          filename: `payments-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((p) => [
              p.createdAt.toISOString(),
              p.reference,
              p.order.orderNumber,
              p.provider,
              p.purpose,
              p.status,
              p.amount.toFixed(2),
              p.amountRefunded.toFixed(2),
              p.paidAt?.toISOString() ?? '',
            ]),
            [
              'created_at',
              'reference',
              'order',
              'provider',
              'purpose',
              'status',
              'amount',
              'refunded',
              'paid_at',
            ],
          ),
        };
      }
      case 'cod-collections': {
        const rows = await db.payment.findMany({
          where: { purpose: 'DELIVERY_BALANCE', createdAt: { gte: from, lt: to } },
          include: {
            order: { select: { orderNumber: true } },
            collectedBy: { select: { email: true } },
          },
          orderBy: { createdAt: 'asc' },
        });
        return {
          filename: `cod-collections-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((p) => [
              p.createdAt.toISOString(),
              p.order.orderNumber,
              p.reference,
              p.status,
              p.collectionChannel ?? '',
              p.amount.toFixed(2),
              p.collectedBy?.email ?? '',
            ]),
            ['recorded_at', 'order', 'reference', 'status', 'channel', 'amount', 'collected_by'],
          ),
        };
      }
      case 'outstanding-balances': {
        const rows = await db.order.findMany({
          where: {
            paymentStatus: { in: ['COMMITMENT_PAID', 'UNPAID'] },
            amountDueOnDelivery: { gt: 0 },
            status: { notIn: ['CANCELLED', 'FAILED'] },
          },
          orderBy: { placedAt: 'asc' },
        });
        return {
          filename: `outstanding-balances-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((o) => [
              o.orderNumber,
              o.email,
              o.status,
              o.total.toFixed(2),
              o.amountDueOnDelivery.toFixed(2),
              o.placedAt.toISOString(),
            ]),
            ['order', 'customer', 'status', 'total', 'outstanding', 'placed_at'],
          ),
        };
      }
      case 'refunds': {
        const rows = await db.refund.findMany({
          where: { createdAt: { gte: from, lt: to } },
          include: {
            order: { select: { orderNumber: true } },
            payment: { select: { reference: true } },
            requestedBy: { select: { email: true } },
            reviewedBy: { select: { email: true } },
          },
          orderBy: { createdAt: 'asc' },
        });
        return {
          filename: `refunds-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((r) => [
              r.createdAt.toISOString(),
              r.reference,
              r.order.orderNumber,
              r.payment.reference,
              r.amount.toFixed(2),
              r.status,
              r.reason ?? '',
              r.requestedBy?.email ?? '',
              r.reviewedBy?.email ?? '',
              r.reviewedAt?.toISOString() ?? '',
            ]),
            [
              'requested_at',
              'refund_ref',
              'order',
              'payment_ref',
              'amount',
              'status',
              'reason',
              'requested_by',
              'reviewed_by',
              'reviewed_at',
            ],
          ),
        };
      }
      case 'best-sellers': {
        const rows = await db.orderItem.groupBy({
          by: ['productId', 'productName'],
          where: {
            order: { placedAt: { gte: from, lt: to }, status: { notIn: ['CANCELLED', 'FAILED'] } },
          },
          _sum: { quantity: true, lineTotal: true },
          orderBy: { _sum: { quantity: 'desc' } },
          take: 50,
        });
        return {
          filename: `best-sellers-${from.toISOString().slice(0, 10)}.csv`,
          csv: toCsv(
            rows.map((r) => [
              r.productName,
              r._sum.quantity ?? 0,
              dec(r._sum.lineTotal).toFixed(2),
            ]),
            ['product', 'units_sold', 'revenue'],
          ),
        };
      }
      case 'low-stock': {
        const rows = await db.$queryRaw<
          {
            sku: string;
            product: string;
            variant: string;
            on_hand: number;
            reserved: number;
            threshold: number | null;
          }[]
        >`
          SELECT v.sku, p.name AS product, v.name AS variant,
                 i.quantity_on_hand AS on_hand, i.quantity_reserved AS reserved,
                 i.low_stock_threshold AS threshold
          FROM inventory i
          JOIN product_variants v ON v.id = i.variant_id
          JOIN products p ON p.id = v.product_id
          WHERE i.quantity_on_hand <= COALESCE(i.low_stock_threshold, 10)
          ORDER BY i.quantity_on_hand ASC`;
        return {
          filename: 'low-stock.csv',
          csv: toCsv(
            rows.map((r) => [
              r.sku,
              r.product,
              r.variant,
              r.on_hand,
              r.reserved,
              r.threshold ?? '',
            ]),
            ['sku', 'product', 'variant', 'on_hand', 'reserved', 'threshold'],
          ),
        };
      }
      case 'customer-growth': {
        const rows = await db.$queryRaw<{ month: Date; new_customers: bigint }[]>`
          SELECT date_trunc('month', created_at) AS month, count(*)::bigint AS new_customers
          FROM users WHERE role = 'CUSTOMER' AND created_at >= ${from} AND created_at < ${to}
          GROUP BY 1 ORDER BY 1`;
        return {
          filename: 'customer-growth.csv',
          csv: toCsv(
            rows.map((r) => [r.month.toISOString().slice(0, 7), Number(r.new_customers)]),
            ['month', 'new_customers'],
          ),
        };
      }
      case 'fulfilment': {
        const rows = await db.order.groupBy({
          by: ['status'],
          where: { placedAt: { gte: from, lt: to } },
          _count: true,
        });
        const avgFulfilment = await db.$queryRaw<{ hours: number | null }[]>`
          SELECT AVG(EXTRACT(EPOCH FROM (d.delivered_at - o.placed_at)) / 3600) AS hours
          FROM orders o JOIN deliveries d ON d.order_id = o.id
          WHERE o.status = 'DELIVERED' AND o.placed_at >= ${from} AND o.placed_at < ${to}
            AND d.delivered_at IS NOT NULL`;
        return {
          filename: 'fulfilment.csv',
          csv: toCsv(
            [
              ...rows.map((r) => [r.status, r._count]),
              ['AVG_FULFILMENT_HOURS', avgFulfilment[0]?.hours?.toFixed(1) ?? ''],
            ],
            ['status', 'count'],
          ),
        };
      }
      default:
        throw HttpError.badRequest('Unknown report');
    }
  }

  // ── Inventory ──────────────────────────────────────────────────

  async function listInventory(q: InventoryQuery) {
    const where: Prisma.InventoryWhereInput = {
      ...(q.search
        ? {
            variant: {
              OR: [
                { sku: { contains: q.search, mode: 'insensitive' } },
                { product: { name: { contains: q.search, mode: 'insensitive' } } },
              ],
            },
          }
        : {}),
    };
    const [rows, total] = await db.$transaction([
      db.inventory.findMany({
        where,
        include: {
          variant: {
            select: {
              id: true,
              sku: true,
              name: true,
              product: { select: { name: true, id: true } },
            },
          },
        },
        orderBy: { variant: { productId: 'asc' } },
        ...page(q),
      }),
      db.inventory.count({ where }),
    ]);
    let items = rows;
    // low/out filters use the threshold-aware query (per-variant or default 10).
    if (q.filter !== 'all') {
      const flagged =
        q.filter === 'out'
          ? await db.$queryRaw<{ variant_id: string }[]>`
              SELECT variant_id FROM inventory WHERE quantity_on_hand <= 0`
          : await db.$queryRaw<{ variant_id: string }[]>`
              SELECT variant_id FROM inventory
              WHERE quantity_on_hand > 0
                AND quantity_on_hand <= COALESCE(low_stock_threshold, 10)`;
      const set = new Set(flagged.map((r) => r.variant_id));
      items = items.filter((r) => set.has(r.variantId));
    }
    return {
      items: items.map((r) => ({
        variantId: r.variantId,
        sku: r.variant.sku,
        productName: r.variant.product.name,
        productId: r.variant.product.id,
        variantName: r.variant.name,
        quantityOnHand: r.quantityOnHand,
        quantityReserved: r.quantityReserved,
        available: r.quantityOnHand - r.quantityReserved,
        lowStockThreshold: r.lowStockThreshold,
        isLow: r.quantityOnHand <= (r.lowStockThreshold ?? 10) && r.quantityOnHand > 0,
        isOut: r.quantityOnHand <= 0,
      })),
      ...meta(total, q),
    };
  }

  /** Atomic stock adjustment + immutable movement record + audit, in one tx. */
  async function adjustInventory(variantId: string, input: InventoryAdjustInput, actorId: string) {
    const variant = await db.productVariant.findUnique({ where: { id: variantId } });
    if (!variant) throw HttpError.notFound('Variant not found');
    const updated = await db.$queryRaw<{ quantity_on_hand: number }[]>`
      UPDATE inventory
      SET quantity_on_hand = quantity_on_hand + ${input.delta}, updated_at = NOW()
      WHERE variant_id = ${variantId}
        AND quantity_on_hand + ${input.delta} >= 0
      RETURNING quantity_on_hand`;
    if (updated.length !== 1) {
      throw HttpError.conflict('Stock cannot go below zero');
    }
    const onHandAfter = updated[0]!.quantity_on_hand;
    const onHandBefore = onHandAfter - input.delta;
    const [movement] = await db.$transaction([
      db.inventoryMovement.create({
        data: {
          variantId,
          delta: input.delta,
          onHandBefore,
          onHandAfter,
          reason: input.reason,
          note: input.note,
          actorId,
        },
      }),
    ]);
    return { movement, quantityOnHand: onHandAfter };
  }

  async function listInventoryMovements(variantId: string, q: { page: number; pageSize: number }) {
    const [items, total] = await db.$transaction([
      db.inventoryMovement.findMany({
        where: { variantId },
        include: { actor: { select: { firstName: true, lastName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        ...page(q),
      }),
      db.inventoryMovement.count({ where: { variantId } }),
    ]);
    return { items, ...meta(total, q) };
  }

  // ── Customers ──────────────────────────────────────────────────

  async function listCustomers(q: CustomerQuery) {
    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
      ...(q.search
        ? {
            OR: [
              { email: { contains: q.search, mode: 'insensitive' } },
              { phone: { contains: q.search, mode: 'insensitive' } },
              { firstName: { contains: q.search, mode: 'insensitive' } },
              { lastName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await db.$transaction([
      db.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          customerType: true,
          isActive: true,
          emailVerifiedAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...page(q),
      }),
      db.user.count({ where }),
    ]);
    const spend = await db.order.groupBy({
      by: ['userId'],
      where: {
        userId: { in: items.map((i) => i.id) },
        paymentStatus: { not: 'UNPAID' },
        status: { notIn: ['CANCELLED', 'FAILED'] },
      },
      _sum: { total: true, amountDueOnDelivery: true },
    });
    const spendMap = new Map(spend.map((s) => [s.userId, s]));
    return {
      items: items.map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        name: `${u.firstName} ${u.lastName}`.trim(),
        customerType: u.customerType,
        isActive: u.isActive,
        emailVerified: u.emailVerifiedAt !== null,
        registeredAt: u.createdAt,
        orderCount: u._count.orders,
        totalSpent: dec(spendMap.get(u.id)?._sum.total).toFixed(2),
        outstandingBalance: dec(spendMap.get(u.id)?._sum.amountDueOnDelivery).toFixed(2),
      })),
      ...meta(total, q),
    };
  }

  async function getCustomer(id: string) {
    const user = await db.user.findFirst({
      where: { id, role: 'CUSTOMER' },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        customerType: true,
        businessName: true,
        isActive: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        addresses: {
          select: {
            id: true,
            recipientName: true,
            phone: true,
            line1: true,
            city: true,
            state: true,
            isDefault: true,
          },
        },
        orders: {
          orderBy: { placedAt: 'desc' },
          take: 20,
          select: {
            orderNumber: true,
            total: true,
            status: true,
            paymentStatus: true,
            amountDueOnDelivery: true,
            placedAt: true,
          },
        },
      },
    });
    if (!user) throw HttpError.notFound('Customer not found');
    const spend = await db.order.aggregate({
      _sum: { total: true, amountDueOnDelivery: true },
      _count: true,
      where: {
        userId: id,
        paymentStatus: { not: 'UNPAID' },
        status: { notIn: ['CANCELLED', 'FAILED'] },
      },
    });
    return {
      ...user,
      stats: {
        orderCount: spend._count,
        totalSpent: dec(spend._sum.total).toFixed(2),
        outstandingBalance: dec(spend._sum.amountDueOnDelivery).toFixed(2),
      },
    };
  }

  // ── Staff & roles ──────────────────────────────────────────────

  async function listStaff(q: StaffQuery) {
    const where: Prisma.UserWhereInput = {
      role: { in: ['STAFF', 'MANAGER', 'ADMIN'] },
      ...(q.search
        ? {
            OR: [
              { email: { contains: q.search, mode: 'insensitive' } },
              { firstName: { contains: q.search, mode: 'insensitive' } },
              { lastName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await db.$transaction([
      db.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
        ...page(q),
      }),
      db.user.count({ where }),
    ]);
    return { items, ...meta(total, q) };
  }

  async function createStaff(input: CreateStaffInput) {
    const exists = await db.user.findUnique({ where: { email: input.email } });
    if (exists) throw HttpError.conflict('A user with this email already exists');
    return db.user.create({
      data: {
        email: input.email,
        passwordHash: await argon2.hash(input.password, ARGON2_OPTIONS),
        firstName: input.firstName,
        lastName: input.lastName,
        role: input.role,
        emailVerifiedAt: new Date(),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async function updateStaff(targetId: string, input: UpdateStaffInput, actor: User) {
    const target = await db.user.findUnique({ where: { id: targetId } });
    if (!target || !['STAFF', 'MANAGER', 'ADMIN'].includes(target.role)) {
      throw HttpError.notFound('Staff member not found');
    }
    if (
      target.id === actor.id &&
      ((input.role !== undefined && input.role !== target.role) || input.isActive === false)
    ) {
      throw HttpError.badRequest('You cannot change your own role or deactivate yourself');
    }
    const demotingAdmin =
      target.role === 'ADMIN' &&
      ((input.role !== undefined && input.role !== 'ADMIN') || input.isActive === false);
    if (demotingAdmin) {
      const otherAdmins = await db.user.count({
        where: { role: 'ADMIN', isActive: true, id: { not: target.id } },
      });
      if (otherAdmins === 0) {
        throw HttpError.conflict('The last active administrator cannot be demoted or deactivated');
      }
    }
    const updated = await db.user.update({
      where: { id: targetId },
      data: {
        ...(input.role ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
      },
    });
    // Revoke all sessions of a demoted/deactivated member immediately.
    if (input.isActive === false || (input.role && input.role !== target.role)) {
      await db.session.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { updated, before: { role: target.role, isActive: target.isActive } };
  }

  // ── Promotions ─────────────────────────────────────────────────

  async function listDiscounts() {
    return db.discount.findMany({
      orderBy: { createdAt: 'desc' },
      include: { product: { select: { name: true } }, category: { select: { name: true } } },
    });
  }

  async function upsertDiscount(input: DiscountInput, id?: string) {
    const data = {
      name: input.name,
      type: input.type,
      value: input.value,
      scope: input.scope,
      categoryId: input.scope === 'CATEGORY' ? input.categoryId! : null,
      productId: input.scope === 'PRODUCT' ? input.productId! : null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      isActive: input.isActive,
    };
    if (id) return db.discount.update({ where: { id }, data });
    return db.discount.create({ data });
  }

  async function listCoupons() {
    return db.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { redemptions: true } } },
    });
  }

  async function upsertCoupon(input: CouponInput, id?: string) {
    const data = {
      code: input.code,
      description: input.description,
      type: input.type,
      value: input.value,
      minOrderAmount: input.minOrderAmount ?? null,
      maxDiscountAmount: input.maxDiscountAmount ?? null,
      usageLimit: input.usageLimit ?? null,
      usageLimitPerUser: input.usageLimitPerUser ?? null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      isActive: input.isActive,
    };
    try {
      if (id) return await db.coupon.update({ where: { id }, data });
      return await db.coupon.create({ data });
    } catch (e) {
      if (String(e).includes('Unique constraint'))
        throw HttpError.conflict('Coupon code already exists');
      throw e;
    }
  }

  // ── Finance / payments ─────────────────────────────────────────

  async function listPayments(q: PaymentQuery) {
    const where: Prisma.PaymentWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.purpose ? { purpose: q.purpose } : {}),
      ...(q.from || q.to
        ? {
            createdAt: {
              gte: q.from ? new Date(q.from) : undefined,
              lt: q.to ? new Date(new Date(q.to).getTime() + 86_400_000) : undefined,
            },
          }
        : {}),
      ...(q.search
        ? {
            OR: [
              { reference: { contains: q.search, mode: 'insensitive' } },
              { order: { orderNumber: { contains: q.search, mode: 'insensitive' } } },
              { order: { email: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await db.$transaction([
      db.payment.findMany({
        where,
        include: {
          order: { select: { orderNumber: true, email: true } },
          refunds: { select: { id: true, status: true, amount: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...page(q),
      }),
      db.payment.count({ where }),
    ]);
    return { items, ...meta(total, q) };
  }

  async function getPayment(id: string) {
    const payment = await db.payment.findUnique({
      where: { id },
      include: {
        order: { select: { orderNumber: true, email: true, paymentStatus: true } },
        refunds: {
          orderBy: { createdAt: 'desc' },
          include: {
            requestedBy: { select: { email: true } },
            reviewedBy: { select: { email: true } },
          },
        },
        events: {
          orderBy: { receivedAt: 'desc' },
          take: 10,
          select: {
            providerEventId: true,
            type: true,
            signatureValid: true,
            processingError: true,
            receivedAt: true,
          },
        },
        collectedBy: { select: { email: true } },
      },
    });
    if (!payment) throw HttpError.notFound('Payment not found');
    return payment;
  }

  // ── Refunds ────────────────────────────────────────────────────

  async function listRefunds(q: RefundQuery) {
    const where: Prisma.RefundWhereInput = { ...(q.status ? { status: q.status } : {}) };
    const [items, total] = await db.$transaction([
      db.refund.findMany({
        where,
        include: {
          order: { select: { orderNumber: true, email: true } },
          payment: { select: { reference: true, purpose: true } },
          requestedBy: { select: { email: true, firstName: true, lastName: true } },
          reviewedBy: { select: { email: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...page(q),
      }),
      db.refund.count({ where }),
    ]);
    return { items, ...meta(total, q) };
  }

  /** A refund request always starts as REQUESTED — never auto-approved. */
  async function requestRefund(input: RefundRequestInput, actorId: string) {
    const payment = await db.payment.findUnique({
      where: { id: input.paymentId },
      include: {
        order: true,
        refunds: { where: { status: { in: ['REQUESTED', 'PROCESSING', 'SUCCEEDED'] } } },
      },
    });
    if (!payment) throw HttpError.notFound('Payment not found');
    if (payment.status !== 'SUCCEEDED')
      throw HttpError.conflict('Only verified payments can be refunded');
    const refundable = dec(payment.amount).sub(dec(payment.amountRefunded));
    const pending = payment.refunds.reduce((s, r) => s.add(dec(r.amount)), new Decimal(0));
    const available = refundable.sub(pending);
    if (dec(input.amount).gt(available)) {
      throw HttpError.conflict(`Refund exceeds the refundable amount of ₦${available.toFixed(2)}`);
    }
    // COD commitment fees are subject to the documented business policy.
    if (payment.purpose === 'COMMITMENT_FEE') {
      const policy = deps.codCommitmentRefundPolicy ?? 'manual_review_only';
      if (policy !== 'manual_review_only' && policy !== 'non_refundable') {
        throw HttpError.conflict(
          `COD commitment refund policy "${policy}" does not permit this refund`,
        );
      }
      if (policy === 'non_refundable') {
        throw HttpError.conflict('COD commitment fees are non-refundable by store policy');
      }
      // manual_review_only — allowed, but flagged in the reason.
    }
    return db.refund.create({
      data: {
        orderId: payment.orderId,
        paymentId: payment.id,
        amount: input.amount,
        reason: input.reason,
        requestedById: actorId,
        reference: `RF-${payment.order.orderNumber}-${randomBytes(4).toString('hex').toUpperCase()}`,
      },
      include: {
        order: { select: { orderNumber: true } },
        payment: { select: { reference: true } },
      },
    });
  }

  async function reviewRefund(refundId: string, input: RefundReviewInput, reviewer: User) {
    const refund = await db.refund.findUnique({
      where: { id: refundId },
      include: { payment: true },
    });
    if (!refund) throw HttpError.notFound('Refund not found');
    if (refund.status !== 'REQUESTED' && refund.status !== 'PROCESSING') {
      throw HttpError.conflict(`Refund is already ${refund.status}`);
    }
    if (input.decision === 'REJECT') {
      return db.refund.update({
        where: { id: refundId },
        data: {
          status: 'REJECTED',
          reviewedById: reviewer.id,
          reviewedAt: new Date(),
          reviewNote: input.note,
        },
      });
    }
    // Approve: attempt the provider refund only for online payments with a charge id.
    let providerRefundId: string | null = null;
    let providerError: string | null = null;
    if (
      refund.payment.provider === 'BACHS' &&
      refund.payment.providerChargeId &&
      deps.provider?.createRefund
    ) {
      try {
        const r = await deps.provider.createRefund({
          chargeId: refund.payment.providerChargeId,
          amount: refund.amount.toFixed(2),
          reference: refund.reference,
          reason: refund.reason ?? undefined,
        });
        providerRefundId = r.refundId;
      } catch (e) {
        providerError = e instanceof Error ? e.message : 'Provider refund failed';
      }
    }
    // The refund is only SUCCEEDED when the provider actually confirmed; otherwise
    // it stays PROCESSING and never rewrites the payment record silently.
    return db.$transaction(async (tx) => {
      const status =
        refund.payment.provider === 'OFFLINE' || providerRefundId
          ? 'SUCCEEDED'
          : providerError
            ? 'FAILED'
            : 'PROCESSING';
      const updated = await tx.refund.update({
        where: { id: refundId },
        data: {
          status,
          providerRefundId,
          reviewNote: input.note ?? providerError ?? undefined,
          reviewedById: reviewer.id,
          reviewedAt: new Date(),
          processedAt: status === 'SUCCEEDED' ? new Date() : null,
        },
      });
      if (status === 'SUCCEEDED') {
        await tx.payment.update({
          where: { id: refund.paymentId },
          data: { amountRefunded: { increment: refund.amount } },
        });
        const payment = await tx.payment.findUniqueOrThrow({ where: { id: refund.paymentId } });
        const fullyRefunded = dec(payment.amountRefunded).gte(dec(payment.amount));
        const anyRefund = dec(payment.amountRefunded).gt(0);
        await tx.order.update({
          where: { id: refund.orderId },
          data: {
            paymentStatus: fullyRefunded
              ? 'REFUNDED'
              : anyRefund
                ? 'PARTIALLY_REFUNDED'
                : undefined,
          },
        });
      }
      return updated;
    });
  }

  // ── Audit logs (read-only) ─────────────────────────────────────

  async function listAuditLogs(q: AuditLogQuery) {
    const where: Prisma.AdminActivityLogWhereInput = {
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.action ? { action: { contains: q.action, mode: 'insensitive' } } : {}),
      ...(q.from || q.to
        ? {
            createdAt: {
              gte: q.from ? new Date(q.from) : undefined,
              lt: q.to ? new Date(new Date(q.to).getTime() + 86_400_000) : undefined,
            },
          }
        : {}),
    };
    const [items, total] = await db.$transaction([
      db.adminActivityLog.findMany({
        where,
        include: {
          actor: { select: { email: true, firstName: true, lastName: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...page(q),
      }),
      db.adminActivityLog.count({ where }),
    ]);
    return { items, ...meta(total, q) };
  }

  // ── Business settings ──────────────────────────────────────────

  async function updateBusinessSettings(input: BusinessSettingsInput) {
    return db.storeSettings.update({
      where: { id: 1 },
      data: {
        storeName: input.storeName,
        tagline: input.tagline ?? undefined,
        supportEmail: input.supportEmail || null,
        supportPhone: input.supportPhone || null,
        businessAddress: input.businessAddress,
        logoUrl: input.logoUrl || null,
        defaultMinOrderQuantity: input.defaultMinOrderQuantity,
        defaultLowStockThreshold: input.defaultLowStockThreshold,
        orderNumberPrefix: input.orderNumberPrefix,
        fullOnlinePaymentEnabled: input.fullOnlinePaymentEnabled,
        payOnDeliveryEnabled: input.payOnDeliveryEnabled,
        podCommitmentFeePercent: input.podCommitmentFeePercent ?? null,
        standardDeliveryEnabled: input.standardDeliveryEnabled,
        expressDeliveryEnabled: input.expressDeliveryEnabled,
        storePickupEnabled: input.storePickupEnabled,
        pickupInfo: input.pickupInfo,
        notifyOrderPlaced: input.notifyOrderPlaced,
        notifyPaymentConfirmed: input.notifyPaymentConfirmed,
        notifyOrderFulfilled: input.notifyOrderFulfilled,
      },
    });
  }

  // ── Delivery zones ─────────────────────────────────────────────

  async function listDeliveryZones() {
    return db.deliveryZone.findMany({ orderBy: { state: 'asc' } });
  }

  async function upsertDeliveryZone(
    state: string,
    input: { deliveryFee: string; isActive: boolean },
  ) {
    return db.deliveryZone.upsert({
      where: { state },
      create: { state, deliveryFee: input.deliveryFee, isActive: input.isActive },
      update: { deliveryFee: input.deliveryFee, isActive: input.isActive },
    });
  }

  async function deleteDeliveryZone(state: string) {
    return db.deliveryZone.delete({ where: { state } }).then(
      () => null,
      () => {
        throw HttpError.notFound('Zone not found');
      },
    );
  }

  return {
    getDashboard,
    getReport,
    listInventory,
    adjustInventory,
    listInventoryMovements,
    listCustomers,
    getCustomer,
    listStaff,
    createStaff,
    updateStaff,
    listDiscounts,
    upsertDiscount,
    listCoupons,
    upsertCoupon,
    listPayments,
    getPayment,
    listRefunds,
    requestRefund,
    reviewRefund,
    listAuditLogs,
    updateBusinessSettings,
    listDeliveryZones,
    upsertDeliveryZone,
    deleteDeliveryZone,
  };
}

export type ManagementService = ReturnType<typeof createManagementService>;
