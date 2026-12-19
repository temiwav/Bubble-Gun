import { Router } from 'express';
import {
  bachsConfigSchema,
  googleConfigSchema,
  integrationSecretsSchema,
  resendConfigSchema,
  resendTestSchema,
  supabaseConfigSchema,
} from '@bubblerush/shared';
import { auditLog } from '../../lib/audit.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { createIntegrationTester } from './integrations.service.js';

type Tester = ReturnType<typeof createIntegrationTester>;

/**
 * Admin integration management. Every route requires ADMIN — integration
 * settings control payment/email delivery so staff cannot change them.
 * Secret values are write-only; responses contain configured flags only.
 */
export function createIntegrationsRouter(deps: { db: Parameters<typeof auditLog>[0]; tester: Tester }) {
  const { db, tester } = deps;
  const creds = tester.creds;
  const router = Router();
  router.use(requireAuth(), requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    res.json({ data: await creds.listAll() });
  });

  // ── Supabase ──────────────────────────────────────────────────
  router.put(
    '/supabase/config',
    validate({ body: supabaseConfigSchema }),
    async (req, res) => {
      const body = res.locals.validated!.body as { projectUrl: string; anonKey?: string };
      const view = await creds.updateConfig('supabase', {
        config: { projectUrl: body.projectUrl || null },
        enabled: Boolean(body.projectUrl),
      });
      if (body.anonKey) await creds.setSecrets('supabase', { anonKey: body.anonKey });
      await auditLog(db, req, { action: 'integration.supabase_save', entityType: 'Integration', entityId: 'supabase' });
      res.json({ data: await creds.view('supabase') ?? view });
    },
  );
  router.put(
    '/supabase/secrets',
    validate({ body: integrationSecretsSchema }),
    async (req, res) => {
      const { secrets } = res.locals.validated!.body as { secrets: Record<string, string> };
      const allowed = ['serviceRoleKey', 'anonKey'];
      const filtered = Object.fromEntries(Object.entries(secrets).filter(([k]) => allowed.includes(k)));
      const view = await creds.setSecrets('supabase', filtered);
      await auditLog(db, req, { action: 'integration.secrets_update', entityType: 'Integration', entityId: 'supabase', metadata: { slots: Object.keys(filtered) } });
      res.json({ data: view });
    },
  );
  router.post('/supabase/test', async (_req, res) => {
    const result = await tester.testSupabase();
    const view = await creds.recordTest('supabase', result.ok, result.message);
    res.json({ data: { ...result, integration: view } });
  });

  // ── Resend ────────────────────────────────────────────────────
  router.put(
    '/resend/config',
    validate({ body: resendConfigSchema }),
    async (req, res) => {
      const body = res.locals.validated!.body as Record<string, string>;
      const view = await creds.updateConfig('resend', {
        config: {
          senderName: body.senderName || null,
          senderEmail: body.senderEmail || null,
          supportEmail: body.supportEmail || null,
          websiteUrl: body.websiteUrl || null,
        },
        enabled: Boolean(body.senderEmail),
      });
      await auditLog(db, req, { action: 'integration.resend_save', entityType: 'Integration', entityId: 'resend' });
      res.json({ data: view });
    },
  );
  router.put(
    '/resend/secrets',
    validate({ body: integrationSecretsSchema }),
    async (req, res) => {
      const { secrets } = res.locals.validated!.body as { secrets: Record<string, string> };
      const allowed = ['apiKey', 'webhookSigningSecret'];
      const filtered = Object.fromEntries(Object.entries(secrets).filter(([k]) => allowed.includes(k)));
      const view = await creds.setSecrets('resend', filtered);
      await auditLog(db, req, { action: 'integration.secrets_update', entityType: 'Integration', entityId: 'resend', metadata: { slots: Object.keys(filtered) } });
      res.json({ data: view });
    },
  );
  router.post(
    '/resend/test',
    validate({ body: resendTestSchema }),
    async (req, res) => {
      const { testRecipient } = res.locals.validated!.body as { testRecipient?: string };
      const result = await tester.testResend(testRecipient);
      const view = await creds.recordTest('resend', result.ok, result.message);
      res.json({ data: { ...result, integration: view } });
    },
  );

  // ── Bachs ─────────────────────────────────────────────────────
  router.put(
    '/bachs/config',
    validate({ body: bachsConfigSchema }),
    async (req, res) => {
      const body = res.locals.validated!.body as { environment: 'sandbox' | 'live'; checkoutEnabled: boolean };
      const view = await creds.updateConfig('bachs', {
        environment: body.environment,
        enabled: body.checkoutEnabled,
      });
      await auditLog(db, req, { action: 'integration.bachs_save', entityType: 'Integration', entityId: 'bachs', metadata: { environment: body.environment, checkoutEnabled: body.checkoutEnabled } });
      res.json({ data: view });
    },
  );
  router.put(
    '/bachs/secrets',
    validate({ body: integrationSecretsSchema }),
    async (req, res) => {
      const { secrets } = res.locals.validated!.body as { secrets: Record<string, string> };
      const allowed = [
        'apiKey.sandbox',
        'apiKey.live',
        'webhookSecret.sandbox',
        'webhookSecret.live',
      ];
      const filtered = Object.fromEntries(Object.entries(secrets).filter(([k]) => allowed.includes(k)));
      const view = await creds.setSecrets('bachs', filtered);
      await auditLog(db, req, { action: 'integration.secrets_update', entityType: 'Integration', entityId: 'bachs', metadata: { slots: Object.keys(filtered) } });
      res.json({ data: view });
    },
  );
  router.post('/bachs/test', async (_req, res) => {
    const result = await tester.testBachs();
    const view = await creds.recordTest('bachs', result.ok, result.message);
    res.json({ data: { ...result, integration: view } });
  });

  // ── Google OAuth ──────────────────────────────────────────────
  router.put(
    '/google/config',
    validate({ body: googleConfigSchema }),
    async (req, res) => {
      const { clientId } = res.locals.validated!.body as { clientId: string };
      const view = await creds.updateConfig('google', {
        config: { clientId: clientId || null },
        enabled: Boolean(clientId),
      });
      await auditLog(db, req, { action: 'integration.google_save', entityType: 'Integration', entityId: 'google' });
      res.json({ data: view });
    },
  );
  router.post('/google/test', async (_req, res) => {
    const result = await tester.testGoogle();
    const view = await creds.recordTest('google', result.ok, result.message);
    res.json({ data: { ...result, integration: view } });
  });

  return router;
}
