import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().url(),
  /** Session lifetime in days. */
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /** Guest cart lifetime in days. */
  GUEST_CART_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /** Requests per 15-minute window allowed on credential endpoints (per IP). */
  AUTH_RATE_LIMIT: z.coerce.number().int().min(5).default(20),
  /** Directory the local storage provider writes product images to. */
  UPLOAD_DIR: z.string().default('uploads'),
  /** Public path prefix the local storage provider returns for stored objects. */
  UPLOAD_PUBLIC_URL: z.string().default('/uploads'),
  /**
   * Object storage for product images. 'local' writes to UPLOAD_DIR (dev and
   * persistent-disk hosts). 'supabase' writes to a public Supabase Storage
   * bucket — required on ephemeral filesystems such as Vercel functions.
   */
  STORAGE_PROVIDER: z.enum(['local', 'supabase']).default('local'),
  /** Supabase project URL — used by the supabase storage provider. */
  SUPABASE_URL: z.string().url().optional(),
  /**
   * Supabase secret/service key — backend-only. Required by the supabase
   * storage provider; never sent to the browser.
   */
  SUPABASE_SECRET_KEY: z.string().optional(),
  /** Public Supabase Storage bucket holding product images. */
  SUPABASE_STORAGE_BUCKET: z.string().default('product-images'),
  /**
   * SameSite attribute for session/guest cookies. 'lax' is correct when the web
   * app and API share a registrable domain (app.bubblerush.ng + api.bubblerush.ng).
   * Use 'none' only for cross-site deployments (e.g. *.vercel.app + *.onrender.com)
   * — browsers then require Secure, which is automatic in production.
   */
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  /** Set to return verification/reset tokens in API responses (dev only; never in production). */
  EXPOSE_DEV_TOKENS: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),

  // ── Payments ──────────────────────────────────────────────────
  /** Active payment provider: 'mock' for development without credentials. */
  PAYMENT_PROVIDER: z.enum(['bachs', 'mock']).default('mock'),
  BACHS_API_BASE_URL: z.string().url().default('https://sandbox-api.bachs.io'),
  BACHS_SECRET_KEY: z.string().default(''),
  BACHS_WEBHOOK_SECRET: z.string().default(''),
  /** Public web origin used to build Bachs success/cancel redirect URLs. */
  WEB_BASE_URL: z.string().url().default('http://localhost:5173'),
  /** How long checkout sessions / inventory reservations stay valid, in minutes. */
  CHECKOUT_SESSION_TTL_MINUTES: z.coerce.number().int().min(15).max(1440).default(60),
  /**
   * Interval (ms) for the in-process sweep that expires stale payments and
   * releases their inventory reservations. Set 0 to disable (e.g. when a
   * dedicated scheduler calls an equivalent job). Runs on every API replica.
   */
  RESERVATION_SWEEP_INTERVAL_MS: z.coerce.number().int().min(0).max(3_600_000).default(60_000),
  /** Guest order access-token lifetime in days. */
  GUEST_ORDER_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /**
   * Bearer token protecting GET/POST /api/v1/internal/sweep, invoked by the
   * hosting platform's scheduler (e.g. Vercel Cron sends it automatically).
   * When unset the endpoint is disabled — set a random value in production.
   */
  CRON_SECRET: z.string().default(''),

  // ── Integrations & secrets (Iteration 6) ─────────────────────
  /**
   * Master key for AES-256-GCM encryption of integration secrets at rest.
   * Any high-entropy string; derived to 32 bytes via SHA-256. Required in
   * production — a development fallback exists so local setup stays easy.
   */
  SECRETS_ENCRYPTION_KEY: z.string().default('dev-insecure-secrets-key-change-me'),
  /** Public API origin used to generate webhook/callback URLs shown in admin. */
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
  /**
   * Google OAuth 2.0 Web Client ID. When set, "Continue with Google" verifies
   * ID tokens issued for this client. Secret stays in the Google console —
   * ID-token verification needs only the client ID.
   */
  GOOGLE_CLIENT_ID: z.string().default(''),
  /** Supabase project URL/anon key are stored as integration config, not env. */
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production') {
    if (env.SECRETS_ENCRYPTION_KEY === 'dev-insecure-secrets-key-change-me') {
      ctx.addIssue({
        code: 'custom',
        path: ['SECRETS_ENCRYPTION_KEY'],
        message: 'SECRETS_ENCRYPTION_KEY must be set to a random value in production',
      });
    }
    if (env.EXPOSE_DEV_TOKENS) {
      ctx.addIssue({
        code: 'custom',
        path: ['EXPOSE_DEV_TOKENS'],
        message: 'EXPOSE_DEV_TOKENS must be false in production',
      });
    }
    for (const [key, value] of [
      ['CORS_ORIGINS', env.CORS_ORIGINS.join(',')],
      ['WEB_BASE_URL', env.WEB_BASE_URL],
      ['API_PUBLIC_URL', env.API_PUBLIC_URL],
    ] as const) {
      if (/localhost|127\.0\.0\.1/.test(value)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} must not contain localhost origins in production`,
        });
      }
    }
  }
  if (env.STORAGE_PROVIDER === 'supabase' && (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)) {
    ctx.addIssue({
      code: 'custom',
      path: ['SUPABASE_URL', 'SUPABASE_SECRET_KEY'],
      message: 'STORAGE_PROVIDER=supabase requires SUPABASE_URL and SUPABASE_SECRET_KEY',
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
