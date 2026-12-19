# API Documentation

Base URL: `http://localhost:4000/api/v1` (development). In the browser, use the same-origin path
`/api/v1` (proxied by Vite in development).

## Conventions

| Topic      | Convention                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Versioning | URL prefix `/api/v1` (`API_PREFIX` in `packages/shared`)                                            |
| Format     | JSON request and response bodies, `camelCase` keys                                                  |
| Success    | `{ "data": <payload> }`; lists will add `"meta": { "page", "pageSize", "total" }`                   |
| Error      | `{ "error": { "code", "message", "details"?, "requestId"? } }`                                      |
| Money      | Decimal string in naira, e.g. `"12500.00"` (`moneySchema`)                                          |
| Dates      | ISO-8601 UTC strings                                                                                |
| Pagination | `?page=1&pageSize=20`, `pageSize` ≤ 100 (`paginationQuerySchema`)                                   |
| Tracing    | `x-request-id` response header on every request; an incoming `x-request-id` (≤ 128 chars) is reused |
| Auth       | `httpOnly` session cookie `br_session`; send requests with `credentials: 'include'`                 |
| Guest cart | `httpOnly` cookie `br_guest` (opaque token); carts persist server-side for guests                   |

## Error codes

| HTTP | `code`             | When                                                                        |
| ---- | ------------------ | --------------------------------------------------------------------------- |
| 400  | `BAD_REQUEST`      | Malformed JSON body or a generic bad request                                |
| 400  | `VALIDATION_ERROR` | Zod validation failed; `details` is a list of `{ location, path, message }` |
| 401  | `UNAUTHORIZED`     | Authentication required (planned use)                                       |
| 403  | `FORBIDDEN`        | Authenticated but not allowed (planned use)                                 |
| 404  | `NOT_FOUND`        | Unknown route or resource                                                   |
| 409  | `CONFLICT`         | State conflict (e.g. duplicate email or SKU)                                |
| 429  | `RATE_LIMITED`     | Rate limit exceeded (auth endpoints: 20 req / 15 min per IP)                |
| 500  | `INTERNAL_ERROR`   | Unexpected error; message is generic, details are only logged               |

