# Deployment

## Environments

| Environment | Purpose                  | Bachs                                          |
| ----------- | ------------------------ | ---------------------------------------------- |
| local       | Development              | `mock` provider (no credentials needed)        |
| staging     | Pre-release verification | `https://sandbox-api.bachs.io`, `sk_sandbox_…` |
| production  | Live store               | `https://api.bachs.io`, `sk_live_…`            |

## Local development

Prerequisites: Node ≥ 22.9 (`.nvmrc`), pnpm 9 (`corepack enable`), PostgreSQL 14+.

```bash
pnpm install
docker compose up -d            # or any local PostgreSQL
cp apps/api/.env.example apps/api/.env
pnpm db:deploy                  # apply migrations
pnpm dev                        # API on :4000, web on :5173 (Vite proxies /api)
```

## API environment variables (`apps/api/.env`)

| Variable                        | Required | Default                        | Description                                                                                                                                              |
| ------------------------------- | -------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                      | no       | `development`                  | `development` / `test` / `production`                                                                                                                    |
| `PORT`                          | no       | `4000`                         | HTTP port                                                                                                                                                |
| `LOG_LEVEL`                     | no       | `info`                         | Pino level                                                                                                                                               |
| `CORS_ORIGINS`                  | no       | `http://localhost:5173`        | Comma-separated allowed origins (CSRF origin check + CORS)                                                                                               |
| `DATABASE_URL`                  | **yes**  | —                              | PostgreSQL connection string — in prod use the Supabase **transaction pooler** (`:6543`, `pgbouncer=true`)                                               |
| `DIRECT_URL`                    | **yes**  | —                              | Direct/session-mode connection used by `prisma migrate` — Supabase **session pooler** (`:5432`). Set even in dev (same string as `DATABASE_URL` locally) |
| `SUPABASE_URL`                  | no       | —                              | `https://gxdtsiiuznwmksldptgy.supabase.co` — informational; app Supabase config lives in admin → Integrations                                            |
| `SUPABASE_PUBLISHABLE_KEY`      | no       | —                              | `sb_publishable_…` — public by design, safe to set                                                                                                       |
| `SUPABASE_SECRET_KEY`           | no       | —                              | `sb_secret_…` — **backend-only**, set from the rotated key                                                                                               |
| `SUPABASE_JWKS_URL`             | no       | —                              | `…/auth/v1/.well-known/jwks.json`                                                                                                                        |
| `SESSION_TTL_DAYS`              | no       | `30`                           | Login session lifetime                                                                                                                                   |
| `GUEST_CART_TTL_DAYS`           | no       | `30`                           | Guest cart expiry                                                                                                                                        |
| `AUTH_RATE_LIMIT`               | no       | `20`                           | Requests / 15 min / IP on credential endpoints                                                                                                           |
| `UPLOAD_DIR`                    | no       | `uploads`                      | Product-image storage directory (local provider only)                                                                                                    |
| `UPLOAD_PUBLIC_URL`             | no       | `/uploads`                     | Public URL prefix for stored images (local provider only)                                                                                                |
| `STORAGE_PROVIDER`              | no       | `local`                        | `local` (dev/persistent disk) or `supabase` — **required on Vercel** (ephemeral FS)                                                                         |
| `SUPABASE_URL`                  | supabase | —                              | `https://gxdtsiiuznwmksldptgy.supabase.co` — used by the supabase storage provider                                                                          |
| `SUPABASE_SECRET_KEY`           | supabase | —                              | `sb_secret_…` — backend-only; required for Supabase Storage uploads                                                                                        |
| `SUPABASE_STORAGE_BUCKET`       | no       | `product-images`               | Public Supabase Storage bucket for product images                                                                                                        |
| `CRON_SECRET`                   | prod     | —                              | Bearer secret for `/api/v1/internal/sweep` — random value; Vercel Cron sends it automatically                                                              |
| `EXPOSE_DEV_TOKENS`             | no       | `false`                        | Return verify/reset tokens in responses — **dev only**                                                                                                   |
| `PAYMENT_PROVIDER`              | no       | `mock`                         | `mock` (dev) or `bachs`. Mock refuses to start in production.                                                                                            |
| `BACHS_API_BASE_URL`            | bachs    | `https://sandbox-api.bachs.io` | Bachs API base                                                                                                                                           |
| `BACHS_SECRET_KEY`              | bachs    | —                              | `sk_sandbox_…` / `sk_live_…`                                                                                                                             |
| `BACHS_WEBHOOK_SECRET`          | bachs    | —                              | `whsec_…` for `X-Bachs-Signature-V2` verification                                                                                                        |
| `WEB_BASE_URL`                  | yes      | `http://localhost:5173`        | Public web origin (Bachs success/cancel redirects)                                                                                                       |
| `CHECKOUT_SESSION_TTL_MINUTES`  | no       | `60`                           | Checkout session + inventory reservation lifetime                                                                                                        |
| `RESERVATION_SWEEP_INTERVAL_MS` | no       | `60000`                        | In-process sweep for expired reservations; `0` disables                                                                                                  |
| `GUEST_ORDER_TOKEN_DAYS`        | no       | `30`                           | Guest order access-token lifetime                                                                                                                        |
| `COOKIE_SAME_SITE`              | no       | `lax`                          | `lax` for same-site deploys; `none` only for cross-site hosts (requires HTTPS)                                                                           |

