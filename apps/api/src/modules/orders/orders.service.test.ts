import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import type { PrismaClient, User } from '@prisma/client';
import { createOrdersService } from './orders.service.js';
import { hashToken } from '../../lib/tokens.js';

const staff = { id: 'staff1', role: 'STAFF' } as User;

function dbWith(order: Record<string, unknown>) {
  const calls = { statusUpdates: 0, history: 0, paymentsCreated: 0 };
  const db = {
    order: {
      findFirst: async () => order,
      update: async () => {
        calls.statusUpdates++;
      },
    },
    orderStatusHistory: {
      create: async () => {
        calls.history++;
      },
    },
    orderNote: { create: async ({ data }: { data: unknown }) => data },
    delivery: { update: async () => {} },
    payment: {
      create: async ({ data }: { data: { reference: string } }) => {
        calls.paymentsCreated++;
        return data;
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  } as unknown as PrismaClient;
  return { db, calls };
}

const codOrder = {
  id: 'o1',
  orderNumber: 'BR-2026-0000002',
  email: 'c@e.com',
  userId: null,
  status: 'CONFIRMED',
  paymentStatus: 'COMMITMENT_PAID',
  paymentOption: 'PAY_ON_DELIVERY',
  amountDueOnDelivery: new Decimal('6000.00'),
  payments: [
    { id: 'p1', purpose: 'COMMITMENT_FEE', status: 'SUCCEEDED', amount: new Decimal('1500.00') },
  ],
} as const;

describe('orders service', () => {
  it('rejects an illegal status transition', async () => {
    const { db } = dbWith({ ...codOrder, status: 'CONFIRMED' });
    const svc = createOrdersService(db);
    await expect(
      svc.updateStatus(staff, 'BR-2026-0000002', { status: 'DELIVERED' }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('blocks manual changes while payment is still pending', async () => {
    const { db } = dbWith({ ...codOrder, status: 'PENDING_PAYMENT', paymentStatus: 'UNPAID' });
    const svc = createOrdersService(db);
    await expect(svc.updateStatus(staff, 'o1', { status: 'CANCELLED' })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it('records a legal transition plus history', async () => {
    const { db, calls } = dbWith({ ...codOrder });
    const svc = createOrdersService(db);
    await svc.updateStatus(staff, 'o1', { status: 'PROCESSING' });
    expect(calls.statusUpdates).toBe(1);
    expect(calls.history).toBe(1);
  });

  it('rejects over-collection of the delivery balance', async () => {
    const { db } = dbWith({ ...codOrder });
    const svc = createOrdersService(db);
    await expect(
      svc.collectDeliveryBalance(staff, 'o1', { amount: '7000.00', channel: 'CASH' }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('rejects collection before the commitment fee is verified', async () => {
    const { db } = dbWith({ ...codOrder, paymentStatus: 'UNPAID' });
    const svc = createOrdersService(db);
    await expect(
      svc.collectDeliveryBalance(staff, 'o1', { amount: '6000.00', channel: 'CASH' }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('records a full balance collection and marks the order PAID', async () => {
    const { db, calls } = dbWith({ ...codOrder });
    let newStatus: string | undefined;
    (db.order as { update: unknown }).update = async (arg: { data: { paymentStatus: string } }) => {
      newStatus = arg.data.paymentStatus;
    };
    const svc = createOrdersService(db);
    const result = await svc.collectDeliveryBalance(staff, 'o1', {
      amount: '6000.00',
      channel: 'CASH',
    });
    expect(calls.paymentsCreated).toBe(1);
    expect(result.fullyPaid).toBe(true);
    expect(newStatus).toBe('PAID');
  });

  it('allows partial collection and keeps the balance outstanding', async () => {
    const { db } = dbWith({ ...codOrder });
    const svc = createOrdersService(db);
    const result = await svc.collectDeliveryBalance(staff, 'o1', {
      amount: '2000.00',
      channel: 'POS',
    });
    expect(result.fullyPaid).toBe(false);
    expect(result.outstanding).toBe('4000.00');
  });

  it('only serves a guest order with the right token', async () => {
    const token = 'guest-token-1234567890';
    const withToken = {
      ...codOrder,
      accessTokenHash: hashToken(token),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
    };
    // findFirst is stubbed to only match the hashed token query.
    const db = {
      order: {
        findFirst: async (arg: { where: { accessTokenHash: string } }) =>
          arg.where.accessTokenHash === hashToken(token) ? withToken : null,
      },
    } as unknown as PrismaClient;
    const svc = createOrdersService(db);
    await expect(svc.getForGuest('BR-2026-0000002', 'wrong-token-00000000')).rejects.toMatchObject({
      statusCode: 404,
    });
    const found = await svc.getForGuest('BR-2026-0000002', token);
    expect(found.orderNumber).toBe('BR-2026-0000002');
    expect((found as Record<string, unknown>).accessTokenHash).toBeUndefined();
  });
});
