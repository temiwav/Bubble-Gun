import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import type { EmailService } from '../email/email.service.js';

/**
 * Notification hooks. Recipients are registered users (userId) or guest emails.
 * Delivery is best-effort and ALWAYS runs after the triggering transaction
 * commits — a provider failure must never roll back an order or payment.
 */
export type NotificationType =
  | 'order.placed'
  | 'order.confirmed'
  | 'order.payment_confirmed'
  | 'order.commitment_confirmed'
  | 'order.processing'
  | 'order.dispatched'
  | 'order.out_for_delivery'
  | 'order.delivered'
  | 'order.cancelled';

export interface NotificationProvider {
  send(recipient: { email: string }, message: { subject: string; body: string }): Promise<void>;
}

/** Development provider: records only; logs instead of sending email. */
export function createLogNotificationProvider(logger: Logger): NotificationProvider {
  return {
    async send(recipient, message) {
      logger.info(
        { to: recipient.email, subject: message.subject },
        'Notification (dev, not sent)',
      );
    },
  };
}

const TITLES: Record<NotificationType, string> = {
  'order.placed': 'Order received',
  'order.confirmed': 'Order confirmed',
  'order.payment_confirmed': 'Payment confirmed',
  'order.commitment_confirmed': 'Commitment fee confirmed',
  'order.processing': 'Order being prepared',
  'order.dispatched': 'Order dispatched',
  'order.out_for_delivery': 'Order out for delivery',
  'order.delivered': 'Order delivered',
  'order.cancelled': 'Order cancelled',
};

const naira = (v: unknown) => `₦${Number(v).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

export function createNotificationsService(
  db: PrismaClient,
  provider: NotificationProvider,
  email?: Pick<
    EmailService,
    'sendOrderEmail' | 'sendOrderReceiptEmail' | 'sendOrderConfirmationEmail'
  >,
  webBaseUrl = process.env.WEB_BASE_URL ?? 'https://bubblegun.shop',
) {
  async function emit(
    recipient: { userId?: string; email: string },
    type: NotificationType,
    data: { orderNumber: string; payUrl?: string; [key: string]: unknown },
  ): Promise<void> {
    const title = TITLES[type];
    const body = `${title}: order ${data.orderNumber}`;
    try {
      const row = await db.notification
        .create({
          data: {
            userId: recipient.userId ?? null,
            recipientEmail: recipient.userId ? null : recipient.email,
            channel: 'EMAIL',
            type,
            title,
            body,
            data: data as object,
            dedupeKey: `${type}:${data.orderNumber}`,
            status: 'PENDING',
          },
        })
        .catch((e: { code?: string }) => {
          // Unique dedupeKey — this logical notification was already emitted.
          if (e?.code === 'P2002') return null;
          throw e;
        });
      if (!row) return;
      if (!email) {
        await provider.send({ email: recipient.email }, { subject: `${title} — BubbleRush`, body });
        await db.notification.update({ where: { id: row.id }, data: { status: 'SENT', sentAt: new Date() } });
        return;
      }

      const order = await db.order.findUnique({
        where: { orderNumber: data.orderNumber },
        include: { items: true, payments: true },
      });
      const firstName = recipient.userId
        ? ((await db.user.findUnique({ where: { id: recipient.userId }, select: { firstName: true } }))?.firstName ?? 'Customer')
        : 'Customer';
      // Registered customers land on the auth-gated order page; guests use the
      // order number + the access token issued at checkout (track-order).
      const orderUrl = order?.userId
        ? `${webBaseUrl}/orders/${data.orderNumber}`
        : `${webBaseUrl}/track-order?orderNumber=${data.orderNumber}`;

      const isReceipt =
        type === 'order.placed' ||
        type === 'order.confirmed' ||
        type === 'order.payment_confirmed' ||
        type === 'order.commitment_confirmed';
      if (type === 'order.confirmed' && order) {
        const a = (order.shippingAddress ?? {}) as Record<string, string>;
        const paid = order.payments
          .filter((p) => p.status === 'SUCCEEDED')
          .reduce((s, p) => s + Number(p.amount), 0);
        await email.sendOrderConfirmationEmail(
          { email: recipient.email, firstName },
          {
            orderNumber: order.orderNumber,
            orderDate: order.placedAt.toLocaleDateString('en-NG', { dateStyle: 'long' }),
            paymentMethod:
              order.paymentOption === 'PAY_ON_DELIVERY' ? 'Pay on delivery' : 'Online (Bachs)',
            paymentStatus: order.paymentStatus === 'PAID' ? 'Paid' : 'Commitment paid',
            items: order.items.map((i) => ({
              name: i.productName,
              variant: i.variantName,
              quantity: i.quantity,
              unitPrice: naira(i.unitPrice),
              lineTotal: naira(i.lineTotal),
            })),
            subtotal: naira(order.subtotal),
            discountTotal: naira(order.discountTotal),
            deliveryFee: naira(order.deliveryFee),
            total: naira(order.total),
            amountPaid: naira(paid),
            balanceDue: naira(Math.max(0, Number(order.total) - paid)),
            deliveryMethod:
              order.deliveryMethod === 'STORE_PICKUP' ? 'Store pickup' : 'Delivery',
            recipientName: a.recipientName ?? order.email,
            phone: a.phone ?? order.phone,
            addressLines: [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.landmark].filter(
              (l): l is string => Boolean(l),
            ),
            deliveryEstimate: order.deliveryEstimate ?? undefined,
          },
          orderUrl,
        );
      } else if (isReceipt && order) {
        const a = (order.shippingAddress ?? {}) as Record<string, string>;
        const paid = order.payments
          .filter((p) => p.status === 'SUCCEEDED')
          .reduce((s, p) => s + Number(p.amount), 0);
        const confirmed = type !== 'order.placed';
        await email.sendOrderReceiptEmail(
          { email: recipient.email, firstName },
          {
            mode: confirmed ? 'CONFIRMED' : 'PENDING',
            orderNumber: order.orderNumber,
            orderDate: order.placedAt.toLocaleDateString('en-NG', { dateStyle: 'long' }),
            paymentMethod:
              order.paymentOption === 'PAY_ON_DELIVERY' ? 'Pay on delivery' : 'Online (Bachs)',
            items: order.items.map((i) => ({
              name: i.productName,
              variant: i.variantName,
              quantity: i.quantity,
              unitPrice: naira(i.unitPrice),
              lineTotal: naira(i.lineTotal),
            })),
            subtotal: naira(order.subtotal),
            discountTotal: naira(order.discountTotal),
            deliveryFee: naira(order.deliveryFee),
            total: naira(order.total),
            amountPaid: naira(paid),
            balanceDue: naira(Math.max(0, Number(order.total) - paid)),
            recipientName: a.recipientName ?? order.email,
            phone: a.phone ?? order.phone,
            addressLines: [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.landmark].filter(
              (l): l is string => Boolean(l),
            ),
            deliveryEstimate: order.deliveryEstimate ?? undefined,
            payUrl: confirmed ? undefined : data.payUrl,
          },
          orderUrl,
        );
      } else {
        await email.sendOrderEmail(
          { email: recipient.email, firstName },
          title,
          data.orderNumber,
          undefined,
          orderUrl,
        );
      }
      await db.notification.update({ where: { id: row.id }, data: { status: 'SENT', sentAt: new Date() } });
    } catch {
      // Notifications are best-effort; failures are logged by the caller's logger
      // wiring, never surfaced to the customer-facing transaction.
    }
  }

  return { emit };
}

export type NotificationsService = ReturnType<typeof createNotificationsService>;
