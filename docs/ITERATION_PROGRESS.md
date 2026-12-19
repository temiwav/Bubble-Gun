# Iteration Progress

## Iteration 1 — Foundation, Repository Inspection & System Architecture

**Status:** Complete. Branch `devin/1797378955-iteration-1-foundation`.

### Repository inspection

The repository `temiwav/Bubble-Gun` was empty: no commits, no tracked files, no dependencies or
configuration. Nothing needed preserving. A baseline commit (`chore: initialize repository`:
`.gitignore`, `.editorconfig`, `.gitattributes`) was created on `main` before the foundation work.

### Delivered

- pnpm workspace monorepo: `apps/web`, `apps/api`, `packages/shared`, `docs`.
- Shared package: brand/currency constants, `API_PREFIX`, enum mirrors, Zod schemas (money,
  pagination, minimum order quantity, API envelopes, health), `formatNaira`.
- API: validated env config, Pino logging with request IDs and redaction, Helmet, CORS allow-list,
  JSON body limit, `HttpError` + error envelope, Zod validation middleware, 404 handler, graceful
  shutdown, `GET /api/v1/health` and `GET /api/v1/health/ready`.
- Prisma schema (25 models, 15 enums) and initial migration with 26 SQL CHECK constraints.
- Web: React + Vite + Tailwind + React Router + TanStack Query, BubbleRush design tokens, branded
  foundation page with live API status badge (not the storefront).
- Tooling: strict TypeScript, ESLint 9 flat config, Prettier (+ Tailwind plugin), Vitest,
  GitHub Actions CI with PostgreSQL service, docker-compose PostgreSQL.
- Documentation: README and the nine documents in `docs/`.
- Bachs research documented without implementing payments.

### Verification (run locally on Node 22.24.0, pnpm 9.15.9, PostgreSQL 14.25)

| Check                                             | Result                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| `pnpm db:validate`                                | Schema valid                                                           |
| `prisma migrate deploy`                           | `init` applied; 25 tables + 26 CHECK constraints present               |
| CHECK constraints enforced                        | Inserting `store_settings.id = 2` and an owner-less cart both rejected |
| `pnpm lint`                                       | Pass                                                                   |
| `pnpm format:check`                               | Pass                                                                   |
| `pnpm typecheck`                                  | Pass (shared, api, web)                                                |
| `pnpm test`                                       | 21 tests pass (shared 5, api 13, web 3)                                |
| `pnpm build`                                      | Pass (shared + api `tsc`, web `vite build`)                            |
| API start (`node dist/server.js`, `pnpm dev:api`) | Listening on :4000                                                     |
| `GET /api/v1/health`                              | `200 {"data":{"status":"ok",…}}`                                       |
| `GET /api/v1/health/ready`                        | `200`, `checks.database = "ok"`                                        |
| Unknown route                                     | `404 NOT_FOUND` envelope with `requestId`                              |
| Web dev server (`vite`)                           | Ready on :5173; page renders; `/api` proxy returns API health          |

Docker Hub rate-limited the `postgres:16-alpine` pull in the build VM, so verification used a local
PostgreSQL 14 install; `docker-compose.yml` and CI use PostgreSQL 16.

### Outstanding configuration

- Bachs sandbox secret key, webhook signing secret, and a public HTTPS URL for redirects/webhooks.
- Production PostgreSQL instance and `DATABASE_URL`.
- Object-storage provider and credentials for product images.
- Email/SMS providers for notifications.
- Hosting targets for web and API; production domain.

### Outstanding architectural / business decisions

1. Wholesale tiers: available to all customers by quantity, or only to approved `WHOLESALE`
   accounts? (Schema supports both; default design is quantity-based for everyone.)
2. Wholesale account approval workflow (needed only if tiers become account-restricted).
3. Commitment-fee rounding, minimum (Bachs NGN 100 card/transfer minimum), and refundability on
   failed delivery.
4. Collection method for the delivery balance (cash/transfer recorded offline vs Bachs payment link).
5. Whether to exclude non-refundable `NGN_OPAY` from checkouts.
6. Delivery-fee model (flat, by state/LGA, by weight) and shipping zones.
7. Image storage provider (S3, R2, Spaces) and CDN.
8. Hosting provider(s).
9. Guest checkout allowed or account required.

