import type { AdminOrderQuery, AdminUpdateOrderStatusInput } from '@bubblerush/shared';
import type { OrderStatus, Prisma, PrismaClient, User } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../lib/http-error.js';
import { hashToken } from '../../lib/tokens.js';
import type { NotificationsService } from '../notifications/notifications.service.js';

const ORDER_INCLUDE = {
  items: true,
  payments: { orderBy: { createdAt: 'asc' as const } },
  delivery: true,
  statusHistory: {
    orderBy: { createdAt: 'asc' as const },
    include: { actor: { select: { firstName: true, lastName: true } } },
  },
} as const;

/** Staff-facing detail additionally includes internal notes and user ids. */
const ADMIN_INCLUDE = {
  ...ORDER_INCLUDE,
  notes: {
    orderBy: { createdAt: 'desc' as const },
    include: { author: { select: { firstName: true, lastName: true } } },
  },
  user: { select: { id: true, email: true, firstName: true, lastName: true } },
} as const;

/** Legal forward transitions for staff fulfilment updates. */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED', 'FAILED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PACKED', 'CANCELLED'],
  PACKED: ['DISPATCHED', 'READY_FOR_PICKUP', 'CANCELLED'],
  DISPATCHED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  READY_FOR_PICKUP: ['DELIVERED', 'FAILED'],
  DELIVERED: [],
  CANCELLED: [],
  FAILED: [],
};

function serializeOrder(order: Record<string, unknown>) {
  // No accessTokenHash or internal ids leak outward; decimals serialize as strings.
  const { accessTokenHash: _t, accessTokenExpiresAt: _e, userId: _u, ...rest } = order;
  return rest;
}

