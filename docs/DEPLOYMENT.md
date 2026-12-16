# Deployment

## Environments

| Environment | Purpose                  | Bachs                                          |
| ----------- | ------------------------ | ---------------------------------------------- |
| local       | Development              | none (Iteration 1) / sandbox later             |
| staging     | Pre-release verification | `https://sandbox-api.bachs.io`, `sk_sandbox_…` |
| production  | Live store               | `https://api.bachs.io`, `sk_live_…`            |

## Local development

Prerequisites: Node ≥ 22.9 (`.nvmrc` → 22), pnpm 9 (`corepack enable` or `npm i -g pnpm@9`),
PostgreSQL 14+.

```bash
pnpm install
docker compose up -d            # or use any local PostgreSQL
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env   # optional
pnpm db:deploy                  # apply migrations
pnpm dev                        # API on :4000, web on :5173 (proxies /api)
```

## Environment variables

### API (`apps/api/.env`)

| Variable       | Required | Default                 | Description                           |
| -------------- | -------- | ----------------------- | ------------------------------------- |
| `NODE_ENV`     | no       | `development`           | `development` / `test` / `production` |
| `PORT`         | no       | `4000`                  | HTTP port                             |
| `LOG_LEVEL`    | no       | `info`                  | Pino level                            |
| `CORS_ORIGINS` | no       | `http://localhost:5173` | Comma-separated allowed origins       |
| `DATABASE_URL` | **yes**  | —                       | PostgreSQL connection string          |

Bachs variables (`BACHS_API_BASE_URL`, `BACHS_SECRET_KEY`, `BACHS_WEBHOOK_SECRET`) are documented
in `.env.example` but unused until the payments iteration.

### Web (`apps/web/.env`, build-time)

| Variable                | Default                 | Description                                   |
| ----------------------- | ----------------------- | --------------------------------------------- |
| `VITE_API_BASE_URL`     | empty                   | API origin in production; empty = same origin |
| `VITE_API_PROXY_TARGET` | `http://localhost:4000` | Dev-server proxy target                       |

## Production topology (recommended)

- **Web:** `pnpm --filter @bubblerush/web build` → static `apps/web/dist` on a CDN/static host
  (e.g. Cloudflare Pages, Netlify, Vercel, S3 + CloudFront) with SPA fallback to `index.html`.
- **API:** Node 22 container (or PaaS such as Render, Railway, Fly.io, AWS ECS):
  `pnpm --filter @bubblerush/shared build && pnpm --filter @bubblerush/api build`, then
  `node apps/api/dist/server.js`. Run behind TLS; `trust proxy` is enabled for correct client IPs.
- **Database:** managed PostgreSQL 16 with automated backups and point-in-time recovery.
- **Same-site cookies:** serve web and API under one registrable domain (e.g. `bubblerush.ng`
  and `api.bubblerush.ng`) or route `/api` to the API from the web host.
- **Health checks:** liveness `GET /api/v1/health`; readiness `GET /api/v1/health/ready`
  (returns `503` when the database is unreachable).

## Release process

1. CI (`.github/workflows/ci.yml`) runs on every PR: install → Prisma validate/generate →
   migrate deploy (ephemeral Postgres) → lint → format check → typecheck → test → build.
2. Merge to `main`.
3. Release step: `pnpm db:deploy` (`prisma migrate deploy`) against the target database.
4. Deploy the API, wait for readiness, then publish the web build.
5. Migrations must be backward compatible with the previous API version (expand → migrate →
   contract).

## Bachs go-live checklist (payments iteration)

- Register the production webhook endpoint (HTTPS, public) and store its signing secret.
- `success_url` / `cancel_url` must be public `http(s)` URLs — Bachs refuses `localhost` and private
  addresses, including in sandbox.
- Swap `sk_sandbox_…` for `sk_live_…` and the base URL; complete Bachs account verification.
