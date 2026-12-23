import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import {
  orderConfirmationEmailTemplate,
  orderEmailTemplate,
  orderReceiptEmailTemplate,
  passwordResetTemplate,
  verifyEmailTemplate,
} from './templates.js';
import type { ReceiptItem } from './templates.js';
import type { IntegrationCredentialsService } from '../integrations/integrations.service.js';

/**
 * Transactional email via Resend (https://resend.com). Credentials and sender
 * identity come from the admin-managed integration config; when Resend is not
 * configured the service falls back to logging so dev/tests never hard-fail.
 * Every attempted delivery is recorded in `email_deliveries`.
 */
export type SendArgs = {
  to: string;
  subject: string;
  html: string;
  template: string;
};

export type EmailService = {
  send(args: SendArgs): Promise<{ ok: boolean; providerId?: string; error?: string }>;
  sendVerificationEmail(user: { email: string; firstName: string }, rawToken: string): Promise<void>;
  sendPasswordResetEmail(user: { email: string; firstName: string }, rawToken: string): Promise<void>;
  sendOrderEmail(
    recipient: { email: string; firstName: string },
    title: string,
    orderNumber: string,
    detail?: string,
    orderUrl?: string,
  ): Promise<void>;
  sendOrderReceiptEmail(
    recipient: { email: string; firstName: string },
    args: Omit<Parameters<typeof orderReceiptEmailTemplate>[0], 'firstName' | 'orderUrl' | 'items'> & {
      items: ReceiptItem[];
    },
    orderUrl: string,
  ): Promise<void>;
  sendOrderConfirmationEmail(
    recipient: { email: string; firstName: string },
    args: Omit<Parameters<typeof orderConfirmationEmailTemplate>[0], 'firstName' | 'orderUrl' | 'shopUrl' | 'items'> & {
      items: ReceiptItem[];
    },
    orderUrl: string,
  ): Promise<void>;
};

export function createEmailService(deps: {
  db: PrismaClient;
  logger: Logger;
  integrations: IntegrationCredentialsService;
  webBaseUrl: string;
}): EmailService {
  const { db, logger, integrations, webBaseUrl } = deps;

  async function send(args: SendArgs) {
    const resend = await integrations.getResendRuntime();
    if (resend) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resend.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${resend.senderName} <${resend.senderEmail}>`,
            to: [args.to],
            subject: args.subject,
            html: args.html,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
        if (res.ok) {
          await log(args, 'resend', 'SENT', payload.id);
          return { ok: true, providerId: payload.id };
        }
        const error = payload.message ?? `Resend returned ${res.status}`;
        await log(args, 'resend', 'FAILED', undefined, error);
        return { ok: false, error };
      } catch (e) {
        const error = e instanceof Error ? e.message : 'Resend request failed';
        await log(args, 'resend', 'FAILED', undefined, error);
        return { ok: false, error };
      }
    }
    logger.info({ to: args.to, subject: args.subject, template: args.template }, 'Email (dev, not sent)');
    await log(args, 'log', 'SENT');
    return { ok: true };
  }

  async function log(
    args: SendArgs,
    provider: string,
    status: 'SENT' | 'FAILED',
    providerId?: string,
    error?: string,
  ) {
    await db.emailDelivery
      .create({
        data: {
          recipient: args.to,
          subject: args.subject,
          template: args.template,
          provider,
          providerId: providerId ?? null,
          status,
          error: error ?? null,
        },
      })
      .catch((e) => logger.warn({ err: e }, 'Failed to record email delivery'));
  }

  return {
    send,
    async sendVerificationEmail(user, rawToken) {
      const t = verifyEmailTemplate({
        firstName: user.firstName,
        verifyUrl: `${webBaseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`,
      });
      await send({ to: user.email, subject: t.subject, html: t.html, template: 'auth.verify_email' });
    },
    async sendPasswordResetEmail(user, rawToken) {
      const t = passwordResetTemplate({
        firstName: user.firstName,
        resetUrl: `${webBaseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`,
      });
      await send({
        to: user.email,
        subject: t.subject,
        html: t.html,
        template: 'auth.password_reset',
      });
    },
    async sendOrderEmail(recipient, title, orderNumber, detail, orderUrl) {
      const t = orderEmailTemplate({
        firstName: recipient.firstName,
        title,
        orderNumber,
        detail,
        orderUrl: orderUrl ?? `${webBaseUrl}/orders/${orderNumber}`,
      });
      await send({
        to: recipient.email,
        subject: t.subject,
        html: t.html,
        template: 'order.notification',
      });
    },
    async sendOrderReceiptEmail(recipient, args, orderUrl) {
      const t = orderReceiptEmailTemplate({
        ...args,
        firstName: recipient.firstName,
        orderUrl,
      });
      await send({
        to: recipient.email,
        subject: t.subject,
        html: t.html,
        template: `order.${args.mode === 'CONFIRMED' ? 'payment_receipt' : 'payment_pending'}`,
      });
    },
    async sendOrderConfirmationEmail(recipient, args, orderUrl) {
      const t = orderConfirmationEmailTemplate({
        ...args,
        firstName: recipient.firstName,
        orderUrl,
        shopUrl: webBaseUrl,
      });
      await send({
        to: recipient.email,
        subject: t.subject,
        html: t.html,
        template: 'order.confirmation',
      });
    },
  };
}