export function createOrdersService(db: PrismaClient, notifications?: NotificationsService) {
  /** Orders for the signed-in customer. */
  async function listForUser(userId: string, page: number, pageSize: number) {
    const [total, orders] = await db.$transaction([
      db.order.count({ where: { userId } }),
      db.order.findMany({
        where: { userId },
        orderBy: { placedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { items: { select: { quantity: true, lineTotal: true } } },
      }),
    ]);
    return {
      items: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentOption: o.paymentOption,
        total: o.total,
        amountDueOnDelivery: o.amountDueOnDelivery,
        itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        placedAt: o.placedAt,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async function getForUser(userId: string, orderNumber: string) {
    const order = await db.order.findFirst({
      where: { orderNumber },
      include: ORDER_INCLUDE,
    });
    if (!order) throw HttpError.notFound('Order not found');
    if (order.userId !== userId) throw HttpError.forbidden('This order belongs to another account');
    return serializeOrder(order);
  }

  /** Guest access: order number + the opaque token issued at checkout. */
  async function getForGuest(orderNumber: string, token: string) {
    const order = await db.order.findFirst({
      where: {
        orderNumber,
        userId: null,
        accessTokenHash: hashToken(token),
        accessTokenExpiresAt: { gt: new Date() },
      },
      include: ORDER_INCLUDE,
    });
    if (!order) throw HttpError.notFound('Order not found');
    return serializeOrder(order);
  }

  // ── Admin / staff ────────────────────────────────────────────

  async function listAdmin(query: AdminOrderQuery) {
    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status as OrderStatus } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            placedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };
    const [total, orders] = await db.$transaction([
      db.order.count({ where }),
      db.order.findMany({
        where,
        orderBy: { placedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      items: orders.map(serializeOrder),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async function getAdmin(idOrNumber: string) {
    const order = await db.order.findFirst({
      where: { OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }] },
      include: ADMIN_INCLUDE,
    });
    if (!order) throw HttpError.notFound('Order not found');
    return order;
  }

  async function updateStatus(actor: User, idOrNumber: string, input: AdminUpdateOrderStatusInput) {
    const order = await db.order.findFirst({
      where: { OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }] },
    });
    if (!order) throw HttpError.notFound('Order not found');
    if (!TRANSITIONS[order.status].includes(input.status)) {
      throw HttpError.conflict(`Cannot move an order from ${order.status} to ${input.status}`);
    }
    if (order.status === 'PENDING_PAYMENT') {
      throw HttpError.conflict(
        'Awaiting payment verification — the order cannot be advanced manually',
      );
    }
    await db.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: input.status,
          ...(input.status === 'CANCELLED' || input.status === 'FAILED'
            ? { cancelledAt: new Date(), cancellationReason: input.note ?? input.status }
            : {}),
        },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, status: input.status, actorId: actor.id, note: input.note },
      });
      if (input.status === 'DISPATCHED' || input.status === 'OUT_FOR_DELIVERY') {
        await tx.delivery.update({
          where: { orderId: order.id },
          data: { status: 'OUT_FOR_DELIVERY', dispatchedAt: new Date() },
        });
      } else if (input.status === 'DELIVERED') {
        await tx.delivery.update({
          where: { orderId: order.id },
          data: { status: 'DELIVERED', deliveredAt: new Date() },
        });
      }
    });
    const noteType =
      input.status === 'PROCESSING'
        ? 'order.processing'
        : input.status === 'DISPATCHED'
          ? 'order.dispatched'
          : input.status === 'OUT_FOR_DELIVERY'
            ? 'order.out_for_delivery'
            : input.status === 'DELIVERED'
              ? 'order.delivered'
              : input.status === 'CANCELLED'
                ? 'order.cancelled'
                : null;
    if (noteType) {
      await notifications?.emit(
        { userId: order.userId ?? undefined, email: order.email },
        noteType,
        { orderNumber: order.orderNumber },
      );
    }
    return getAdmin(order.id);
  }

  /**
   * Staff records the COD balance collected at the door. Only OFFLINE
   * DELIVERY_BALANCE payments; over-collection is rejected.
   */
  async function collectDeliveryBalance(
    actor: User,
    idOrNumber: string,
    input: { amount: string; channel: string; note?: string },
  ) {
    const order = await db.order.findFirst({
      where: { OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }] },
      include: { payments: true },
    });
    if (!order) throw HttpError.notFound('Order not found');
    if (order.paymentOption !== 'PAY_ON_DELIVERY') {
      throw HttpError.conflict('This order has no delivery balance');
    }
    if (order.paymentStatus !== 'COMMITMENT_PAID') {
      throw HttpError.conflict('The commitment fee has not been verified for this order');
    }
    const amount = new Decimal(input.amount);
    if (amount.lte(0)) throw HttpError.badRequest('Amount must be positive');
    const collected = order.payments
      .filter((p) => p.purpose === 'DELIVERY_BALANCE' && p.status === 'SUCCEEDED')
      .reduce((sum, p) => sum.add(p.amount), new Decimal(0));
    const outstanding = new Decimal(order.amountDueOnDelivery).sub(collected);
    if (amount.gt(outstanding)) {
      throw HttpError.conflict(
        `Amount exceeds the outstanding balance of ₦${outstanding.toFixed(2)}`,
      );
    }
    const count = order.payments.filter((p) => p.purpose === 'DELIVERY_BALANCE').length;
    const fullyPaid = amount.eq(outstanding);
    const payment = await db.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: {
          orderId: order.id,
          provider: 'OFFLINE',
          purpose: 'DELIVERY_BALANCE',
          status: 'SUCCEEDED',
          amount,
          reference: `${order.orderNumber}-BAL-${count + 1}`,
          collectedById: actor.id,
          collectionChannel: input.channel,
          collectedAt: new Date(),
          paidAt: new Date(),
        },
      });
      if (fullyPaid) {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'PAID' },
        });
      }
      return p;
    });
    return { payment, outstanding: outstanding.sub(amount).toFixed(2), fullyPaid };
  }

  async function addNote(actor: User, idOrNumber: string, body: string) {
    const order = await db.order.findFirst({
      where: { OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }] },
    });
    if (!order) throw HttpError.notFound('Order not found');
    return db.orderNote.create({ data: { orderId: order.id, authorId: actor.id, body } });
  }

  return {
    listForUser,
    getForUser,
    getForGuest,
    listAdmin,
    getAdmin,
    updateStatus,
    collectDeliveryBalance,
    addNote,
  };
}

export type OrdersService = ReturnType<typeof createOrdersService>;
