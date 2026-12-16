import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import type { PrismaClient } from '@prisma/client';
import { createPaymentService, type BachsEvent } from './payment.service.js';
import { createMockProvider } from '../../payments/provider.js';

function makeDb(payment: Record<string, unknown> | null) {
  const calls = {
    paymentUpdate: 0,
    orderUpdate: 0,
    history: 0,
    reservationsCommitted: 0,
    rawSql: 0,
    events: 0,
  };
  const db = {
    payment: {
      findUnique: async () => payment,
      findMany: async () => [],
      update: async () => {
        calls.paymentUpdate++;
        return payment;
      },
    },
    paymentEvent: {
      findUnique: async () => null,
      create: async () => {
        calls.events++;
      },
      updateMany: async () => {},
    },
    order: {
      update: async () => {
        calls.orderUpdate++;
      },
    },
    orderStatusHistory: {
      create: async () => {
        calls.history++;
      },
    },
    inventoryReservation: {
      findMany: async () => [{ id: 'r1', variantId: 'v1', quantity: 3, status: 'ACTIVE' }],
      update: async () => {
        calls.reservationsCommitted++;
      },
    },
    $executeRaw: async () => {
      calls.rawSql++;
      return 1;
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  } as unknown as PrismaClient;
  return { db, calls };
}

const order = {
  id: 'o1',
  orderNumber: 'BR-2026-0000001',
  email: 'c@e.com',
  userId: null,
  status: 'PENDING_PAYMENT',
  paymentOption: 'FULL_ONLINE',
} as unknown as import('@prisma/client').Order;

const event = (
  over: Partial<BachsEvent['data']> = {},
  type = 'collection.succeeded',
): BachsEvent => ({
  id: 'evt_1',
  type,
  data: {
    reference: 'BR-2026-0000001-FULL-1',
    amount: '7500.00',
    currency: 'NGN',
    charge_id: 'ch_1',
    ...over,
  },
});

const provider = createMockProvider('http://localhost:5173');

describe('payment service', () => {
  it('confirms a payment, marks the order PAID and commits reservations once', async () => {
    const payment = { id: 'p1', status: 'PENDING', amount: new Decimal('7500.00'), order };
    const { db, calls } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await svc.confirmPayment(payment as never, event());
    expect(calls.paymentUpdate).toBe(1);
    expect(calls.orderUpdate).toBe(1);
    expect(calls.reservationsCommitted).toBe(1);
    expect(calls.history).toBe(1);
  });

  it('is idempotent: a duplicate webhook does nothing', async () => {
    const payment = { id: 'p1', status: 'SUCCEEDED', amount: new Decimal('7500.00'), order };
    const { db, calls } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await svc.confirmPayment(payment as never, event());
    expect(calls.paymentUpdate).toBe(0);
    expect(calls.reservationsCommitted).toBe(0);
  });

  it('rejects a webhook whose amount does not match', async () => {
    const payment = { id: 'p1', status: 'PENDING', amount: new Decimal('7500.00'), order };
    const { db } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await expect(
      svc.confirmPayment(payment as never, event({ amount: '750.00' })),
    ).rejects.toThrow();
  });

  it('rejects a webhook in the wrong currency', async () => {
    const payment = { id: 'p1', status: 'PENDING', amount: new Decimal('7500.00'), order };
    const { db } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await expect(
      svc.confirmPayment(payment as never, event({ currency: 'USD' })),
    ).rejects.toThrow();
  });

  it('marks COD orders COMMITMENT_PAID, never PAID', async () => {
    const codOrder = { ...order, paymentOption: 'PAY_ON_DELIVERY' };
    const payment = {
      id: 'p1',
      status: 'PENDING',
      amount: new Decimal('1500.00'),
      order: codOrder,
    };
    let paymentStatus: string | undefined;
    const { db } = makeDb(payment);
    (db.order as { update: unknown }).update = async (arg: { data: { paymentStatus: string } }) => {
      paymentStatus = arg.data.paymentStatus;
    };
    const svc = createPaymentService({ db, provider });
    await svc.confirmPayment(payment as never, event({ amount: '1500.00' }));
    expect(paymentStatus).toBe('COMMITMENT_PAID');
  });

  it('releases reservations when a payment fails', async () => {
    const payment = { id: 'p1', status: 'PENDING', amount: new Decimal('7500.00'), order };
    const { db, calls } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await svc.failPayment(payment as never, 'FAILED');
    expect(calls.rawSql).toBeGreaterThan(0); // released reserved units
    expect(calls.orderUpdate).toBe(1); // order cancelled
  });

  it('never fails a payment that already succeeded', async () => {
    const payment = { id: 'p1', status: 'SUCCEEDED', amount: new Decimal('7500.00'), order };
    const { db, calls } = makeDb(payment);
    const svc = createPaymentService({ db, provider });
    await svc.failPayment(payment as never, 'FAILED');
    expect(calls.paymentUpdate).toBe(0);
  });

  it('rejects a webhook with a bad signature', async () => {
    const badProvider = {
      name: 'BACHS',
      createCheckoutSession: async () => ({ checkoutId: 'x', checkoutUrl: 'x', expiresAt: null }),
      verifyWebhookSignature: () => ({ ok: false as const, reason: 'bad_signature' as const }),
    };
    const { db } = makeDb(null);
    const svc = createPaymentService({ db, provider: badProvider });
    await expect(svc.handleWebhook(Buffer.from('{}'), {})).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('deduplicates webhook deliveries by provider event id', async () => {
    const { db } = makeDb(null);
    let created = false;
    (db.paymentEvent as { findUnique: unknown }).findUnique = async () =>
      created ? { id: 'e1' } : null;
    const svc = createPaymentService({ db, provider });
    const raw = Buffer.from(
      JSON.stringify({ id: 'evt_dup', type: 'checkout.completed', data: {} }),
    );
    created = true; // simulate the event already stored
    const result = await svc.handleWebhook(raw, {});
    expect(result.detail).toBe('duplicate');
  });
});
