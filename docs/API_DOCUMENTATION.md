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
| Auth       | (planned) `httpOnly` session cookie; send requests with `credentials: 'include'`                    |

## Error codes

| HTTP | `code`             | When                                                                        |
| ---- | ------------------ | --------------------------------------------------------------------------- |
| 400  | `BAD_REQUEST`      | Malformed JSON body or a generic bad request                                |
| 400  | `VALIDATION_ERROR` | Zod validation failed; `details` is a list of `{ location, path, message }` |
| 401  | `UNAUTHORIZED`     | Authentication required (planned use)                                       |
| 403  | `FORBIDDEN`        | Authenticated but not allowed (planned use)                                 |
| 404  | `NOT_FOUND`        | Unknown route or resource                                                   |
| 409  | `CONFLICT`         | State conflict (planned use)                                                |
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

## Planned resource map (not implemented)

| Area      | Endpoints (indicative)                                                                                                                                                                          |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth      | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`                                                                                                                  |
| Catalogue | `GET /categories`, `GET /products`, `GET /products/:slug`                                                                                                                                       |
| Cart      | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`                                                                                                              |
| Wishlist  | `GET /wishlist`, `POST /wishlist/items`, `DELETE /wishlist/items/:productId`                                                                                                                    |
| Checkout  | `POST /checkout/quote`, `POST /orders` (`Idempotency-Key`)                                                                                                                                      |
| Orders    | `GET /orders`, `GET /orders/:orderNumber`                                                                                                                                                       |
| Payments  | `POST /orders/:id/payments` (creates Bachs checkout), `POST /webhooks/bachs`                                                                                                                    |
| Admin     | `/admin/products`, `/admin/price-tiers`, `/admin/inventory`, `/admin/orders`, `/admin/deliveries`, `/admin/refunds`, `/admin/coupons`, `/admin/discounts`, `/admin/settings`, `/admin/activity` |

These will be specified here as each iteration implements them.
