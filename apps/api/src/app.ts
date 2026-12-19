import 'express-async-errors';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import { API_PREFIX } from '@bubblerush/shared';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { attachUser } from './middleware/auth.js';
import { apiLimiter } from './middleware/rate-limit.js';
import { createOriginValidator, originCheck } from './middleware/csrf.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createCustomersRouter } from './modules/customers/customers.routes.js';
import { createCatalogueRouter } from './modules/catalogue/catalogue.routes.js';
import { createCatalogueService } from './modules/catalogue/catalogue.service.js';
import { createCartRouter } from './modules/cart/cart.routes.js';
import { createCartService } from './modules/cart/cart.service.js';
import { createWishlistRouter } from './modules/wishlist/wishlist.routes.js';
import { createWishlistService } from './modules/wishlist/wishlist.service.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAdminService } from './modules/admin/admin.service.js';
import { createManagementRouter } from './modules/admin/management.routes.js';
import { createManagementService } from './modules/admin/management.service.js';
import { createStorageProvider, LocalStorageProvider } from './storage/storage.js';
import type { StorageProvider } from './storage/storage.js';
import { trackTask } from './lib/tasks.js';
import { createInternalRouter } from './modules/internal/internal.routes.js';
import { createCheckoutRouter } from './modules/checkout/checkout.routes.js';
import { createCheckoutService } from './modules/checkout/checkout.service.js';
import { createOrdersRouter, createAdminOrdersRouter } from './modules/orders/orders.routes.js';
import { createOrdersService } from './modules/orders/orders.service.js';
import { createPaymentsRouter, createWebhookRouter } from './modules/payments/payment.routes.js';
import { createPaymentService } from './modules/payments/payment.service.js';
import { createDynamicProvider, createMockProvider } from './payments/provider.js';
import {
  createIntegrationCredentialsService,
  createIntegrationTester,
} from './modules/integrations/integrations.service.js';
import { createIntegrationsRouter } from './modules/integrations/integrations.routes.js';
import { createEmailService } from './modules/email/email.service.js';
import {
  createSettingsRouter,
  createAdminSettingsRouter,
} from './modules/settings/settings.routes.js';
import {
  createNotificationsService,
  createLogNotificationProvider,
} from './modules/notifications/notifications.service.js';

export type AppDeps = {
  logger: Logger;
  corsOrigins: string[];
  /** Dev only: also trust http loopback origins on any port. */
  allowDevLoopbackOrigins?: boolean;
  checkDatabase: () => Promise<boolean>;
  version: string;
  db: PrismaClient;
  storage?: StorageProvider;
};

