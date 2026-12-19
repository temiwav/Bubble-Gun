import { useEffect, useState, type ReactNode } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { usePageMeta } from '@/lib/use-page-meta';
import {
  Card,
  Stat,
  Empty,
  inputCls,
  btnPrimary,
  btnGhost,
  btnDanger,
} from '@/components/admin/ui';
import {
  useIntegrations,
  useSaveSupabaseConfig,
  useSaveResendConfig,
  useSaveBachsConfig,
  useSaveGoogleConfig,
  useSaveSecrets,
  useTestIntegration,
  useTestResend,
  type IntegrationView,
} from '@/features/admin/use-integrations';
import { config } from '@/lib/config';
import { API_PREFIX } from '@bubblerush/shared';

const TABS = [
  { key: 'supabase', label: 'Supabase' },
  { key: 'resend', label: 'Email (Resend)' },
  { key: 'bachs', label: 'Payments (Bachs)' },
  { key: 'google', label: 'Google OAuth' },
] as const;

type ProviderKey = (typeof TABS)[number]['key'];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-white/80">
      {label}
      {children}
    </label>
  );
}

function StatusBadge({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="text-white/40 text-xs">Not tested</span>;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
        ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
      }`}
    >
      {ok ? 'Connected' : 'Failed'}
    </span>
  );
}

function SecretField({
  label,
  configured,
  value,
  onChange,
  onClear,
}: {
  label: string;
  configured: boolean;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="password"
          className={`${inputCls} flex-1`}
          placeholder={configured ? 'Configured — saved securely' : 'Not configured'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
        />
        {configured &&
          (confirming ? (
            <>
              <button type="button" className={btnDanger} onClick={() => { onClear(); setConfirming(false); }}>
                Confirm clear
              </button>
              <button type="button" className={btnGhost} onClick={() => setConfirming(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className={btnGhost} onClick={() => setConfirming(true)}>
              Clear
            </button>
          ))}
      </div>
    </Field>
  );
}

function TestResult({ result }: { result: { ok: boolean; message: string } | null }) {
  if (!result) return null;
  return (
    <p
      role="status"
      className={`rounded-lg border p-3 text-sm ${
        result.ok
          ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
          : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
      }`}
    >
      {result.message}
    </p>
  );
}

function LastTest({ view }: { view: IntegrationView }) {
  return (
    <div className="flex items-center gap-3 text-xs text-white/50">
      <StatusBadge ok={view.lastTestOk} />
      {view.lastTestedAt && <span>Last tested {new Date(view.lastTestedAt).toLocaleString()}</span>}
      {view.lastTestMessage && <span className="text-white/40">— {view.lastTestMessage}</span>}
    </div>
  );
}

// ── Supabase ────────────────────────────────────────────────────

function SupabaseSection({ view }: { view: IntegrationView }) {
  const saveConfig = useSaveSupabaseConfig();
  const saveSecrets = useSaveSecrets('supabase');
  const test = useTestIntegration('supabase');
  const [projectUrl, setProjectUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [serviceRoleKey, setServiceRoleKey] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setProjectUrl((view.config.projectUrl as string) ?? '');
  }, [view]);

  const save = async () => {
    setSaved(false);
    await saveConfig.mutateAsync({ projectUrl, ...(anonKey ? { anonKey } : {}) });
    if (serviceRoleKey) await saveSecrets.mutateAsync({ serviceRoleKey });
    setAnonKey('');
    setServiceRoleKey('');
    setSaved(true);
  };

  return (
    <Card title="Supabase configuration">
      <div className="flex flex-col gap-4">
        <Field label="Supabase Project URL">
          <input className={inputCls} value={projectUrl} onChange={(e) => setProjectUrl(e.target.value)} placeholder="https://abcdefgh.supabase.co" />
        </Field>
        {projectUrl && (
          <p className="text-xs text-white/50">
            Project reference: <code>{projectUrl.replace(/^https:\/\//, '').split('.')[0]}</code>
          </p>
        )}
        <SecretField
          label="Publishable / Anon key"
          configured={view.secrets.anonKey === true}
          value={anonKey}
          onChange={setAnonKey}
          onClear={() => saveSecrets.mutate({ anonKey: '' })}
        />
        <SecretField
          label="Service role secret (server-side only)"
          configured={view.secrets.serviceRoleKey === true}
          value={serviceRoleKey}
          onChange={setServiceRoleKey}
          onClear={() => saveSecrets.mutate({ serviceRoleKey: '' })}
        />
        <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-white/60">
          <p className="font-semibold text-white/80">Supabase Auth setup notes</p>
          <ul className="mt-1 list-disc pl-4 space-y-1">
            <li>Google OAuth: enable the Google provider in Supabase Auth → Providers.</li>
            <li>
              Redirect URL to register in Google Cloud:{' '}
              <code>{`https://<project-ref>.supabase.co/auth/v1/callback`}</code>
            </li>
            <li>
              Allowed app URLs: <code>{window.location.origin}</code>
            </li>
            <li>Password recovery URL: <code>{`${window.location.origin}/reset-password`}</code></li>
            <li>Email verification URL: <code>{`${window.location.origin}/verify-email`}</code></li>
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={save} disabled={saveConfig.isPending || saveSecrets.isPending}>
            Save Settings
          </button>
          <button type="button" className={btnGhost} onClick={() => test.mutate()} disabled={test.isPending}>
            {test.isPending ? 'Testing…' : 'Test connection'}
          </button>
          <LastTest view={view} />
        </div>
        {saved && <p className="text-sm text-emerald-300">Saved — secrets stored securely.</p>}
        <TestResult result={test.data ?? null} />
      </div>
    </Card>
  );
}

