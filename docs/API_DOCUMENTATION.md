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

## Planned resource map (not implemented)

| Area     | Endpoints (indicative)                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Checkout | `POST /checkout/quote`, `POST /orders` (`Idempotency-Key`)                                                                         |
| Orders   | `GET /orders`, `GET /orders/:orderNumber`                                                                                          |
| Payments | `POST /orders/:id/payments` (creates Bachs checkout), `POST /webhooks/bachs`                                                       |
| Admin    | `/admin/orders`, `/admin/deliveries`, `/admin/refunds`, `/admin/coupons`, `/admin/discounts`, `/admin/settings`, `/admin/activity` |

These will be specified here as each iteration implements them.