**Production env validation (fail-fast):** when `NODE_ENV=production`, boot refuses
`SECRETS_ENCRYPTION_KEY=dev-insecure-secrets-key-change-me`, `EXPOSE_DEV_TOKENS=true`,
and any `localhost`/`127.0.0.1` value in `CORS_ORIGINS`, `WEB_BASE_URL` or `API_PUBLIC_URL`.
| `SECRETS_ENCRYPTION_KEY` | prod | dev placeholder | Master key for encrypted integration secrets — **set a random 32-byte value in production** (`openssl rand -base64 32`) |
| `API_PUBLIC_URL` | prod | `http://localhost:4000` | Public API origin — used for the Bachs webhook URL and Google OAuth notes shown in admin |
| `GOOGLE_CLIENT_ID` | no | — | Env fallback Google OAuth client ID; the admin UI (Integrations → Google) is the primary source |

### Integration credentials (admin → Integrations)

Supabase, Resend, Bachs and Google credentials are primarily managed at
**Settings → Integrations** (ADMIN only) and stored AES-256-GCM-encrypted in
`integration_secrets`. Environment variables act as fallbacks only.

| Provider | Real URLs (generated from `API_PUBLIC_URL` / `WEB_BASE_URL`)                                                                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bachs    | Webhook: `<API_PUBLIC_URL>/api/v1/webhooks/bachs` — register this exact URL in the Bachs dashboard, with the env-matching `webhookSecret`                 |
| Google   | Authorized JavaScript origin: `<WEB_BASE_URL>` — configured in Google Cloud → Credentials. ID tokens are verified server-side; no client secret is needed |
| Resend   | API key + verified sender domain at resend.com; sender email must belong to a verified domain                                                             |
| Supabase | `projectUrl` + `anonKey`/`serviceRoleKey` — used for health checks and future Supabase features                                                           |

**Never commit a real `.env`.** `EXPOSE_DEV_TOKENS=true` and `PAYMENT_PROVIDER=mock` are both
refused/unsafe in production (`mock` refuses to initialise when `NODE_ENV=production`).

## Production topology (recommended)

```text
                 ┌──────────────┐
   HTTPS ───────▶│  nginx / LB  │
                 └──┬────────┬──┘
            /api/v1 │        │  /  (static SPA + /uploads)
                    ▼        ▼
            ┌──────────┐  ┌──────────┐
            │  API x2  │  │  web     │   apps/web/dist behind nginx/CDN
            │ (systemd)│  │ (static) │
            └────┬─────┘  └──────────┘
                 ▼
          ┌────────────┐    ┌─────────────┐
          │ PostgreSQL │    │ Object store│   (or UPLOAD_DIR on shared volume)
          │  (managed) │    │ + CDN       │
          └────────────┘    └─────────────┘
```

- **Web:** `pnpm --filter @bubblerush/web build` → serve `apps/web/dist/` from nginx or a CDN.
  SPA fallback (`try_files $uri /index.html`) is required for client-side routes.
- **API:** `pnpm --filter @bubblerush/api build` → run `node --env-file=.env dist/server.js`
  under systemd (2+ replicas behind the LB). `trust proxy` is enabled; terminate TLS at nginx.
- **Migrations:** run `pnpm --filter @bubblerush/api db:deploy` as a **release step**, never at
  app start — roll out migration → new code in that order (migrations are additive).