### Next iteration (proposed, not started)

Authentication and authorization (registration, login, sessions, roles) and the admin catalogue
foundation (categories, products, variants, inventory, price tiers, minimum quantities).

---

## Iteration 2 — Customer Storefront, Authentication & Shopping Experience

**Status:** Complete. Branch `iteration-2`.

### Delivered

**Authentication & customers**

- Registration, login, logout; Argon2id password hashing; server-side sessions with an opaque
  token in an `httpOnly` `br_session` cookie (SHA-256 hash stored, `SESSION_TTL_DAYS` TTL).
- Password reset and email verification foundations via single-use hashed `VerificationToken`
  records (new model + migration `20261216130000_verification_tokens`). Tokens are logged until
  an email provider is configured; `EXPOSE_DEV_TOKENS=true` (dev only) returns them in responses.
- Profile read/update, saved addresses CRUD with default handling, change-password with full
  session revocation.
- Role-based authorization: `requireAuth`/`requireRole` middleware with CUSTOMER < STAFF < ADMIN
  ranking, enforced on the backend (admin routes return 401/403).
- Rate limiting: global API limiter + stricter 20 req/15 min limiter on credential endpoints.

**Catalogue & pricing**

- Public catalogue: list with search (name/description/SKU), category filter, price range,
  five sort orders, pagination, featured flag; product detail with variants, galleries, stock.
- Wholesale pricing engine (`modules/pricing`): per-product tiers, highest qualifying tier wins,
  quantity aggregated across variants, minimum order quantity evaluated on the combined product
  quantity, "next tier" unlock information — all computed server-side.
- Badges (FEATURED/NEW/SALE/OUT_OF_STOCK), compare-at prices, lowest-tier display price.

**Shopping**

- Server carts for users and guests (`br_guest` cookie); add/update/remove items; cart view with
  tier-resolved unit prices, next-tier hints, min-quantity and stock validation; guest cart merges
  into the account cart on sign-in.
- Wishlist: persisted per user; guest wishlist in `localStorage` merged via
  `POST /auth/wishlist/merge`.

**Admin catalogue foundation (STAFF/ADMIN)**

- Products create/edit/archive (+activate), categories create/edit/toggle, variants create/edit
  (SKU uniqueness, default handling), inventory levels, wholesale price tiers upsert/delete,
  featured flag, status management.
- Product images: multipart upload (JPEG/PNG/WebP ≤ 5 MB), ordering, alt text, variant linking,
  deletion — through a `StorageProvider` abstraction with a local dev provider serving `/uploads`.
- All mutations written to `admin_activity_logs`.

**Frontend**

- Full storefront: hero + featured strip + searchable/filterable/sortable/paginated catalogue on
  the homepage; product detail with gallery, variant picker, tier table and unlock hints; cart;
  wishlist; register/login; account (profile + addresses); `/orders` foundation route.
- Admin UI: product list (search/status tabs/pagination/featured star/archive), product editor
  (details, tiers, variants & stock, image upload), category manager.
- Navigation: Home, All products, Wishlist, Cart, Account (+ Admin for staff); responsive layout.

**Seed data**

- `pnpm --filter @bubblerush/api db:seed` creates an admin user (`admin@bubblerush.test` /
  `Admin123!`), four categories and ten products with tiers, inventory and clearly-labelled SVG
  placeholder images generated into `UPLOAD_DIR`. Replace with authentic product photography via
  the admin image upload.

### Verification (run locally)

| Check                       | Result                                                        |
| --------------------------- | ------------------------------------------------------------- |
| `pnpm lint`                 | Pass (2 react-refresh warnings in router.tsx)                 |
| `pnpm format:check`         | Pass                                                          |
| `pnpm typecheck`            | Pass (shared, api, web)                                       |
| `pnpm test`                 | 44 tests pass (shared 5, api 36, web 3)                       |
| `pnpm build`                | Pass                                                          |
| `pnpm db:validate`          | Schema valid                                                  |
| `prisma migrate deploy`     | Not run — no PostgreSQL available on this machine; CI applies |
| Playwright e2e (`test:e2e`) | Specs added; not executed — no DB/browser available locally   |

