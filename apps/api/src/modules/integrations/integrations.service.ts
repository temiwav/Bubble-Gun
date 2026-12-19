import type { Logger } from 'pino';
import type { Prisma, PrismaClient } from '@prisma/client';
import { decryptSecret, encryptSecret } from '../../lib/secrets.js';
import { HttpError } from '../../lib/http-error.js';

export type Provider = 'supabase' | 'resend' | 'bachs' | 'google';
const PROVIDERS: Provider[] = ['supabase', 'resend', 'bachs', 'google'];

export type IntegrationView = {
  provider: Provider;
  enabled: boolean;
  environment: string;
  config: Record<string, unknown>;
  /** Map of secret slot name -> configured flag. Values are never returned. */
  secrets: Record<string, boolean>;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
  lastWebhookAt: string | null;
};

type Deps = { db: PrismaClient; logger: Logger; masterKey: string };

async function ensureConfig(db: PrismaClient, provider: Provider) {
  return db.integrationConfig.upsert({
    where: { provider },
    create: { provider },
    update: {},
    include: { secrets: true },
  });
}

export function createIntegrationCredentialsService(deps: Deps) {
  const { db, logger, masterKey } = deps;

  async function view(provider: Provider): Promise<IntegrationView> {
    const row = await ensureConfig(db, provider);
    return toView(row);
  }

  function toView(row: {
    provider: string;
    enabled: boolean;
    environment: string;
    config: unknown;
    lastTestedAt: Date | null;
    lastTestOk: boolean | null;
    lastTestMessage: string | null;
    lastWebhookAt: Date | null;
    secrets: { key: string }[];
  }): IntegrationView {
    const secrets: Record<string, boolean> = {};
    for (const s of row.secrets) secrets[s.key] = true;
    return {
      provider: row.provider as Provider,
      enabled: row.enabled,
      environment: row.environment,
      config: (row.config ?? {}) as Record<string, unknown>,
      secrets,
      lastTestedAt: row.lastTestedAt?.toISOString() ?? null,
      lastTestOk: row.lastTestOk,
      lastTestMessage: row.lastTestMessage,
      lastWebhookAt: row.lastWebhookAt?.toISOString() ?? null,
    };
  }

  async function listAll(): Promise<IntegrationView[]> {
    const out: IntegrationView[] = [];
    for (const p of PROVIDERS) out.push(await view(p));
    return out;
  }

  async function updateConfig(
    provider: Provider,
    patch: { enabled?: boolean; environment?: string; config?: Record<string, unknown> },
  ): Promise<IntegrationView> {
    const row = await ensureConfig(db, provider);
    const merged =
      patch.config !== undefined
        ? { ...(row.config as Record<string, unknown>), ...patch.config }
        : undefined;
    const updated = await db.integrationConfig.update({
      where: { provider },
      data: {
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
        ...(patch.environment !== undefined ? { environment: patch.environment } : {}),
        ...(merged ? { config: merged as Prisma.InputJsonValue } : {}),
      },
      include: { secrets: true },
    });
    return toView(updated);
  }

  /** Set (or clear when value === '') named secrets for a provider. */
  async function setSecrets(provider: Provider, secrets: Record<string, string>) {
    const row = await ensureConfig(db, provider);
    for (const [key, value] of Object.entries(secrets)) {
      if (value === '') {
        await db.integrationSecret.deleteMany({ where: { configId: row.id, key } });
        continue;
      }
      const enc = encryptSecret(value, masterKey);
      await db.integrationSecret.upsert({
        where: { configId_key: { configId: row.id, key } },
        create: { configId: row.id, key, ...enc },
        update: enc,
      });
    }
    return view(provider);
  }

  async function getSecret(provider: Provider, key: string): Promise<string | null> {
    const row = await db.integrationConfig.findUnique({
      where: { provider },
      include: { secrets: { where: { key } } },
    });
    const secret = row?.secrets[0];
    if (!secret) return null;
    try {
      return decryptSecret(secret, masterKey);
    } catch (e) {
      logger.error({ err: e, provider, key }, 'Failed to decrypt integration secret');
      return null;
    }
  }

  async function getConfig(provider: Provider) {
    return ensureConfig(db, provider);
  }

  async function recordTest(provider: Provider, ok: boolean, message: string) {
    const updated = await db.integrationConfig.update({
      where: { provider },
      data: { lastTestedAt: new Date(), lastTestOk: ok, lastTestMessage: message },
      include: { secrets: true },
    });
    return toView(updated);
  }

  async function recordWebhook(provider: Provider) {
    await db.integrationConfig
      .update({ where: { provider }, data: { lastWebhookAt: new Date() } })
      .catch(() => undefined);
  }

  // ── Runtime resolution used by the rest of the app ─────────────

  async function getResendRuntime(): Promise<{
    apiKey: string;
    senderName: string;
    senderEmail: string;
  } | null> {
    const row = await db.integrationConfig.findUnique({ where: { provider: 'resend' } });
    if (!row?.enabled) return null;
    const apiKey = await getSecret('resend', 'apiKey');
    const cfg = (row.config ?? {}) as { senderName?: string; senderEmail?: string };
    if (!apiKey || !cfg.senderEmail) return null;
    return { apiKey, senderName: cfg.senderName || 'BubbleRush', senderEmail: cfg.senderEmail };
  }

  async function getBachsRuntime(): Promise<{
    environment: 'sandbox' | 'live';
    apiKey: string;
    webhookSecret: string | null;
    checkoutEnabled: boolean;
  } | null> {
    const row = await db.integrationConfig.findUnique({ where: { provider: 'bachs' } });
    if (!row?.enabled) return null;
    const environment = row.environment === 'live' ? 'live' : 'sandbox';
    const apiKey = await getSecret('bachs', `apiKey.${environment}`);
    if (!apiKey) return null;
    const webhookSecret = await getSecret('bachs', `webhookSecret.${environment}`);
    return { environment, apiKey, webhookSecret, checkoutEnabled: true };
  }

  async function getGoogleClientId(): Promise<string | null> {
    const row = await db.integrationConfig.findUnique({ where: { provider: 'google' } });
    if (!row?.enabled) return null;
    const cfg = (row.config ?? {}) as { clientId?: string };
    return cfg.clientId || null;
  }

  return {
    view,
    listAll,
    updateConfig,
    setSecrets,
    getSecret,
    getConfig,
    recordTest,
    recordWebhook,
    getResendRuntime,
    getBachsRuntime,
    getGoogleClientId,
  };
}