export function createApp(deps: AppDeps): Express {
  const app = express();
  const db = deps.db;
  const storage = deps.storage ?? createStorageProvider();

  const integrations = createIntegrationCredentialsService({
    db,
    logger: deps.logger,
    masterKey: env.SECRETS_ENCRYPTION_KEY,
  });
  const integrationTester = createIntegrationTester({
    db,
    logger: deps.logger,
    masterKey: env.SECRETS_ENCRYPTION_KEY,
    webBaseUrl: env.WEB_BASE_URL,
    apiPublicUrl: env.API_PUBLIC_URL,
  });
  const email = createEmailService({
    db,
    logger: deps.logger,
    integrations,
    webBaseUrl: env.WEB_BASE_URL,
  });
  const auth = createAuthService({
    db,
    sessionTtlDays: env.SESSION_TTL_DAYS,
    onTokenIssued: (user, type, rawToken) => {
      deps.logger.info({ userId: user.id, type }, 'Verification token issued');
      const task =
        type === 'PASSWORD_RESET'
          ? email.sendPasswordResetEmail(user, rawToken)
          : email.sendVerificationEmail(user, rawToken);
      // Awaited by issueVerificationToken so the delivery always completes —
      // also tracked so any long-running server drain stays a harmless no-op.
      trackTask(
        task.catch((e) => deps.logger.error({ err: e, type }, 'Auth email delivery failed')),
      );
      return task;
      if (env.NODE_ENV === 'development') {
        deps.logger.debug({ rawToken }, 'Dev verification token');
      }
    },
  });
  const cart = createCartService({ db, guestCartTtlDays: env.GUEST_CART_TTL_DAYS });
  const wishlist = createWishlistService(db);
  const catalogue = createCatalogueService(db);
  const admin = createAdminService(db);
  // Provider resolution order: admin-configured Bachs credentials (integration
  // store) -> env-var credentials -> mock (development only).
  const provider = createDynamicProvider({
    resolveBachs: async () => integrations.getBachsRuntime(),
    envBachs:
      env.PAYMENT_PROVIDER === 'bachs' && env.BACHS_SECRET_KEY
        ? {
            baseUrl: env.BACHS_API_BASE_URL,
            secretKey: env.BACHS_SECRET_KEY,
            webhookSecret: env.BACHS_WEBHOOK_SECRET,
          }
        : null,
    mock: env.NODE_ENV === 'production' ? null : createMockProvider(env.WEB_BASE_URL),
  });
  const notifications = createNotificationsService(
    db,
    createLogNotificationProvider(deps.logger),
    email,
    env.WEB_BASE_URL,
  );
  const checkout = createCheckoutService({
    db,
    provider,
    webBaseUrl: env.WEB_BASE_URL,
    checkoutTtlMinutes: env.CHECKOUT_SESSION_TTL_MINUTES,
    guestOrderTokenDays: env.GUEST_ORDER_TOKEN_DAYS,
    notifications,
  });
  const payments = createPaymentService({ db, provider, notifications });
  const orders = createOrdersService(db, notifications);
  const management = createManagementService({ db, provider });

  // Scheduled sweep: expire stale payments and release their stock reservations
  // so abandoned checkouts cannot hold inventory forever. unref() keeps it from
  // blocking shutdown/tests. Disable with RESERVATION_SWEEP_INTERVAL_MS=0.
  // Skipped on Vercel (functions freeze between invocations) — the platform's
  // scheduler calls GET /api/v1/internal/sweep instead; see internal.routes.ts.
  if (env.RESERVATION_SWEEP_INTERVAL_MS > 0 && !process.env.VERCEL) {
    let sweeping = false;
    const timer = setInterval(() => {
      if (sweeping) return;
      sweeping = true;
      payments
        .releaseExpiredReservations()
        .then((n) => n > 0 && deps.logger.info({ expired: n }, 'Released expired reservations'))
        .catch((e) => deps.logger.error({ err: e }, 'Reservation sweep failed'))
        .finally(() => {
          sweeping = false;
        });
    }, env.RESERVATION_SWEEP_INTERVAL_MS);
    timer.unref();
  }

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger: deps.logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id = typeof incoming === 'string' && incoming.length <= 128 ? incoming : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    }),
  );
  app.use(helmet());
  const originOpts = { allowDevLoopback: deps.allowDevLoopbackOrigins === true };
  const isTrustedOrigin = createOriginValidator(deps.corsOrigins, originOpts);
  app.use(
    cors({
      // Reflect the request origin only when trusted — never a wildcard with credentials.
      origin: (origin, cb) => cb(null, !origin || isTrustedOrigin(origin)),
      credentials: true,
    }),
  );
  // Webhooks get the raw body before JSON parsing for signature verification.
  app.use(
    `${API_PREFIX}/webhooks`,
    express.raw({ type: '*/*', limit: '256kb' }),
    createWebhookRouter(payments, () => void integrations.recordWebhook('bachs')),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(apiLimiter);
  app.use(originCheck(deps.corsOrigins, originOpts));
  app.use(attachUser({ db }));

  // Locally stored product images (only mounted when the local storage
  // provider is active — Supabase objects are served from its public URLs).
  if (storage instanceof LocalStorageProvider) {
    app.use(
      '/uploads',
      express.static(resolve(env.UPLOAD_DIR), { fallthrough: true, maxAge: '1h' }),
    );
  }

  app.use(
    `${API_PREFIX}/health`,
    createHealthRouter({ checkDatabase: deps.checkDatabase, version: deps.version }),
  );
  app.use(`${API_PREFIX}/auth`, createAuthRouter({ auth, cart, wishlist, integrations }));
  app.use(`${API_PREFIX}/settings`, createSettingsRouter(db));
  app.use(
    `${API_PREFIX}/admin/integrations`,
    createIntegrationsRouter({ db, tester: integrationTester }),
  );
  app.use(`${API_PREFIX}/admin/settings`, createAdminSettingsRouter(db));
  app.use(`${API_PREFIX}/customers`, createCustomersRouter(db, auth));
  app.use(`${API_PREFIX}/catalogue`, createCatalogueRouter(catalogue));
  app.use(`${API_PREFIX}/cart`, createCartRouter(cart));
  app.use(`${API_PREFIX}/wishlist`, createWishlistRouter(wishlist));
  app.use(`${API_PREFIX}/checkout`, createCheckoutRouter(checkout));
  app.use(`${API_PREFIX}/orders`, createOrdersRouter(db, orders));
  app.use(`${API_PREFIX}/payments`, createPaymentsRouter(db, payments, provider));
  app.use(`${API_PREFIX}/admin/orders`, createAdminOrdersRouter(db, orders));
  app.use(`${API_PREFIX}/admin`, createAdminRouter(db, admin, storage));
  app.use(`${API_PREFIX}/admin`, createManagementRouter(management, admin, db));
  app.use(`${API_PREFIX}/internal`, createInternalRouter({ payments, email }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
