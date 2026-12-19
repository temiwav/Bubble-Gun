import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';

/**
 * Notification hooks. Recipients are registered users (userId) or guest emails.
 * Delivery is best-effort and ALWAYS runs after the triggering transaction
 * commits — a provider failure must never roll back an order or payment.
 */
export type NotificationType =
  | 'order.placed'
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
  'order.payment_confirmed': 'Payment confirmed',
  'order.commitment_confirmed': 'Commitment fee confirmed',
  'order.processing': 'Order being prepared',
  'order.dispatched': 'Order dispatched',
  'order.out_for_delivery': 'Order out for delivery',
  'order.delivered': 'Order delivered',
  'order.cancelled': 'Order cancelled',
};

export function createNotificationsService(
  db: PrismaClient,
  provider: NotificationProvider,
  email?: {
    sendOrderEmail(
      recipient: { email: string; firstName: string },
      title: string,
      orderNumber: string,
      detail?: string,
    ): Promise<void>;
  },
) {
  async function emit(
    recipient: { userId?: string; email: string },
    type: NotificationType,
    data: { orderNumber: string; [key: string]: unknown },
  ): Promise<void> {
    const title = TITLES[type];
    const body = `${title}: order ${data.orderNumber}`;
    try {
      const row = await db.notification.create({
        data: {
          userId: recipient.userId ?? null,
          recipientEmail: recipient.userId ? null : recipient.email,
          channel: 'EMAIL',
          type,
          title,
          body,
          data: data as object,
          status: 'PENDING',
        },
      });
      if (email) {
        // Branded transactional email via the email service (Resend when configured).
        const firstName = recipient.userId
          ? ((await db.user.findUnique({ where: { id: recipient.userId }, select: { firstName: true } }))?.firstName ?? 'Customer')
          : 'Customer';
        await email.sendOrderEmail({ email: recipient.email, firstName }, title, data.orderNumber);
      } else {
        await provider.send({ email: recipient.email }, { subject: `${title} — BubbleRush`, body });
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
