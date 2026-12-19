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

| Variable                        | Required | Default                        | Description                                                   |
| ------------------------------- | -------- | ------------------------------ | ------------------------------------------------------------- |
| `NODE_ENV`                      | no       | `development`                  | `development` / `test` / `production`                         |
| `PORT`                          | no       | `4000`                         | HTTP port                                                     |
| `LOG_LEVEL`                     | no       | `info`                         | Pino level                                                    |
| `CORS_ORIGINS`                  | no       | `http://localhost:5173`        | Comma-separated allowed origins (CSRF origin check + CORS)    |
| `DATABASE_URL`                  | **yes**  | —                              | PostgreSQL connection string                                  |
| `SESSION_TTL_DAYS`              | no       | `30`                           | Login session lifetime                                        |
| `GUEST_CART_TTL_DAYS`           | no       | `30`                           | Guest cart expiry                                             |
| `AUTH_RATE_LIMIT`               | no       | `20`                           | Requests / 15 min / IP on credential endpoints                |
| `UPLOAD_DIR`                    | no       | `uploads`                      | Product-image storage directory (local provider)              |
| `UPLOAD_PUBLIC_URL`             | no       | `/uploads`                     | Public URL prefix for stored images                           |
| `EXPOSE_DEV_TOKENS`             | no       | `false`                        | Return verify/reset tokens in responses — **dev only**        |
| `PAYMENT_PROVIDER`              | no       | `mock`                         | `mock` (dev) or `bachs`. Mock refuses to start in production. |
| `BACHS_API_BASE_URL`            | bachs    | `https://sandbox-api.bachs.io` | Bachs API base                                                |
| `BACHS_SECRET_KEY`              | bachs    | —                              | `sk_sandbox_…` / `sk_live_…`                                  |
| `BACHS_WEBHOOK_SECRET`          | bachs    | —                              | `whsec_…` for `X-Bachs-Signature-V2` verification             |
| `WEB_BASE_URL`                  | yes      | `http://localhost:5173`        | Public web origin (Bachs success/cancel redirects)            |
| `CHECKOUT_SESSION_TTL_MINUTES`  | no       | `60`                           | Checkout session + inventory reservation lifetime             |
| `RESERVATION_SWEEP_INTERVAL_MS` | no       | `60000`                        | In-process sweep for expired reservations; `0` disables       |
| `GUEST_ORDER_TOKEN_DAYS`        | no       | `30`                           | Guest order access-token lifetime                             |
| `SECRETS_ENCRYPTION_KEY`        | prod     | dev placeholder                | Master key for encrypted integration secrets — **set a random 32-byte value in production** (`openssl rand -base64 32`) |
| `API_PUBLIC_URL`                | prod     | `http://localhost:4000`        | Public API origin — used for the Bachs webhook URL and Google OAuth notes shown in admin |
| `GOOGLE_CLIENT_ID`              | no       | —                              | Env fallback Google OAuth client ID; the admin UI (Integrations → Google) is the primary source |

### Integration credentials (admin → Integrations)

Supabase, Resend, Bachs and Google credentials are primarily managed at
**Settings → Integrations** (ADMIN only) and stored AES-256-GCM-encrypted in
`integration_secrets`. Environment variables act as fallbacks only.

| Provider  | Real URLs (generated from `API_PUBLIC_URL` / `WEB_BASE_URL`)                                |
| --------- | ------------------------------------------------------------------------------------------- |
| Bachs     | Webhook: `<API_PUBLIC_URL>/api/v1/webhooks/bachs` — register this exact URL in the Bachs dashboard, with the env-matching `webhookSecret` |
| Google    | Authorized JavaScript origin: `<WEB_BASE_URL>` — configured in Google Cloud → Credentials. ID tokens are verified server-side; no client secret is needed |
| Resend    | API key + verified sender domain at resend.com; sender email must belong to a verified domain |
| Supabase  | `projectUrl` + `anonKey`/`serviceRoleKey` — used for health checks and future Supabase features |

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
