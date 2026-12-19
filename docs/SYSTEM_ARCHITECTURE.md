# System Architecture

## 1. Overview

```text
 Browser ──► apps/web (React SPA, static assets on CDN)
    │
    │  HTTPS, JSON, httpOnly session cookie
    ▼
 apps/api (Express, /api/v1) ──► PostgreSQL (Prisma)
    │        ▲
    │        └── Bachs webhooks (signed, at-least-once)        [planned]
    ├──► Bachs REST API (checkout sessions, refunds)           [planned]
    └──► Object storage (product images, S3-compatible)        [planned]
```

`packages/shared` is consumed by both apps and contains constants, TypeScript types and Zod
schemas that must agree on both sides of the wire.

## 2. Workspace manager: pnpm workspaces

**Decision:** pnpm 9 workspaces (`pnpm-workspace.yaml`), pinned via `packageManager`.

| Option         | Why / why not                                                                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **pnpm** ✅    | Strict, non-flat `node_modules` (no phantom dependencies), fast content-addressed store, first-class `workspace:` protocol, `--filter` for per-package scripts. |
| npm workspaces | Works, but hoisting hides undeclared dependencies and filtering is weaker.                                                                                      |
| Yarn Berry     | Capable, but Plug'n'Play adds tooling friction (Prisma, editors).                                                                                               |
| Turborepo / Nx | Useful for caching at scale; unnecessary for three packages. Can be added on top of pnpm later without restructuring.                                           |

`packages/shared` is built to `dist/` with `tsc` (ES modules + `.d.ts`). Root scripts build it before
starting, typechecking or testing the apps.

## 3. Frontend architecture (`apps/web`)

- **Stack:** React 18, TypeScript (strict), Vite 5, Tailwind CSS 3, React Router 6,
  TanStack Query 5, Vitest + Testing Library.
- **Structure (feature-first):**

  ```text
  src/
    app/          providers (QueryClient), router
    components/   reusable presentational components (Logo, Bubbles)
    features/     feature modules: hooks + components per domain (health/, later catalog/, cart/ …)
    lib/          config, API client
    pages/        route-level components
    styles/       Tailwind entry + design tokens
  ```

- **Server state** lives in TanStack Query; no global client-state library until a real need
  appears (cart UI state can start as Query cache + URL state).
- **API client** (`lib/api-client.ts`) prefixes `API_PREFIX`, sends cookies
  (`credentials: 'include'`), unwraps `{ data }`, and turns error envelopes into `ApiClientError`
  using the shared `apiErrorSchema`.
- **Config:** only `VITE_*` variables reach the browser. In development `/api` is proxied by Vite
  to the API, so the browser sees a single origin.
- **Design system:** Tailwind theme tokens `brand.blue`, `brand.purple`, `brand.aqua`,
  `neon.pink|lime|yellow`, `ink.*`; fonts Baloo 2 (display) and Inter (body); utility classes for
  glass panels, gradient text and neon glow; motion respects `prefers-reduced-motion`.

## 4. Backend architecture (`apps/api`)

- **Stack:** Node.js ≥ 22.9, Express 4, TypeScript (strict, ESM), Prisma 6, Zod, Pino.
- **Structure (modular by domain):**

  ```text
  src/
    config/       env.ts — Zod-validated environment, fail fast at boot
    lib/          logger, prisma client, HttpError
    middleware/   validate (Zod), error handler, not-found, auth (session + RBAC), rate-limit
    storage/      storage.ts — StorageProvider interface + local dev provider (/uploads)
    modules/
      health/     health.routes.ts
      auth/       auth.service.ts + auth.routes.ts — register/login/sessions/reset/verify
      customers/  customers.routes.ts — profile + addresses
      catalogue/  catalogue.service.ts + catalogue.routes.ts — public products/categories
      pricing/    pricing.service.ts — wholesale tier resolution (pure, unit-tested)
      cart/       cart.service.ts + cart.routes.ts — user & guest carts, merge
      wishlist/   wishlist.service.ts + wishlist.routes.ts — saved products
      admin/      admin.service.ts + admin.routes.ts — catalogue management + images + audit
      orders/     order lifecycle, items, timeline (Iteration 3)
      payments/   checkout sessions, provider abstraction, webhook handling (Iteration 3)
      checkout/   quote + order placement + reservations (Iteration 3)
      deliveries/ fulfilment + COD balance collection (Iteration 4)
      refunds/    provider refunds + COD refunds (Iteration 4)
      notifications/ in-app + email fan-out (Iteration 6: branded Resend templates)
      settings/   public settings router + admin settings sections (Iteration 6)
      integrations/ admin-configured providers + encrypted secret store (Iteration 6)
      email/      Resend provider, branded HTML templates, email_deliveries log (Iteration 6)
    app.ts        createApp(deps) — composes middleware and routers (testable, no listen)
    server.ts     loads env, creates app, listens, graceful shutdown
  ```