// ── Resend ──────────────────────────────────────────────────────

function ResendSection({ view }: { view: IntegrationView }) {
  const saveConfig = useSaveResendConfig();
  const saveSecrets = useSaveSecrets('resend');
  const test = useTestResend();
  const [form, setForm] = useState({ senderName: 'BubbleRush', senderEmail: '', supportEmail: '', websiteUrl: '' });
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [testRecipient, setTestRecipient] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm({
      senderName: (view.config.senderName as string) || 'BubbleRush',
      senderEmail: (view.config.senderEmail as string) || '',
      supportEmail: (view.config.supportEmail as string) || '',
      websiteUrl: (view.config.websiteUrl as string) || '',
    });
  }, [view]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaved(false);
    await saveConfig.mutateAsync(form);
    const secrets: Record<string, string> = {};
    if (apiKey) secrets.apiKey = apiKey;
    if (webhookSecret) secrets.webhookSigningSecret = webhookSecret;
    if (Object.keys(secrets).length) await saveSecrets.mutateAsync(secrets);
    setApiKey('');
    setWebhookSecret('');
    setSaved(true);
  };

  return (
    <Card title="Resend email configuration">
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sender name">
            <input className={inputCls} value={form.senderName} onChange={set('senderName')} />
          </Field>
          <Field label="Sender email">
            <input className={inputCls} type="email" value={form.senderEmail} onChange={set('senderEmail')} placeholder="orders@yourdomain.ng" />
          </Field>
          <Field label="Support email">
            <input className={inputCls} type="email" value={form.supportEmail} onChange={set('supportEmail')} placeholder="support@yourdomain.ng" />
          </Field>
          <Field label="Website URL">
            <input className={inputCls} value={form.websiteUrl} onChange={set('websiteUrl')} placeholder="https://bubblerush.ng" />
          </Field>
        </div>
        <SecretField
          label="Resend API key"
          configured={view.secrets.apiKey === true}
          value={apiKey}
          onChange={setApiKey}
          onClear={() => saveSecrets.mutate({ apiKey: '' })}
        />
        <SecretField
          label="Webhook signing secret (optional)"
          configured={view.secrets.webhookSigningSecret === true}
          value={webhookSecret}
          onChange={setWebhookSecret}
          onClear={() => saveSecrets.mutate({ webhookSigningSecret: '' })}
        />
        <Field label="Test recipient (optional — sends a real test email)">
          <input className={inputCls} type="email" value={testRecipient} onChange={(e) => setTestRecipient(e.target.value)} placeholder="you@example.com" />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={save} disabled={saveConfig.isPending || saveSecrets.isPending}>
            Save Settings
          </button>
          <button type="button" className={btnGhost} onClick={() => test.mutate(testRecipient || undefined)} disabled={test.isPending}>
            {test.isPending ? 'Testing…' : 'Test Resend configuration'}
          </button>
          <LastTest view={view} />
        </div>
        {saved && <p className="text-sm text-emerald-300">Saved — secrets stored securely.</p>}
        <TestResult result={test.data ?? null} />
      </div>
    </Card>
  );
}