Example:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "location": "query",
        "path": "pageSize",
        "message": "Number must be less than or equal to 100"
      }
    ],
    "requestId": "2f5939cb-83c9-4276-9de2-c2ab671f403d"
  }
}
```

## Endpoints (Iteration 1)

### `GET /api/v1/health` — liveness

Always `200` while the process is serving requests. Does not touch the database.

```json
{
  "data": {
    "status": "ok",
    "service": "bubblerush-api",
    "version": "0.1.0",
    "uptimeSeconds": 15,
    "timestamp": "2026-12-15T23:59:29.048Z"
  }
}
```

### `GET /api/v1/health/ready` — readiness

Runs `SELECT 1` against PostgreSQL. `200` when reachable, `503` otherwise.

```json
{
  "data": {
    "status": "ok",
    "checks": { "database": "ok" },
    "timestamp": "2026-12-15T23:59:29.107Z"
  }
}
```

```json
{ "data": { "status": "unavailable", "checks": { "database": "unavailable" }, "timestamp": "…" } }
```

## Endpoints (Iteration 2)

All routes below are relative to `/api/v1`. `401 UNAUTHORIZED` requires a valid session;
`403 FORBIDDEN` means the role is insufficient.

### Auth — `/auth`

| Method | Path                         | Auth | Description                                                                                        |
| ------ | ---------------------------- | ---- | -------------------------------------------------------------------------------------------------- |
| POST   | `/auth/register`             | —    | Create account (Argon2id hash), create session, merge guest cart. Rate-limited. `201 → publicUser` |
| POST   | `/auth/login`                | —    | Verify credentials, create session, merge guest cart. Rate-limited. `200 → publicUser`             |
| POST   | `/auth/logout`               | ✔    | Revoke session, clear cookie.                                                                      |
| POST   | `/auth/password/forgot`      | —    | Issue `PASSWORD_RESET` token (always neutral response; token logged in dev). Rate-limited.         |
| POST   | `/auth/password/reset`       | —    | `{ token, password }` — reset password, revoke all sessions.                                       |
| POST   | `/auth/password/change`      | ✔    | `{ currentPassword, newPassword }` — rehashes and revokes all sessions.                            |
| POST   | `/auth/email/verify/request` | ✔    | Issue `EMAIL_VERIFY` token (rate-limited).                                                         |
| POST   | `/auth/email/verify`         | —    | `{ token }` — mark email verified.                                                                 |
| POST   | `/auth/wishlist/merge`       | ✔    | `{ productIds: string[] }` — merge a guest wishlist into the account wishlist.                     |
| GET    | `/auth/oauth/providers`      | —    | Enabled OAuth providers (Google client id when configured via admin → Integrations).               |
| POST   | `/auth/oauth/google`         | —    | `{ credential }` — verify a Google ID token server-side, create/link CUSTOMER, issue session.      |

`POST /auth/register` body (Iteration 6): `{ email, firstName, lastName, phone, password, confirmPassword, acceptTerms }`.
`acceptTerms: true` and `confirmPassword === password` are required. On success a verification email
is queued (Resend when configured). OAuth-created users have no password (hash column nullable) and
are always `CUSTOMER` — OAuth can never grant staff roles.

`publicUser`: `{ id, email, phone, firstName, lastName, role, customerType, businessName, emailVerified, createdAt }`.
Sessions: opaque 256-bit token in `br_session` httpOnly cookie (`SameSite=Lax`, `Secure` in production);
only the SHA-256 hash is stored. TTL `SESSION_TTL_DAYS` (default 30). Deactivated users get `403`.

### Customers — `/customers` (auth required)

| Method | Path                          | Description                                              |
| ------ | ----------------------------- | -------------------------------------------------------- |
| GET    | `/customers/me`               | Current profile (`publicUser`).                          |
| PATCH  | `/customers/me`               | Update `firstName`/`lastName`/`phone`/`businessName`.    |
| GET    | `/customers/me/addresses`     | List saved addresses (default first).                    |
| POST   | `/customers/me/addresses`     | Create address (`addressSchema`); first becomes default. |
| PATCH  | `/customers/me/addresses/:id` | Update address; `isDefault: true` clears others.         |
| DELETE | `/customers/me/addresses/:id` | Delete address.                                          |

### Catalogue — `/catalogue` (public)

| Method | Path                        | Description                                                                                  |
| ------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/catalogue/categories`     | Active categories with active-product counts.                                                |
| GET    | `/catalogue/products`       | `search`, `category` (slug), `sort`, `featured`, `minPrice`, `maxPrice`, `page`, `pageSize`. |
| GET    | `/catalogue/products/:slug` | Product detail with variants, images, wholesale tiers, per-variant stock.                    |

`sort`: `newest` (default) | `price_asc` | `price_desc` | `name_asc` | `featured`.
Product summaries include `basePrice`, `compareAtPrice`, `lowestTierPrice`, `minOrderQuantity`,
`priceTiers[]`, `badges[]` (`FEATURED`, `NEW`, `SALE`, `OUT_OF_STOCK`), `stockAvailable`, `inStock`.

### Cart — `/cart` (guest + authenticated)

Carts are owned by the session user or by the `br_guest` cookie token. Prices are always computed
server-side; the response contains no client-supplied pricing.

| Method | Path              | Description                                                        |
| ------ | ----------------- | ------------------------------------------------------------------ |
| GET    | `/cart`           | Cart view (see below). Creates a guest cart + cookie on first use. |
| POST   | `/cart/items`     | `{ variantId, quantity }` — add or increment. `201`                |
| PATCH  | `/cart/items/:id` | `{ quantity }` — set line quantity (`0` removes).                  |
| DELETE | `/cart/items/:id` | Remove line.                                                       |

Cart view per line: `unitPrice` (tier-resolved), `appliedTierMinQuantity`, `nextTier`
(`{ minQuantity, unitPrice, quantityNeeded }`), `lineTotal`, `minOrderQuantity`,
`meetsMinimumQuantity`, `stockAvailable`, `inStock`. Cart-level: `itemCount`, `subtotal`,
`total`, `valid` (all minima met and in stock). On login/register the guest cart is merged
into the user cart (quantities summed per variant) and the guest cookie is cleared.

### Wishlist — `/wishlist` (auth required)

| Method | Path                         | Description                                    |
| ------ | ---------------------------- | ---------------------------------------------- |
| GET    | `/wishlist`                  | Saved products (with images, tiers, variants). |
| POST   | `/wishlist/items/:productId` | Save a product.                                |
| DELETE | `/wishlist/items/:productId` | Remove a product.                              |

Guest wishlists live in browser `localStorage` and merge via `POST /auth/wishlist/merge` on sign-in.

