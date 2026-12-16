# Security

## Implemented in Iteration 1

| Control                 | Where                                                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Validated configuration | `apps/api/src/config/env.ts` — Zod schema, process exits on invalid env                                                                |
| Security headers        | Helmet (`apps/api/src/app.ts`)                                                                                                         |
| `x-powered-by` disabled | `app.disable('x-powered-by')`                                                                                                          |
| CORS allow-list         | `CORS_ORIGINS` (comma-separated), credentials enabled only for listed origins                                                          |
| Body size limit         | `express.json({ limit: '1mb' })`; malformed JSON → `400 BAD_REQUEST`                                                                   |
| Input validation        | Zod `validate()` middleware → `400 VALIDATION_ERROR`                                                                                   |
| No error leakage        | Unknown errors → `500 INTERNAL_ERROR` with a generic message; details only in logs                                                     |
| Log redaction           | `authorization` and `cookie` headers redacted by Pino                                                                                  |
| Request tracing         | `x-request-id` on every request/response/log line                                                                                      |
| Secrets hygiene         | `.env*` git-ignored (only `.env.example` committed); no secrets in repo                                                                |
| DB integrity            | Foreign keys, unique constraints and SQL `CHECK` constraints on money, quantities, cart ownership, payment options, singleton settings |

## Secrets

| Secret                 | Scope    | Notes                                                                     |
| ---------------------- | -------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`         | API only | Use a least-privilege DB role in production.                              |
| `BACHS_SECRET_KEY`     | API only | Planned. `sk_sandbox_…` / `sk_live_…`. Never in the browser, logs or git. |
| `BACHS_WEBHOOK_SECRET` | API only | Planned. Per-endpoint signing secret; sandbox and live differ.            |
| Object-storage keys    | API only | Planned.                                                                  |

Only `VITE_*` variables are exposed to the browser bundle; never put secrets in them.

## Planned controls

- **Authentication:** Argon2id password hashing; opaque session tokens stored hashed (SHA-256) in
  `sessions`; `httpOnly; Secure; SameSite=Lax` cookies; session rotation on login and privilege
  change; idle and absolute expiry.
- **Authorization:** `requireAuth` / `requireRole` middleware; customer data always scoped by the
  session user; admin actions audited in `admin_activity_logs`.
- **CSRF:** SameSite cookies + `Origin`/`Referer` check on unsafe methods.
- **Rate limiting:** login, registration, password reset, coupon validation, checkout creation.
- **Payments:**
  - Verify `X-Bachs-Signature-V2` (HMAC-SHA256 over `timestamp.raw_body`) with constant-time
    comparison, accept any `v1=` (secret rotation), reject timestamps outside tolerance.
  - Read the raw body for the webhook route only, before JSON parsing.
  - Deduplicate by event id (`payment_events` unique key); process idempotently in a transaction.
  - Never trust redirect query strings or client-submitted amounts; totals are recomputed server side.
  - Use `Idempotency-Key` on Bachs `POST`s.
- **Uploads:** pre-signed URLs with content-type and size limits; images served from a separate
  CDN origin.
- **Dependencies:** lockfile committed; `pnpm audit` and Dependabot/Renovate in CI.
- **Data protection:** TLS everywhere, encrypted DB backups, minimal PII in logs, NDPR-aligned
  retention policy (to be defined with the business).

## Reporting

Report suspected vulnerabilities privately to the maintainers; do not open public issues.