export type IntegrationCredentialsService = ReturnType<
  typeof createIntegrationCredentialsService
>;

// ── Connection tests ────────────────────────────────────────────

const FETCH_TIMEOUT_MS = 10_000;

async function fetchJson(url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, ok: res.ok, body };
}

export function createIntegrationTester(deps: Deps & { webBaseUrl: string; apiPublicUrl: string }) {
  const creds = createIntegrationCredentialsService(deps);

  return {
    creds,

    async testSupabase(): Promise<{ ok: boolean; message: string }> {
      const row = await creds.getConfig('supabase');
      const cfg = (row.config ?? {}) as { projectUrl?: string };
      if (!cfg.projectUrl) return { ok: false, message: 'Project URL is not configured' };
      const anonKey = cfg.projectUrl ? await creds.getSecret('supabase', 'anonKey') : null;
      try {
        // Reachability + auth check: /auth/v1/health is public; 200 = reachable.
        const res = await fetch(`${cfg.projectUrl.replace(/\/$/, '')}/auth/v1/health`, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!res.ok && res.status !== 404) {
          return { ok: false, message: `Supabase responded with HTTP ${res.status}` };
        }
        if (anonKey) {
          const chk = await fetchJson(`${cfg.projectUrl.replace(/\/$/, '')}/rest/v1/`, {
            headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
          });
          if (chk.status === 401) return { ok: false, message: 'Anon key rejected (HTTP 401)' };
        }
        return { ok: true, message: `Reachable (${res.status})${anonKey ? ' — anon key accepted' : ''}` };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : 'Connection failed' };
      }
    },

    async testResend(testRecipient?: string): Promise<{ ok: boolean; message: string }> {
      const apiKey = await creds.getSecret('resend', 'apiKey');
      if (!apiKey) return { ok: false, message: 'API key is not configured' };
      try {
        const res = await fetchJson('https://api.resend.com/api-keys', {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        // /api-keys needs full-access keys; a 401 means invalid, 403 may mean
        // restricted key — fall back to a domains list which any send key can do.
        if (res.status === 401) return { ok: false, message: 'API key rejected (HTTP 401)' };
        const domains = await fetchJson('https://api.resend.com/domains', {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!domains.ok) {
          return { ok: false, message: `Resend API error (HTTP ${domains.status})` };
        }
        if (testRecipient) {
          const runtime = await creds.getResendRuntime();
          if (!runtime?.senderEmail) {
            return { ok: false, message: 'API key valid — set a sender email to send a test' };
          }
          const sent = await fetchJson('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: `${runtime.senderName} <${runtime.senderEmail}>`,
              to: [testRecipient],
              subject: 'BubbleRush — Resend configuration test',
              html: '<p>This is a configuration test email from your BubbleRush admin panel.</p>',
            }),
          });
          if (!sent.ok) {
            return {
              ok: false,
              message: `Key valid but test send failed: ${(sent.body?.message as string) ?? sent.status}`,
            };
          }
          return { ok: true, message: `API key valid — test email sent to ${testRecipient}` };
        }
        return { ok: true, message: 'API key valid — Resend API reachable' };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : 'Connection failed' };
      }
    },

    async testBachs(): Promise<{ ok: boolean; message: string }> {
      const row = await creds.getConfig('bachs');
      const environment = row.environment === 'live' ? 'live' : 'sandbox';
      const apiKey = await creds.getSecret('bachs', `apiKey.${environment}`);
      if (!apiKey) {
        return { ok: false, message: `No ${environment} API key configured` };
      }
      const cfg = (row.config ?? {}) as { baseUrl?: string };
      const baseUrl =
        cfg.baseUrl ||
        (environment === 'live' ? 'https://api.bachs.io' : 'https://sandbox-api.bachs.io');
      try {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/health`, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }).catch(() => null);
        if (!res) {
          return { ok: false, message: `Could not reach ${baseUrl}` };
        }
        if (res.status === 401 || res.status === 403) {
          return { ok: false, message: `${environment} API key rejected (HTTP ${res.status})` };
        }
        return { ok: true, message: `${environment} endpoint responded (HTTP ${res.status})` };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : 'Connection failed' };
      }
    },

    async testGoogle(): Promise<{ ok: boolean; message: string }> {
      const clientId = await creds.getGoogleClientId();
      if (!clientId) return { ok: false, message: 'Google client ID is not configured' };
      try {
        // Google's OIDC discovery doc is public; confirms reachability.
        const res = await fetch('https://accounts.google.com/.well-known/openid-configuration', {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!res.ok) return { ok: false, message: `Google OIDC endpoint HTTP ${res.status}` };
        return { ok: true, message: `Client ID ${clientId.slice(0, 18)}… configured; Google OIDC reachable` };
      } catch (e) {
        return { ok: false, message: e instanceof Error ? e.message : 'Connection failed' };
      }
    },
  };
}

export function badConfig(message: string): never {
  throw HttpError.badRequest(message);
}
