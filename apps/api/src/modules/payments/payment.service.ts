import type { Order, Payment, Prisma, PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../lib/http-error.js';
import type { PaymentProvider } from '../../payments/provider.js';
import type { NotificationsService } from '../notifications/notifications.service.js';

/**
 * Bachs webhook payload shape (docs.bachs.io — see PAYMENT_INTEGRATION.md §5).
 * `collection.succeeded` is the source of truth for a completed charge;
 * `checkout.completed` may arrive for unpaid/abandoned checkouts.
 */
export type BachsEvent = {
  id: string; // evt_...
  type: string;
  created_at?: string;
  data?: {
    reference?: string;
    checkout_id?: string;
    charge_id?: string;
    amount?: string;
    currency?: string;
    payment_status?: string;
    payment_method?: string;
    status?: string;
  };
};

export type PaymentDeps = {
  db: PrismaClient;
  provider: PaymentProvider;
  notifications?: NotificationsService;
};

export function createPaymentService({ db, provider, notifications }: PaymentDeps) {
  /** Persist the raw event (dedupe), then process it. Returns HTTP status for the webhook route. */
  async function handleWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ) {
    await provider.refreshCredentials?.();
    const verified = provider.verifyWebhookSignature(headers, rawBody);
    if (!verified.ok) {
      // Signature/auth failures are rejected so Bachs does not retry spam.
      throw HttpError.badRequest(`Webhook rejected: ${verified.reason}`);
    }
    const event = verified.payload as BachsEvent;
    if (!event?.id || typeof event.type !== 'string') {
      throw HttpError.badRequest('Malformed webhook payload');
    }

    // Dedupe: the unique (provider, provider_event_id) key makes redelivery a no-op.
    const already = await db.paymentEvent.findUnique({
      where: { provider_providerEventId: { provider: 'BACHS', providerEventId: event.id } },
    });
    if (already) return { status: 200, detail: 'duplicate' };

    const payment = event.data?.reference
      ? await db.payment.findUnique({
          where: { reference: event.data.reference },
          include: { order: true as const },
        })
      : null;
    await db.paymentEvent.create({
      data: {
        paymentId: payment?.id ?? null,
        provider: 'BACHS',
        providerEventId: event.id,
        type: event.type,
        payload: event as object,
        signatureValid: true,
        eventCreatedAt: event.created_at ? new Date(event.created_at) : null,
      },
    });

    try {
      await processEvent(event, payment);
      await db.paymentEvent.updateMany({
        where: { provider: 'BACHS', providerEventId: event.id },
        data: { processedAt: new Date() },
      });
    } catch (err) {
      await db.paymentEvent.updateMany({
        where: { provider: 'BACHS', providerEventId: event.id },
        data: { processingError: (err as Error).message },
      });
      throw err;
    }
    return { status: 200, detail: 'processed' };
  }

  async function processEvent(event: BachsEvent, payment: (Payment & { order: Order }) | null) {
    const ref = event.data?.reference;
    if (!ref) return; // Unrelated event type — stored only.
    if (!payment) throw HttpError.badRequest(`Unknown payment reference ${ref}`);

    if (event.type === 'collection.succeeded') {
      await confirmPayment(payment, event);
    } else if (event.type === 'collection.failed' || event.type === 'checkout.expired') {
      await failPayment(payment, event.type === 'checkout.expired' ? 'EXPIRED' : 'FAILED');
    } else if (event.type === 'collection.underpaid') {
      await db.payment.update({
        where: { id: payment.id },
        data: { failureReason: 'Underpaid — manual review required' },
      });
    }
    // checkout.completed and refund.* events are stored for audit; no state change
    // (checkout.completed is not proof of payment per the docs).
  }

  /**
   * Confirm a payment: verify the reported amount/currency against the stored
   * expectation, mark payment SUCCEEDED, confirm the order and convert the
   * inventory reservations into committed stock deductions — all in one
   * transaction, and idempotent on retries.
   */
  async function confirmPayment(payment: Payment & { order: Order }, event: BachsEvent) {
    const data = event.data!;
    if (payment.status === 'SUCCEEDED') return; // duplicate webhook — do nothing

    // Verify the reported amount/currency against the expected transaction.
    if (data.currency !== 'NGN' || !data.amount || !new Decimal(data.amount).eq(payment.amount)) {
      await db.payment.update({
        where: { id: payment.id },
        data: { failureReason: `Amount/currency mismatch: got ${data.amount} ${data.currency}` },
      });
      throw HttpError.badRequest('Webhook amount or currency does not match the transaction');
    }

    const notificationsToSend: {
      type: 'order.payment_confirmed' | 'order.commitment_confirmed' | 'order.confirmed';
      email: string;
      orderNumber: string;
      userId: string | null;
    }[] = [];
    await db.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCEEDED',
          paidAt: new Date(),
          providerChargeId: data.charge_id ?? null,
          providerPaymentMethod: data.payment_method ?? null,
        },
      });
      const order = payment.order;
      const newPaymentStatus =
        order.paymentOption === 'PAY_ON_DELIVERY' ? 'COMMITMENT_PAID' : 'PAID';
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: newPaymentStatus, status: 'CONFIRMED' },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: 'CONFIRMED',
          note: `Payment ${updatedPayment.reference} verified`,
        },
      });

      // Convert reservations to committed stock deductions — exactly once.
      const reservations = await tx.inventoryReservation.findMany({
        where: { orderId: order.id, status: 'ACTIVE' },
      });
      for (const r of reservations) {
        const converted = await tx.$executeRaw`
          UPDATE inventory
          SET quantity_on_hand = quantity_on_hand - ${r.quantity},
              quantity_reserved = GREATEST(quantity_reserved - ${r.quantity}, 0),
              updated_at = NOW()
          WHERE variant_id = ${r.variantId} AND quantity_on_hand >= ${r.quantity}
        `;
        if (converted !== 1) {
          throw new HttpError(
            500,
            'INTERNAL',
            `Inventory commit failed for variant ${r.variantId}`,
          );
        }
        await tx.inventoryReservation.update({
          where: { id: r.id },
          data: { status: 'COMMITTED' },
        });
      }
      notificationsToSend.push(
        {
          type:
            order.paymentOption === 'PAY_ON_DELIVERY'
              ? 'order.commitment_confirmed'
              : 'order.payment_confirmed',
          email: order.email,
          orderNumber: order.orderNumber,
          userId: order.userId,
        },
        {
          type: 'order.confirmed',
          email: order.email,
          orderNumber: order.orderNumber,
          userId: order.userId,
        },
      );
    });

    for (const n of notificationsToSend) {
      await notifications?.emit({ userId: n.userId ?? undefined, email: n.email }, n.type, {
        orderNumber: n.orderNumber,
      });
    }
  }

  /** Failed or expired payment: release the stock reservations and cancel the order. */
  async function failPayment(payment: Payment & { order: Order }, outcome: 'FAILED' | 'EXPIRED') {
    if (payment.status === 'SUCCEEDED') return; // never undo a verified payment
    await db.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: payment.id }, data: { status: outcome } });
      if (payment.order.status === 'PENDING_PAYMENT') {
        await tx.order.update({
          where: { id: payment.order.id },
          data: {
            status: 'CANCELLED',
            paymentStatus: 'FAILED',
            cancelledAt: new Date(),
            cancellationReason:
              outcome === 'EXPIRED' ? 'Payment session expired' : 'Payment failed',
          },
        });
        await tx.orderStatusHistory.create({
          data: { orderId: payment.order.id, status: 'CANCELLED' },
        });
      }
      await releaseReservations(tx, payment.order.id);
    });
    await notifications?.emit(
      { userId: payment.order.userId ?? undefined, email: payment.order.email },
      'order.cancelled',
      { orderNumber: payment.order.orderNumber },
    );
  }

  async function releaseReservations(tx: Prisma.TransactionClient, orderId: string) {
    const reservations = await tx.inventoryReservation.findMany({
      where: { orderId, status: 'ACTIVE' },
    });
    for (const r of reservations) {
      await tx.$executeRaw`
        UPDATE inventory
        SET quantity_reserved = GREATEST(quantity_reserved - ${r.quantity}, 0), updated_at = NOW()
        WHERE variant_id = ${r.variantId}
      `;
      await tx.inventoryReservation.update({
        where: { id: r.id },
        data: { status: 'RELEASED', releasedAt: new Date() },
      });
    }
  }

  /**
   * Dev-only simulated payment (mock provider): runs the exact confirmation/failure
   * path a verified webhook would take. Exposed only when the provider is mock.
   */
  async function simulate(reference: string, outcome: 'succeeded' | 'failed') {
    const payment = await db.payment.findUnique({
      where: { reference },
      include: { order: true },
    });
    if (!payment) throw HttpError.notFound('Payment not found');
    const event: BachsEvent = {
      id: `evt_sim_${Date.now()}_${payment.id.slice(-6)}`,
      type: outcome === 'succeeded' ? 'collection.succeeded' : 'collection.failed',
      data: {
        reference: payment.reference,
        checkout_id: payment.providerCheckoutId ?? undefined,
        amount: payment.amount.toString(),
        currency: 'NGN',
        charge_id: `ch_sim_${payment.id.slice(-8)}`,
        payment_method: 'CARD',
      },
    };
    if (outcome === 'succeeded') await confirmPayment(payment, event);
    else await failPayment(payment, 'FAILED');
    return { outcome, paymentId: payment.id };
  }

  /** Expire stale pending payments and release their reservations. */
  async function releaseExpiredReservations() {
    const stale = await db.payment.findMany({
      where: { status: 'PENDING', expiresAt: { lt: new Date() } },
      include: { order: true },
    });
    for (const payment of stale) {
      await failPayment(payment, 'EXPIRED');
    }
    return stale.length;
  }

  return { handleWebhook, confirmPayment, failPayment, simulate, releaseExpiredReservations };
}

export type PaymentService = ReturnType<typeof createPaymentService>;