### Admin — `/admin` (requires `STAFF` or `ADMIN`)

Every mutation is Zod-validated and recorded in `admin_activity_logs` with actor, action,
entity, metadata, IP and user-agent.

| Method | Path                              | Description                                                                              |
| ------ | --------------------------------- | ---------------------------------------------------------------------------------------- |
| GET    | `/admin/categories`               | All categories with product counts.                                                      |
| POST   | `/admin/categories`               | Create category (`adminCategoryInputSchema`; slug auto-generated).                       |
| PATCH  | `/admin/categories/:id`           | Update category.                                                                         |
| GET    | `/admin/products`                 | List all products (any status) with `?search`, `?status`, paging.                        |
| GET    | `/admin/products/:id`             | Full product with variants, inventory, images, tiers.                                    |
| POST   | `/admin/products`                 | Create product + default variant + inventory row.                                        |
| PATCH  | `/admin/products/:id`             | Update product fields (price, min qty, featured, status, …).                             |
| DELETE | `/admin/products/:id`             | Archive product (`status → ARCHIVED`).                                                   |
| POST   | `/admin/products/:id/variants`    | Create variant (`sku` unique; creates inventory row).                                    |
| PATCH  | `/admin/variants/:id`             | Update variant (options, priceOverride, isDefault, isActive).                            |
| PUT    | `/admin/variants/:id/inventory`   | Set `quantityOnHand` and `lowStockThreshold`.                                            |
| POST   | `/admin/products/:id/price-tiers` | Upsert tier by `minQuantity` (`{ minQuantity ≥ 2, unitPrice }`).                         |
| DELETE | `/admin/price-tiers/:id`          | Remove a tier.                                                                           |
| POST   | `/admin/products/:id/images`      | Multipart upload (`image` field, optional `altText`, `variantId`); JPEG/PNG/WebP ≤ 5 MB. |
| PATCH  | `/admin/images/:id`               | Update `altText`, `sortOrder`, `variantId`.                                              |
| DELETE | `/admin/images/:id`               | Delete image record and stored object.                                                   |

Uploaded images are served from `/uploads/<storageKey>` by the local storage provider in
development; swap `StorageProvider` for S3/R2 in production.

## Checkout (`/checkout`) — Iteration 3

All prices, delivery fees and commitment percentages are recomputed server-side;
the API accepts **no** monetary input from the client.

| Method | Path              | Auth       | Purpose                                                                       |
| ------ | ----------------- | ---------- | ----------------------------------------------------------------------------- |
| POST   | `/checkout/quote` | User/guest | Server-computed summary for the current cart: items, delivery fee, COD split. |
| POST   | `/checkout`       | User/guest | Validate + reserve stock, create order + provider checkout, return URL.       |

`POST /checkout` body: `{ contact: { fullName, email, phone }, address | addressId, deliveryMethod, paymentOption, orderNote? }`.
Response: `{ order, checkoutUrl, guestAccessToken? }` — the guest token is returned
once (only its SHA-256 hash is stored) for `/orders/track`.

## Orders (`/orders`)

| Method | Path                              | Auth  | Purpose                                               |
| ------ | --------------------------------- | ----- | ----------------------------------------------------- |
| GET    | `/orders?page&pageSize`           | User  | The signed-in customer's order list.                  |
| GET    | `/orders/track?orderNumber&token` | Guest | Guest order lookup with the checkout-issued token.    |
| GET    | `/orders/:orderNumber`            | User  | Order detail (owner only): items, payments, timeline. |

## Payments (`/payments`, `/webhooks`)

| Method | Path                         | Auth         | Purpose                                                         |
| ------ | ---------------------------- | ------------ | --------------------------------------------------------------- |
| GET    | `/payments/status?reference` | Public       | Verified payment status (PENDING until a webhook confirms).     |
| POST   | `/payments/simulate`         | Dev only     | Mock-provider payment outcome; not mounted under Bachs or prod. |
| POST   | `/webhooks/bachs`            | Bachs (HMAC) | Raw-body webhook: signature check, dedupe, confirm/fail.        |

Webhook verification: `X-Bachs-Signature-V2` (`t=…,v1=…`), HMAC-SHA256 over
`<timestamp>.<rawBody>` with a 300-second tolerance and constant-time compare.
Events are deduplicated by `(provider, providerEventId)` in `payment_events`.

## Admin orders (`/admin/orders`) — STAFF+