This machine had no Docker/PostgreSQL and a nearly-full disk, so database-backed behaviour is
verified through unit tests with in-memory Prisma stand-ins (`auth.service.test.ts`,
`cart.service.test.ts`, `middleware/auth.test.ts`, `pricing.service.test.ts`) rather than live
integration tests. Run `pnpm db:deploy && pnpm --filter @bubblerush/api db:seed && pnpm test:e2e`
on a machine with Docker for the end-to-end pass.

### Test coverage map

- Registration/login/argon2id hashing, sessions (hash-only storage, revocation), password reset
  single-use tokens + session revocation, email verification — `auth.service.test.ts`.
- RBAC ranking (CUSTOMER/STAFF/ADMIN) — `middleware/auth.test.ts`.
- Tier resolution, highest-qualifying tier, variant priceOverride, next-tier reporting, unsorted
  input — `pricing.service.test.ts`.
- Cross-variant quantity aggregation, combined minimum-quantity validation, stock flags, guest
  cart merge (sum per variant, guest cart deleted) — `cart.service.test.ts`.
- Storefront rendering, catalogue fetch, search/sort controls — `HomePage.test.tsx`.
- Full shopping journey browser specs — `apps/web/e2e/shopping.spec.ts` (Playwright).

### Outstanding issues / decisions

- Email provider needed for verification/reset delivery (tokens currently logged; `EXPOSE_DEV_TOKENS`
  for dev).
- Seed uses generated SVG placeholder images (clearly labelled) until authentic product photos exist.
- Production object-storage provider (S3/R2) to replace the local `/uploads` provider.
- Checkout, payments, orders and the admin transaction dashboard intentionally not started
  (Iterations 3–4).
- `productId`-style param validation is implicit (404 on missing rows), not a UUID check.

## Iteration 3 — Checkout, Orders & Bachs Payment Integration

### Delivered

- Checkout: guest + authenticated, contact + delivery address (36 states + FCT),
  saved-address selection, `STANDARD`/`EXPRESS`/`STORE_PICKUP` delivery with
  backend-computed fees (express = 2× standard) and configurable estimates.
- Server-side pricing: wholesale tiers re-resolved per order line; totals,
  delivery fee and COD split use `Decimal` — the API accepts no client prices.
- Orders: `BR-YYYY-#######` numbers, immutable item + address snapshots, status
  history with actor, internal notes, guest access tokens (SHA-256 hash, expiring),
  customer-scoped reads only.
- Payments: `PaymentProvider` interface; Bachs provider (docs.bachs.io mapping)
  - dev mock; hosted-checkout redirect; `payments` rows with unique references.
- COD: admin-configured commitment percentage, commitment Bachs payment,
  `COMMITMENT_PAID` → staff records `DELIVERY_BALANCE` OFFLINE payments with
  over-collection rejection; order only `PAID` when fully collected.
- Webhooks: raw-body `X-Bachs-Signature-V2` verification, provider-event
  deduplication, amount/currency verification, transactional confirm/fail with
  inventory commit/release; notifications emitted post-commit.
- Inventory: `inventory_reservations` with atomic `quantity_on_hand −
quantity_reserved` checks inside the order transaction, `CHECKOUT_SESSION_TTL_MINUTES`
  expiry, commit-on-verify, release-on-failure/expiry/cancel.
- Admin: order list/filters, detail with timeline + notes, fulfilment transitions
  (PENDING_PAYMENT orders cannot be advanced manually), COD balance collection,
  delivery-settings editor; all mutations audited.
- Web: checkout page, payment simulator/result pages (polls verified status —
  a redirect alone never shows success), order history/detail/tracking, guest
  tracking page, admin order screens; mobile/tablet/desktop layouts.

### Verification