// ── Bachs ───────────────────────────────────────────────────────

function BachsSection({ view }: { view: IntegrationView }) {
  const saveConfig = useSaveBachsConfig();
  const saveSecrets = useSaveSecrets('bachs');
  const test = useTestIntegration('bachs');
  const [environment, setEnvironment] = useState<'sandbox' | 'live'>('sandbox');
  const [sandboxKey, setSandboxKey] = useState('');
  const [liveKey, setLiveKey] = useState('');
  const [sandboxWh, setSandboxWh] = useState('');
  const [liveWh, setLiveWh] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setEnvironment(view.environment === 'live' ? 'live' : 'sandbox');
  }, [view]);

  const webhookUrl = `${config.apiBaseUrl.replace(/\/$/, '')}${API_PREFIX}/webhooks/bachs`;

  const save = async () => {
    setSaved(false);
    const secrets: Record<string, string> = {};
    if (sandboxKey) secrets['apiKey.sandbox'] = sandboxKey;
    if (liveKey) secrets['apiKey.live'] = liveKey;
    if (sandboxWh) secrets['webhookSecret.sandbox'] = sandboxWh;
    if (liveWh) secrets['webhookSecret.live'] = liveWh;
    if (Object.keys(secrets).length) await saveSecrets.mutateAsync(secrets);
    await saveConfig.mutateAsync({ environment, checkoutEnabled: view.enabled });
    setSandboxKey(''); setLiveKey(''); setSandboxWh(''); setLiveWh('');
    setSaved(true);
  };

  const toggleCheckout = async () => {
    await saveConfig.mutateAsync({ environment, checkoutEnabled: !view.enabled });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Provider" value="Bachs" sub="Payment gateway" />
        <Stat
          label="Environment"
          value={view.environment === 'live' ? 'Live' : 'Sandbox'}
          sub={view.environment === 'live' ? 'Real charges' : 'Test mode'}
        />
        <Stat
          label="Checkout"
          value={view.enabled ? 'Enabled' : 'Disabled'}
          sub={view.enabled ? 'Customers can pay online' : 'Online payment off'}
        />
        <Stat
          label="Last webhook"
          value={view.lastWebhookAt ? new Date(view.lastWebhookAt).toLocaleString() : 'None yet'}
        />
      </div>

      <Card title="Credentials & environment">
        <div className="flex flex-col gap-4">
          <Field label="Environment">
            <select className={inputCls} value={environment} onChange={(e) => setEnvironment(e.target.value as 'sandbox' | 'live')}>
              <option value="sandbox">Sandbox</option>
              <option value="live">Live</option>
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <SecretField
              label="Sandbox API key"
              configured={view.secrets['apiKey.sandbox'] === true}
              value={sandboxKey}
              onChange={setSandboxKey}
              onClear={() => saveSecrets.mutate({ 'apiKey.sandbox': '' })}
            />
            <SecretField
              label="Live API key"
              configured={view.secrets['apiKey.live'] === true}
              value={liveKey}
              onChange={setLiveKey}
              onClear={() => saveSecrets.mutate({ 'apiKey.live': '' })}
            />
            <SecretField
              label="Sandbox webhook secret"
              configured={view.secrets['webhookSecret.sandbox'] === true}
              value={sandboxWh}
              onChange={setSandboxWh}
              onClear={() => saveSecrets.mutate({ 'webhookSecret.sandbox': '' })}
            />
            <SecretField
              label="Live webhook secret"
              configured={view.secrets['webhookSecret.live'] === true}
              value={liveWh}
              onChange={setLiveWh}
              onClear={() => saveSecrets.mutate({ 'webhookSecret.live': '' })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnPrimary} onClick={save} disabled={saveConfig.isPending || saveSecrets.isPending}>
              Save Settings
            </button>
            <button type="button" className={btnGhost} onClick={() => test.mutate()} disabled={test.isPending}>
              {test.isPending ? 'Testing…' : 'Test connection'}
            </button>
            <button type="button" className={view.enabled ? btnDanger : btnGhost} onClick={toggleCheckout} disabled={saveConfig.isPending}>
              {view.enabled ? 'Disable checkout' : 'Enable checkout'}
            </button>
            <LastTest view={view} />
          </div>
          {saved && <p className="text-sm text-emerald-300">Saved — secrets stored securely.</p>}
          <TestResult result={test.data ?? null} />
        </div>
      </Card>

      <Card title="Webhook configuration">
        <div className="flex flex-col gap-2 text-sm text-white/80">
          <p>Register this exact webhook URL in your Bachs dashboard:</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
              {webhookUrl}
            </code>
            <button type="button" className={btnGhost} onClick={() => navigator.clipboard.writeText(webhookUrl)}>
              Copy
            </button>
          </div>
          <p className="text-xs text-white/50">
            Required header signature: <code>X-Bachs-Signature-V2</code> (HMAC-SHA256). Use the webhook secret matching the selected environment.
          </p>
        </div>
      </Card>
    </div>
  );
}