- **Module convention:** each module owns `*.routes.ts` (HTTP + validation),
  `*.service.ts` (business rules, transactions) and `*.schemas.ts` (Zod). Routes never call Prisma
  directly once a service exists; services receive dependencies (Prisma, clients) explicitly so they
  can be unit tested.
- **Middleware pipeline:** request ID → pino-http logging → Helmet → CORS allow-list →
  JSON body (1 MB) → cookie-parser → API rate limiter → `attachUser` (session lookup) →
  `/uploads` static → routers → 404 → error handler.
- **Errors:** throw `HttpError(status, code, message, details?)`; anything else becomes a generic
  `500 INTERNAL_ERROR` with no internal detail leaked. See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md).
- **Validation:** `validate({ body, query, params })` parses with Zod and stores the typed result in
  `res.locals.validated`; failures return `400 VALIDATION_ERROR` with field issues.
- **Logging:** JSON logs via Pino (pretty-printed in development), request ID on every line;
  `authorization` and `cookie` headers are redacted.
- **Graceful shutdown:** on `SIGINT`/`SIGTERM` the server stops accepting connections and
  disconnects Prisma.

## 5. API conventions

- Base path `/api/v1`; breaking changes go to `/api/v2`.
- JSON only. Success: `{ "data": … }` (lists add `"meta": { page, pageSize, total }`).
  Error: `{ "error": { code, message, details?, requestId? } }`.
- Resource-oriented plural nouns (`/products`, `/orders/:id`), kebab-case paths, camelCase JSON.
- Pagination: `?page=1&pageSize=20` (max 100) — schema in `packages/shared`.
- Money in JSON is a **decimal string** in naira (`"12500.00"`), never a float — matching Prisma
  `Decimal` and Bachs' decimal-string convention.
- Timestamps are ISO-8601 UTC strings.
- Every response carries `x-request-id` (client-supplied value is propagated if present).
- Mutating endpoints that create payments or orders will accept an `Idempotency-Key` header
  (planned).

## 6. Authentication and authorization (implemented in Iteration 2)

- **Sessions, not JWTs in localStorage.** On login the API creates a random 256-bit token, stores
  its SHA-256 hash in `sessions`, and sets it as an `httpOnly; Secure; SameSite=Lax` cookie.
  Revocation is a row update; logout and "log out everywhere" are trivial.
- **Passwords:** Argon2id hashes (`users.password_hash`).
- **CSRF:** SameSite cookies plus an `Origin` check on state-changing requests; CORS restricted to
  `CORS_ORIGINS` with credentials.
- **Roles:** `CUSTOMER`, `STAFF`, `ADMIN` (`users.role`). `requireAuth` and
  `requireRole(...roles)` middleware guard routes. Customer resources are always scoped by
  `userId` from the session, never from the request body.
- **Customer type:** `INDIVIDUAL` / `WHOLESALE` (`users.customer_type`) is a profile attribute.
  Wholesale tiers are quantity-based and apply to everyone; whether some tiers become
  wholesale-only is an open decision (see ITERATION_PROGRESS).
- **Auditing:** every STAFF/ADMIN mutation writes an `admin_activity_logs` row.
- **Rate limiting** on login, registration and password reset.

### Google OAuth (Iteration 6)

`POST /auth/oauth/google` accepts a Google Identity Services ID token, verifies it server-side
against `oauth2.googleapis.com/tokeninfo` (audience = configured client ID), then finds or creates
a `CUSTOMER` user (`google_id` unique; matched emails are linked, never upgraded). The frontend
renders the GIS button only when `GET /auth/oauth/providers` reports Google enabled. The client
ID is configured in admin → Integrations (or `GOOGLE_CLIENT_ID` env fallback); the client secret
never leaves Google Cloud because the ID-token flow needs no secret.

## 7. Database architecture

PostgreSQL with Prisma as schema source of truth and migration tool. Money is `Decimal(12,2)` in
naira; IDs are CUIDs; snake_case tables/columns; business invariants Prisma cannot express are SQL
`CHECK` constraints in the migration. Full details: [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).