| Check                                | Result                                                                                                                                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                          | Pass (2 pre-existing react-refresh warnings)                                                                                                                                                                |
| `pnpm format:check`                  | Pass                                                                                                                                                                                                        |
| `pnpm typecheck`                     | Pass (shared, api, web)                                                                                                                                                                                     |
| `pnpm test`                          | 95 tests pass (shared 5, api 87, web 3)                                                                                                                                                                     |
| `pnpm build`                         | Pass                                                                                                                                                                                                        |
| `prisma validate` / `migrate deploy` | Pass — 3 migrations applied (PostgreSQL 19 embedded; PG16 pending CI)                                                                                                                                       |
| Playwright `checkout.spec.ts`        | 3 specs pass (full online, COD + admin collection, mobile)                                                                                                                                                  |
| Live API verification                | Quotes, guest checkout, guest tracking, webhook success/failure/duplicate/wrong-amount/wrong-currency/unknown-ref, COD lifecycle, admin transitions, RBAC, audit log — all verified against real PostgreSQL |
| Bachs sandbox                        | Not executed — no credentials provided                                                                                                                                                                      |

### Outstanding

- Real Bachs sandbox credentials + public HTTPS webhook URL still required.
- Reservation expiry sweep (`releaseExpiredReservations`) exists but has no
  scheduled runner yet — call it from a cron/queue in Iteration 4.
- Refund endpoints (`/admin/refunds`) deferred to Iteration 4.

## Iteration 4 — Admin Dashboard & Business Management

**Status:** Complete. Branch `iteration-4`, commit `9b15d96`.

### Delivered

- Schema: `MANAGER` role, `InventoryMovement`, `DeliveryZone`, refund review fields
  (`reviewNote`, `reviewedAt`, `reviewedById`), StoreSettings additions (method toggles,
  pickup info, notification prefs, order prefix, business address, logo URL).
- `requirePerm()` feature-level permissions layered on the role hierarchy;
  last-admin protection, self-edit protection, session revocation on demotion.
- Admin services + routes under `/api/v1/admin`: dashboard (gross sales, collected,
  COD outstanding, refunds, order status counts, trends, best sellers — all real
  aggregates), inventory + immutable movement history, customers (never exposes
  password hashes/tokens), staff (create/role/deactivate), promotions (discounts +
  coupons), finance/payments detail, refund request/review workflow (provider
  refunds via Bachs `POST /v1/refunds`; never auto-success), audit log reader
  (MANAGER+), business settings (ADMIN), delivery zones (MANAGER+).
- Checkout: delivery-zone fee resolution, method toggles, configurable order
  prefix, coupon validation + redemption inside the order transaction — the
  discount is always computed server-side.
- Web: `AdminLayout` sidebar + dashboard, inventory, customers, promotions,
  finance, refunds, reports (CSV links), staff, audit logs, settings, delivery
  pages; coupon field at checkout.

### Verification

