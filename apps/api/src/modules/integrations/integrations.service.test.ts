import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import pino from 'pino';
import { createIntegrationCredentialsService } from './integrations.service.js';

const MASTER = 'integration-test-master-key';

type SecretRow = {
  configId: string;
  key: string;
  ciphertext: string;
  iv: string;
  authTag: string;
};

/** Minimal in-memory fake of the integrationConfig/integrationSecret tables. */
function fakeDb() {
  const configs = new Map<
    string,
    {
      id: string;
      provider: string;
      enabled: boolean;
      environment: string;
      config: unknown;
      lastTestedAt: Date | null;
      lastTestOk: boolean | null;
      lastTestMessage: string | null;
      lastWebhookAt: Date | null;
    }
  >();
  const secrets = new Map<string, SecretRow>();
  const withSecrets = (row: NonNullable<ReturnType<typeof configs.get>>) => ({
    ...row,
    secrets: [...secrets.values()].filter((s) => s.configId === row.id),
  });
  const ensure = (provider: string) => {
    if (!configs.has(provider)) {
      configs.set(provider, {
        id: `cfg-${provider}`,
        provider,
        enabled: false,
        environment: 'sandbox',
        config: {},
        lastTestedAt: null,
        lastTestOk: null,
        lastTestMessage: null,
        lastWebhookAt: null,
      });
    }
    return withSecrets(configs.get(provider)!);
  };
  const db = {
    integrationConfig: {
      upsert: async ({ where: { provider } }: { where: { provider: string } }) =>
        ensure(provider),
      findUnique: async ({
        where: { provider },
        include,
      }: {
        where: { provider: string };
        include?: { secrets?: { where?: { key?: string } } };
      }) => {
        const row = configs.get(provider);
        if (!row) return null;
        if (!include?.secrets) return row;
        return {
          ...row,
          secrets: [...secrets.values()].filter(
            (s) =>
              s.configId === row.id && (!include.secrets?.where?.key || s.key === include.secrets.where.key),
          ),
        };
      },
      update: async ({
        where: { provider },
        data,
      }: {
        where: { provider: string };
        data: Record<string, unknown>;
      }) => {
        const row = configs.get(provider) ?? (configs.set(provider, {
          id: `cfg-${provider}`,
          provider,
          enabled: false,
          environment: 'sandbox',
          config: {},
          lastTestedAt: null,
          lastTestOk: null,
          lastTestMessage: null,
          lastWebhookAt: null,
        }), configs.get(provider)!);
        Object.assign(row, data);
        return withSecrets(row);
      },
    },
    integrationSecret: {
      upsert: async ({
        where: { configId_key },
        create,
        update,
      }: {
        where: { configId_key: { configId: string; key: string } };
        create: SecretRow;
        update: Partial<SecretRow>;
      }) => {
        const id = `${configId_key.configId}:${configId_key.key}`;
        const existing = secrets.get(id);
        if (existing) secrets.set(id, { ...existing, ...update });
        else secrets.set(id, create);
      },
      deleteMany: async ({ where }: { where: { configId: string; key: string } }) => {
        secrets.delete(`${where.configId}:${where.key}`);
      },
    },
  };
  return db as unknown as PrismaClient;
}

const logger = pino({ level: 'silent' });

function svc() {
  return createIntegrationCredentialsService({ db: fakeDb(), logger, masterKey: MASTER });
}

describe('integration credentials service', () => {
  it('stores secrets encrypted and never returns them via view()', async () => {
    const s = svc();
    const view = await s.setSecrets('resend', { apiKey: 'sk_live_should_not_leak' });
    expect(view.secrets.apiKey).toBe(true);
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain('sk_live_should_not_leak');
  });

  it('decrypts stored secrets at runtime', async () => {
    const s = svc();
    await s.setSecrets('resend', { apiKey: 'resend-key-abc' });
    expect(await s.getSecret('resend', 'apiKey')).toBe('resend-key-abc');
  });

  it('clears a secret when set to empty string', async () => {
    const s = svc();
    await s.setSecrets('resend', { apiKey: 'resend-key-abc' });
    const view = await s.setSecrets('resend', { apiKey: '' });
    expect(view.secrets.apiKey).toBeUndefined();
    expect(await s.getSecret('resend', 'apiKey')).toBeNull();
  });

  it('returns no resend runtime until enabled + configured', async () => {
    const s = svc();
    await s.setSecrets('resend', { apiKey: 'k' });
    await s.updateConfig('resend', { config: { senderEmail: 'hi@bubblerush.ng' } });
    // Not enabled yet -> no runtime.
    expect(await s.getResendRuntime()).toBeNull();
    await s.updateConfig('resend', { enabled: true });
    const runtime = await s.getResendRuntime();
    expect(runtime?.apiKey).toBe('k');
    expect(runtime?.senderEmail).toBe('hi@bubblerush.ng');
  });

  it('switches bachs credentials by environment', async () => {
    const s = svc();
    await s.setSecrets('bachs', {
      'apiKey.sandbox': 'sandbox-key',
      'apiKey.live': 'live-key',
      'webhookSecret.live': 'live-wh',
    });
    await s.updateConfig('bachs', { enabled: true, environment: 'sandbox' });
    expect((await s.getBachsRuntime())?.apiKey).toBe('sandbox-key');
    await s.updateConfig('bachs', { environment: 'live' });
    const live = await s.getBachsRuntime();
    expect(live?.apiKey).toBe('live-key');
    expect(live?.webhookSecret).toBe('live-wh');
    // Disable -> runtime disabled.
    await s.updateConfig('bachs', { enabled: false });
    expect(await s.getBachsRuntime()).toBeNull();
  });

  it('merges config patches without clobbering other keys', async () => {
    const s = svc();
    await s.updateConfig('supabase', { config: { projectUrl: 'https://x.supabase.co' } });
    const view = await s.updateConfig('supabase', { config: { projectRef: 'x' } });
    expect(view.config.projectUrl).toBe('https://x.supabase.co');
    expect(view.config.projectRef).toBe('x');
  });

  it('records test results and webhook timestamps', async () => {
    const s = svc();
    const view = await s.recordTest('google', true, 'ok');
    expect(view.lastTestOk).toBe(true);
    expect(view.lastTestMessage).toBe('ok');
    expect(view.lastTestedAt).toBeTruthy();
    await s.recordWebhook('bachs');
    const after = await s.view('bachs');
    expect(after.lastWebhookAt).toBeTruthy();
  });
});
