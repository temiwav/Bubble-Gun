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

## Implemented in Iteration 2

| Control                  | Where                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Password hashing         | Argon2id (m=19 MiB, t=2, p=1) in `modules/auth/auth.service.ts`                                                                             |
| Session tokens           | 256-bit opaque tokens; only SHA-256 hash stored in `sessions`; `httpOnly; SameSite=Lax; Secure` (prod) `br_session` cookie; 30-day expiry   |
| Session revocation       | Logout, password change and password reset revoke sessions; deactivated users are rejected                                                  |
| Timing-safe login        | Dummy Argon2 verify for unknown emails; uniform `UNAUTHORIZED` message                                                                      |
| Verification tokens      | Single-use, hashed (SHA-256) `verification_tokens` for email verification and password reset; neutral forgot-password responses             |
| Role-based authorization | `requireAuth` / `requireRole` (CUSTOMER < STAFF < ADMIN) enforced on the API — every `/admin/*` route, customer data scoped to session user |
| Rate limiting            | `express-rate-limit`: 600 req/min API-wide, 20 req/15 min on register/login/reset endpoints                                                 |
| Guest carts              | Opaque `br_guest` httpOnly cookie; cart data stays server-side; guest cart merges into the account on sign-in                               |
| Admin audit trail        | Every STAFF/ADMIN mutation writes `admin_activity_logs` (actor, action, entity, before/after metadata, IP, UA)                              |
| Upload validation        | Multer in-memory: JPEG/PNG/WebP only, ≤ 5 MB; storage keys are generated server-side and path-traversal checked in the local provider       |
| Server-side pricing      | Wholesale tiers and totals are always computed by the API; client-submitted prices are ignored                                              |

## Secrets

| Secret                 | Scope    | Notes                                                                     |
| ---------------------- | -------- | ------------------------------------------------------------------------- |
| `DATABASE_URL`         | API only | Use a least-privilege DB role in production.                              |
| `BACHS_SECRET_KEY`     | API only | Planned. `sk_sandbox_…` / `sk_live_…`. Never in the browser, logs or git. |
| `BACHS_WEBHOOK_SECRET` | API only | Planned. Per-endpoint signing secret; sandbox and live differ.            |
| Object-storage keys    | API only | Planned.                                                                  |

Only `VITE_*` variables are exposed to the browser bundle; never put secrets in them.

## Planned controls

- **CSRF hardening:** `Origin`/`Referer` check on unsafe methods in addition to SameSite cookies.
- **Session rotation:** rotate the session token on login and privilege change; idle expiry.
- **Email channel:** sign verification/reset links; provider integration.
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