| Check            | Result                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`      | Pass (2 pre-existing warnings)                                                                                                         |
| `pnpm typecheck` | Pass (all packages)                                                                                                                    |
| `pnpm test`      | 111 pass (24 new: coupons, zones, refunds, staff, CSV)                                                                                 |
| `pnpm build`     | Pass                                                                                                                                   |
| Live API         | All new admin GETs 200; STAFF blocked from staff/audit/payments/refunds/business (403); last-admin + self-edit protections unit-tested |

### Outstanding

- Real Bachs sandbox credentials still needed for live payment/refund verification.

## Iteration 5 — Final QA, Security Audit & Production Prep

**Status:** Complete. Branch `iteration-5`.

- Dependency fixes: `react-router-dom` 6.30.6 → 7.18.5 (patched advisories),
  `zod` 3 → 4.6.6 (patched); Prisma 6.19.3 transitive deps (`deepmerge-ts`,
  `effect`) flagged but only fixable via the Prisma 7 breaking upgrade — deferred.
- Reservation-expiry sweep wired in-process (`RESERVATION_SWEEP_INTERVAL_MS`,
  default 60 s) — closes the Iteration 3 open defect.
- `adjustInventory` now 404s unknown variants instead of a misleading 409.
- SEO: per-page `usePageMeta` titles/descriptions + `noindex` on private pages,
  Open Graph tags, `robots.txt`, `sitemap.xml`, product JSON-LD.
- Performance: admin pages code-split with `React.lazy` (each ≤ ~10 kB).
- Playwright `admin.spec.ts`: 7/7 pass, 15 screenshots (`screenshots/iteration-5/`).
- `docs/DEPLOYMENT.md` rewritten: full env reference, production topology,
  backup/restore/DR, Bachs go-live checklist, CI notes.

## Iteration 6 — Auth Completion, Integrations, Store Settings & Secrets

**Status:** Complete. Branch `iteration-6`.

### Delivered

- **Registration hardening:** `confirmPassword` + `acceptTerms` required; `terms_accepted_at`
  persisted; verification email issued on signup (Resend-branded template when configured).
- **Google OAuth:** Google Identity Services button on login/register; `POST /auth/oauth/google`
  verifies the ID token server-side (`tokeninfo`, audience check); users linked by `google_id`
  or email; role always `CUSTOMER`; `password_hash` now nullable.
- **Forgot/reset/verify UI:** `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`
  wired to the existing token endpoints; account page shows verification state + resend.
- **Encrypted secrets store:** `integration_secrets` — AES-256-GCM (`lib/secrets.ts`),
  master key `SECRETS_ENCRYPTION_KEY`; write-only admin API; configured-flag responses only.
- **Admin → Integrations page** (`/admin/integrations/:provider`) with Supabase, Resend,
  Bachs and Google sections: save config, save/replace/clear secrets, real "Test connection"
  calls, last-test + last-webhook timestamps, real Bachs webhook URL
  (`<API_PUBLIC_URL>/api/v1/webhooks/bachs`), Google setup guide with the real JS origin.
- **Resend email:** `modules/email/` — HTTP provider, branded HTML templates (verification,
  reset, order confirmation/status), `email_deliveries` log; notifications emit emails.
- **Store settings:** extended `store_settings` (description, website URL, currency symbol,
  timezone, business email, WhatsApp, support hours, 5 social URLs, maintenance mode);
  `GET /settings/public` (storefront-safe) + admin `general`/`contact`/`wholesale` PUTs;
  storefront footer bound to public settings; empty fields hidden.
- **Dashboard gaps:** processing-order count, collected-today revenue, pending-refund tiles.
- **Dynamic Bachs credentials:** checkout/webhook provider resolves admin-stored credentials
  per environment with env-var fallback.
- **New env vars:** `SECRETS_ENCRYPTION_KEY`, `API_PUBLIC_URL`, `GOOGLE_CLIENT_ID` (fallback).

### Migration

`20261220090000_integrations_secrets` — `integration_configs`, `integration_secrets`,
`email_deliveries`; `users.google_id`, `terms_accepted_at`, nullable `password_hash`;
12 new `store_settings` columns. Idempotent plain SQL (WIN1252 dev DB cannot encode the ₦
literal — `currency_symbol` is nullable and the app falls back to `₦`).

### Verification

| Check         | Result                                                                          |
| ------------- | ------------------------------------------------------------------------------- |
| `pnpm lint`   | Pass (2 pre-existing warnings)                                                  |
| `pnpm typecheck` | Pass                                                                       |
| `pnpm test`   | 122 API + 8 web/shared pass (11 new: secrets round-trip/tamper, integration CRUD, env switching, resend runtime gating, config merge, test/webhook recording) |
| `pnpm build`  | Pass — admin integrations chunk 13.1 kB (3.6 kB gzip), lazy-loaded              |
| Live smoke    | `/settings/public` 200; register → unverified CUSTOMER; forgot-password neutral; integration save/secret/test verified with real admin session (fake key → provider HTTP 400 recorded); secrets never returned |

### Awaiting external credentials

- Resend: real API key + verified sender domain.
- Bachs: sandbox/live API + webhook secrets; register the displayed webhook URL in the dashboard.
- Google: real OAuth client ID (Google Cloud); add the deployment origin to authorized JS origins.
- Supabase: project URL + keys if Supabase features are adopted (currently used for health checks).