// ── Google OAuth ────────────────────────────────────────────────

function GoogleSection({ view }: { view: IntegrationView }) {
  const saveConfig = useSaveGoogleConfig();
  const test = useTestIntegration('google');
  const [clientId, setClientId] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setClientId((view.config.clientId as string) ?? '');
  }, [view]);

  const save = async () => {
    setSaved(false);
    await saveConfig.mutateAsync({ clientId });
    setSaved(true);
  };

  return (
    <Card title="Google OAuth configuration">
      <div className="flex flex-col gap-4">
        <Field label="Google OAuth Client ID">
          <input className={inputCls} value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="xxxxx.apps.googleusercontent.com" />
        </Field>
        <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-white/60">
          <p className="font-semibold text-white/80">Setup guide</p>
          <ol className="mt-1 list-decimal pl-4 space-y-1">
            <li>Google Cloud Console → APIs &amp; Services → Credentials → Create OAuth client ID (Web).</li>
            <li>
              Authorized JavaScript origin: <code>{window.location.origin}</code>
            </li>
            <li>Paste the client ID above and save. The client secret stays in Google Cloud — ID tokens are verified server-side.</li>
            <li>OAuth customer accounts are created as CUSTOMER only — admin roles can never be granted through Google sign-in.</li>
          </ol>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={save} disabled={saveConfig.isPending}>
            Save Settings
          </button>
          <button type="button" className={btnGhost} onClick={() => test.mutate()} disabled={test.isPending}>
            {test.isPending ? 'Testing…' : 'Test connection'}
          </button>
          <LastTest view={view} />
        </div>
        {saved && <p className="text-sm text-emerald-300">Saved.</p>}
        <TestResult result={test.data ?? null} />
      </div>
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────

export function AdminIntegrationsPage() {
  usePageMeta('Integrations', undefined, true);
  const { provider } = useParams<{ provider?: string }>();
  const navigate = useNavigate();
  const { data: integrations, isLoading } = useIntegrations();
  const active: ProviderKey = (TABS.some((t) => t.key === provider) ? provider : 'supabase') as ProviderKey;

  if (isLoading || !integrations) return <Empty text="Loading integrations…" />;

  const byProvider = Object.fromEntries(integrations.map((i) => [i.provider, i]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold">Integrations</h1>
        <Link to="/admin/settings" className={btnGhost}>
          ← Store settings
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => navigate(`/admin/integrations/${t.key}`)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              active === t.key ? 'bg-brand-gradient text-white' : 'border border-white/15 text-white/70 hover:bg-white/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {active === 'supabase' && <SupabaseSection view={byProvider.supabase!} />}
      {active === 'resend' && <ResendSection view={byProvider.resend!} />}
      {active === 'bachs' && <BachsSection view={byProvider.bachs!} />}
      {active === 'google' && <GoogleSection view={byProvider.google!} />}
    </div>
  );
}