**Pricing resolution (implemented in `modules/pricing`):**

1. The product's total cart quantity is aggregated across all variants.
2. If that combined quantity ≥ some tier `min_quantity`, the tier with the highest qualifying
   `min_quantity` supplies the unit price (absolute tier pricing, per unit).
3. Otherwise: unit price = variant `price_override` ?? product `base_price`.
4. The combined quantity is also checked against `products.min_order_quantity`; violations are
   surfaced on the cart view (`valid: false`) rather than silently rejected, so customers see a
   clear message. Checkout (Iteration 3) will block on it.
5. On order placement the result is persisted as immutable `order_items` snapshots (planned).
   Automatic discounts and coupons (schema exists) are applied in a later iteration.

## 8. Payment integration architecture (planned)

Bachs hosted checkout, confirmed by signed webhooks. Summary:

1. Order is created `PENDING_PAYMENT` with computed totals.
2. A `payments` row is created (`FULL_PAYMENT` or `COMMITMENT_FEE`) with our unique `reference`.
3. API calls `POST /v1/checkout-sessions` with `pricing: { currency: "NGN", amount }`,
   `reference`, `success_url`, `cancel_url`, `metadata`, and an `Idempotency-Key`.
4. Browser is redirected to Bachs `checkout_url`.
5. Webhook endpoint verifies `X-Bachs-Signature-V2` on the raw body, inserts into
   `payment_events` (unique on event id → dedupe), and updates payment and order state in one
   transaction. Redirects never mark an order paid.
6. Pay on Delivery: the remaining `amount_due_on_delivery` is recorded as a `DELIVERY_BALANCE`
   payment when the courier collects it (provider `OFFLINE`).

Full research and open questions: [PAYMENT_INTEGRATION.md](./PAYMENT_INTEGRATION.md).

### 8a. Integration management & encrypted secrets (Iteration 6)

All external-provider credentials live behind admin → Integrations (`/admin/integrations/*`,
ADMIN only). Architecture:

- `integration_configs` — one row per provider (`supabase`, `resend`, `bachs`, `google`):
  `enabled`, `environment` (`sandbox`/`live`), non-secret `config` JSONB, last-test and
  last-webbook timestamps.
- `integration_secrets` — `{ ciphertext, iv, authTag }` AES-256-GCM; the master key is
  `SECRETS_ENCRYPTION_KEY` (SHA-256-derived). Slots are provider-scoped (`apiKey.sandbox`,
  `webhookSecret.live`, `serviceRoleKey`, …). Values are write-only — the API returns configured
  flags, never plaintext. Empty string clears a slot.
- `modules/integrations/integrations.service.ts` exposes runtime resolvers
  (`getResendRuntime`, `getBachsRuntime`, `getGoogleClientId`) that decrypt on demand and return
  `null` when a provider is disabled/unconfigured — callers then fall back to env vars or the
  dev mock provider.
- `modules/email/` — Resend HTTP client + BubbleRush-branded HTML templates (verification,
  password reset, order confirmation/status). Every attempt writes an `email_deliveries` row;
  failures are logged, never thrown into checkout.
- Admin "Test connection" buttons call the provider's real API (`/admin/integrations/*/test`)
  and persist `lastTestOk`/`lastTestMessage` — no fabricated statuses.
- The Bachs webhook URL displayed in admin is `<API_PUBLIC_URL>/api/v1/webhooks/bachs` — the
  same URL must be registered in the Bachs dashboard with the matching env's webhook secret.

## 9. Image storage (implemented — development provider)

- `src/storage/storage.ts` defines a `StorageProvider` interface (`put`/`delete` returning
  `{ storageKey, url }`). `LocalStorageProvider` writes to `UPLOAD_DIR` and serves files via
  `GET /uploads/<key>` — no credentials needed in development.
- The database stores `storage_key` (source of truth) plus the derived public `url`, dimensions
  and alt text; images can be ordered (`sort_order`) and linked to a variant (`variant_id`).
- Admin uploads validate MIME type (JPEG/PNG/WebP) and size (≤ 5 MB) via multer.
- Production: swap the provider for an S3-compatible bucket (S3/R2/Spaces) behind a CDN,
  optionally moving to pre-signed PUT URLs so the API never proxies file bytes. The interface
  does not change.

## 10. Deployment strategy

Containerised API and static SPA, managed PostgreSQL, `prisma migrate deploy` as a release step,
CI on every PR. See [DEPLOYMENT.md](./DEPLOYMENT.md).
