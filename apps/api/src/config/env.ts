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