- **nginx:** proxy `/api/` → API, `/uploads/` → storage, everything else → SPA. Terminate TLS
  (Let's Encrypt). Set `WEB_BASE_URL` and `CORS_ORIGINS` to the public origin.
- **Bachs webhook:** `POST {api}/api/v1/webhooks/bachs` must be publicly reachable over HTTPS;
  register it in the Bachs dashboard and put the `whsec_…` in `BACHS_WEBHOOK_SECRET`.

### Vercel hosting (current architecture)

The whole app deploys through **two Vercel projects** — no VPS, no other host.

| Component      | Hosting                                                          | Notes                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web (Vite SPA) | **Vercel project** rooted at `apps/web` (`apps/web/vercel.json`) | `VITE_API_BASE_URL=https://api.<domain>` set at build time; SPA fallback is default                                                                            |
| API (Express)  | **Vercel project** rooted at `apps/api` (`apps/api/vercel.json`) | One serverless function `api/[...path].ts` wraps the unchanged Express app (`src/serverless.ts`); `maxDuration: 60`; hourly Vercel Cron hits `/api/v1/internal/sweep` (reservation expiry — the in-process interval only runs on long-lived hosts) |
| PostgreSQL     | **Supabase** `gxdtsiiuznwmksldptgy` (eu-west-1, PG 17)           | Transaction pooler `:6543` for runtime, session pooler `:5432` as `DIRECT_URL` for `prisma migrate`; see "Supabase database" below                               |
| Product images | **Supabase Storage** public bucket `product-images`              | `STORAGE_PROVIDER=supabase` + `SUPABASE_URL`/`SUPABASE_SECRET_KEY`; objects served from Supabase's CDN                                                          |

**Function model:** `apps/api/api/[...path].ts` re-exports the handler in
`src/serverless.ts`, which calls `createDefaultApp()` once per warm instance and
drains fire-and-forget work (verification/reset emails) before the response
completes — the runtime freezes on handler return, so nothing async may be
detached without `trackTask`. The Prisma client is a module singleton; the
Supabase transaction pooler caps server connections for concurrent functions.

**Same-site requirement:** deploy web and API under the same registrable domain
(`app.<domain>` + `api.<domain>`) so `SameSite=Lax` session cookies are sent on API
calls. Cross-site hosts (e.g. `*.vercel.app` for both) require
`COOKIE_SAME_SITE=none` — prefer the same-domain layout.

### Supabase database

The production database is Supabase project **Bubble-Gun** (`gxdtsiiuznwmksldptgy`,
eu-west-1, Postgres 17). The full Prisma schema — 34 tables, 104 indexes, 45
foreign keys — is applied to its `public` schema and recorded in
`_prisma_migrations`, so `prisma migrate deploy`/`status` reconcile cleanly.

- **Pooler strings** (dashboard → Connect, or `supabase projects api-keys`):
  - Runtime: `DATABASE_URL=postgresql://postgres.gxdtsiiuznwmksldptgy:<DB_PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true`
  - Migrations: `DIRECT_URL=postgresql://postgres.gxdtsiiuznwmksldptgy:<DB_PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`
- **Row Level Security is enabled on every public table with no policies** —
  PostgREST `anon`/`authenticated` roles get no access to business data; the API
  connects as `postgres` (RLS-bypassing owner role), so Prisma is unaffected.
  If direct browser reads are ever added, write explicit policies first.
- The database password is **user-held only** — it is not stored in the repo or
  recoverable via API. If lost, reset it in Dashboard → Settings → Database.

### Health checks & monitoring

- Liveness: `GET /api/v1/health` → `{"status":"ok"}`.
- Readiness: `GET /api/v1/health/ready` (checks the DB).
- Logs: Pino JSON to stdout — ship to journald/Loki. Errors in the reservation sweep log
  `Reservation sweep failed`.

## Database backup & recovery

- **Backups:** managed Postgres automated snapshots (retention ≥ 7 days) **plus** nightly
  `pg_dump -Fc bubblerush > bubblerush-$(date +%F).dump` shipped off-box (S3 with versioning +
  SSE). Encrypt dumps at rest; restrict IAM.
- **Retention:** 7 daily, 4 weekly, 3 monthly.
- **Restore (never against production):**
  ```bash
  createdb bubblerush_restore
  pg_restore -d bubblerush_restore --no-owner bubblerush-YYYY-MM-DD.dump
  # point a staging API at it: DATABASE_URL=...bubblerush_restore pnpm --filter @bubblerush/api dev
  ```
  Verify order counts, one order detail, and the admin dashboard before trusting a restore.
- **Quarterly drill:** restore the latest nightly dump into a scratch DB and run the smoke checks.
- **Rollback:** migrations are additive/forward-only — roll forward a fix rather than restoring;
  a restore loses orders placed after the dump.
- **Disaster recovery:** DNS → standby region; restore latest dump; redeploy same release;
  repoint `DATABASE_URL`; register the new webhook URL with Bachs if the domain changes.

## Going live with Bachs

1. Bachs dashboard → create **live** API key + webhook endpoint.
2. Set `PAYMENT_PROVIDER=bachs`, `BACHS_API_BASE_URL=https://api.bachs.io`,
   `BACHS_SECRET_KEY=sk_live_…`, `BACHS_WEBHOOK_SECRET=whsec_…`.
3. Test one real ₦100+ order end-to-end before announcing.
4. Refunds use `POST /v1/refunds` — only `SUCCEEDED` payments with a `providerChargeId` are
   refundable; offline/COD-balance refunds complete on staff approval.

## CI

`.github/workflows/ci.yml` — Postgres 16 service → install → `db:validate` → `db:generate` →
`db:deploy` (real migration test on PG16) → lint → format → typecheck → tests → build.
Branch protection should require this workflow before merge.

## Deployment sequence (first launch)

1. **Supabase DB is already migrated** (all 5 migrations applied to `public`,
   recorded in `_prisma_migrations`). To re-verify: point `DIRECT_URL` at the
   session pooler and run `pnpm db:deploy` — it should report no pending
   migrations. Future schema changes ship as normal Prisma migrations.
2. **Run migrations** for future releases from CI or a shell:
   `DATABASE_URL=… DIRECT_URL=… pnpm db:deploy` (forward-only, additive;
   never `migrate reset`).
3. **Deploy the API** — Vercel project rooted at `apps/api` (see the Vercel
   section) with the env vars above + `CRON_SECRET`; verify
   `GET /api/v1/health/ready` returns 200.
4. **Deploy the web app** — Vercel project rooted at `apps/web` with
   `VITE_API_BASE_URL` pointing at the API origin.
5. **DNS** once a domain is chosen — `app.<domain>` → web project, `api.<domain>` →
   API project. Assign the domains in each Vercel project's **Domains** tab; Vercel
   shows the exact record it wants (typically):

   | Record | Host | Value                                        |
   | ------ | ---- | -------------------------------------------- |
   | `CNAME` | `app` | `cname.vercel-dns.com`                       |
   | `CNAME` | `api` | `cname.vercel-dns.com`                       |
   | `A`/`ALIAS` | `@` (optional) | apex → web project                |

   Then update `CORS_ORIGINS`, `WEB_BASE_URL`, `API_PUBLIC_URL` to the real domains.

6. **Provision the first admin** (no demo data, no hardcoded credentials):
   `DATABASE_URL=<pooler> ADMIN_EMAIL=admin@<domain> ADMIN_PASSWORD=<strong> \
pnpm --filter @bubblerush/api db:provision-admin` — upserts the admin and
   resets its password hash; rotate the password on first login.
7. **Configure integrations** in admin → Integrations: Resend key + verified sender
   domain; Google client ID + authorized JS origin `https://app.<domain>`; Bachs
   sandbox keys — register `https://api.<domain>/api/v1/webhooks/bachs` in the Bachs
   dashboard with the sandbox webhook secret.
8. **Run the smoke-test checklist below**, then switch Bachs to live keys only
   after a verified sandbox order.

## Production smoke-test checklist

- [ ] Register a customer → verification email arrives via Resend → link verifies.
- [ ] Log in / log out; session cookie `HttpOnly; Secure; SameSite=Lax`.
- [ ] Forgot password → reset email → new password works; old sessions revoked.
- [ ] Google sign-in creates a `CUSTOMER` (check DB `role`/`google_id`).
- [ ] Admin login → dashboard loads with real stats; customer session gets 403 on `/admin/*`.
- [ ] Browse products incl. images (persistent disk/object storage).
- [ ] Cart → checkout → Bachs **sandbox** checkout completes; order becomes CONFIRMED
      only after the webhook (check `lastWebhookAt` on the Bachs integration view).
- [ ] Replay/duplicate webhook does not double-confirm (idempotency).
- [ ] Pay-on-delivery order: commitment fee paid online ≠ fully paid; COD balance outstanding.
- [ ] Order confirmation + status emails arrive and render correctly.
- [ ] Admin: order status update, internal note, COD balance collection.
- [ ] Store settings: change a social URL → storefront footer updates; clear it → disappears.
- [ ] Mobile viewport check on home, product, cart, checkout, admin.
- [ ] Restart API → data persists (orders, settings, users intact).

## Known production blockers

- **Cron plan limit:** Vercel Hobby runs crons at most once per day; the sweep
  schedule is hourly — stale reservations linger longer on Hobby until the plan
  allows a tighter schedule (Pro) or an external scheduler pings the endpoint.
- **Postgres backups:** Supabase daily backups + periodic `pg_dump` per the backup
  section — verify a restore before launch.
- **Integration credentials:** Resend key/domain, Google client ID, Bachs sandbox→live
  keys, and the Supabase `sb_secret` key all still required (see section above and
  `ITERATION_PROGRESS.md`).