| Method | Path                                   | Purpose                                                                      |
| ------ | -------------------------------------- | ---------------------------------------------------------------------------- |
| GET    | `/admin/orders`                        | List/filter (`status`, `paymentStatus`, `search`, `from`, `to`, pagination). |
| GET    | `/admin/orders/:id`                    | Full detail incl. internal notes and customer.                               |
| POST   | `/admin/orders/:id/status`             | Fulfilment transition `{ status, note? }` (allowed transitions only).        |
| POST   | `/admin/orders/:id/balance-collection` | Record COD balance `{ amount, channel, note? }` — OFFLINE payment.           |
| POST   | `/admin/orders/:id/notes`              | Internal note `{ body }`.                                                    |
| GET    | `/admin/settings`                      | Store settings.                                                              |
| PUT    | `/admin/settings/delivery`             | Delivery fees/estimates + COD toggle (ADMIN only).                           |

## Store settings (`/settings`) — Iteration 6

| Method | Path                       | Auth  | Purpose                                                                                            |
| ------ | -------------------------- | ----- | -------------------------------------------------------------------------------------------------- |
| GET    | `/settings/public`         | —     | Storefront-safe settings: name, tagline, currency, contact/social links, delivery + COD toggles.   |
| GET    | `/admin/settings`          | ADMIN | Full settings row.                                                                                 |
| PUT    | `/admin/settings/general`  | ADMIN | Store info: name, tagline, description, logo, website URL, currency symbol, timezone, maintenance. |
| PUT    | `/admin/settings/contact`  | ADMIN | Business/support email, phones, WhatsApp, support hours, address, social URLs (empty → hidden).    |
| PUT    | `/admin/settings/wholesale`| ADMIN | Full-online/POD toggles, commitment-fee percent.                                                   |
| PUT    | `/admin/settings/delivery` | ADMIN | Delivery fees/estimates + method toggles.                                                          |
| PUT    | `/admin/settings/business` | ADMIN | Business identity fields.                                                                          |

Empty contact/social fields are stored as `NULL` and omitted from the storefront
(no placeholder `#` links).

## Admin integrations (`/admin/integrations`) — Iteration 6, ADMIN only

Every integration view is `{ provider, enabled, environment, config, secrets,
lastTestedAt, lastTestOk, lastTestMessage, lastWebhookAt }`. `secrets` maps slot
names to `true` when configured — **values are never returned**. Secrets are stored
AES-256-GCM encrypted (`SECRETS_ENCRYPTION_KEY`); clearing is `value: ""`.

| Method | Path                                          | Purpose                                                                            |
| ------ | --------------------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/admin/integrations`                         | List all integration views (supabase, resend, bachs, google).                      |
| PUT    | `/admin/integrations/supabase/config`         | `{ projectUrl, anonKey? }` — anonKey is stored as a secret.                        |
| PUT    | `/admin/integrations/supabase/secrets`        | `{ secrets: { anonKey?, serviceRoleKey? } }` — set/replace/clear.                  |
| POST   | `/admin/integrations/supabase/test`           | Probe `/auth/v1/health` + anon-key check; records result.                          |
| PUT    | `/admin/integrations/resend/config`           | `{ senderName, senderEmail, supportEmail, websiteUrl }`.                           |
| PUT    | `/admin/integrations/resend/secrets`          | `{ secrets: { apiKey?, webhookSigningSecret? } }`.                                 |
| POST   | `/admin/integrations/resend/test`             | `{ testRecipient? }` — validates the API key; optional branded test email.         |
| PUT    | `/admin/integrations/bachs/config`            | `{ environment: sandbox\|live, checkoutEnabled }`.                                 |
| PUT    | `/admin/integrations/bachs/secrets`           | `{ secrets: { apiKey.sandbox?, apiKey.live?, webhookSecret.sandbox?, webhookSecret.live? } }`. |
| POST   | `/admin/integrations/bachs/test`              | Reachability + credential check for the selected environment.                      |
| PUT    | `/admin/integrations/google/config`           | `{ clientId }` — Google OAuth client ID (secret stays in Google Cloud).            |
| POST   | `/admin/integrations/google/test`             | Verifies a client ID is configured + Google OIDC reachable.                        |

Runtime resolution: when an integration is `enabled` with saved credentials, the API uses the
admin-configured values; otherwise it falls back to environment variables. The Bachs webhook URL
shown in admin is `<API_PUBLIC_URL>/api/v1/webhooks/bachs`.
