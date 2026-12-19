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

| Secret                    | Scope    | Notes                                                                                              |
| ------------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | API only | Use a least-privilege DB role in production.                                                       |
| `SECRETS_ENCRYPTION_KEY`  | API only | Master key for the `integration_secrets` table (SHA-256 → AES-256-GCM). Rotate = re-encrypt all.   |
| `BACHS_SECRET_KEY`        | API only | Env fallback; primary store is the encrypted `integration_secrets` row (`apiKey.sandbox`/`live`).  |
| `BACHS_WEBHOOK_SECRET`    | API only | Same — `webhookSecret.sandbox`/`live` slots.                                                       |
| `RESEND_API_KEY`          | API only | Stored encrypted via admin → Integrations (`apiKey` slot). Never in the browser, logs or git.     |
| Supabase service-role key | API only | `serviceRoleKey` slot — encrypted; the anon key also lives in secrets (it is public by design but kept consistent). |
| Google client ID          | Config   | Non-secret — stored in `integration_configs.config`. The client secret never leaves Google Cloud.  |
| Object-storage keys       | API only | Planned.                                                                                           |

**Encrypted secrets store (Iteration 6):** integration credentials are written through
`PUT /admin/integrations/:provider/secrets` (ADMIN only, audit-logged), stored as
`{ ciphertext, iv, authTag }` AES-256-GCM in `integration_secrets` and **never returned** —
the API only exposes `secrets: { slot: true }` configured flags. Runtime code decrypts on demand
(email sends, checkout, webhook verification). Setting a slot to `""` clears it.

Only `VITE_*` variables are exposed to the browser bundle; never put secrets in them.

## Implemented in Iterations 3–6

| Control                | Where                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Webhook verification   | `X-Bachs-Signature-V2` (HMAC-SHA256 over `timestamp.raw_body`), constant-time compare, `v1=` secret rotation, 300 s timestamp tolerance, raw body before JSON parsing, event dedupe            |
| Server-side totals     | All checkout amounts/fees recomputed server-side; client prices/amounts ignored                                                                                                               |
| CSRF                   | `Origin`/`Referer` check on unsafe methods (`middleware/csrf.ts`) in addition to `SameSite=Lax` cookies                                                                                        |
| Encrypted secrets      | `integration_secrets` — AES-256-GCM (`ciphertext`+`iv`+`authTag`), key derived from `SECRETS_ENCRYPTION_KEY`; values never returned by the API; writes audit-logged (`lib/secrets.ts`)         |
| Google OAuth           | `POST /auth/oauth/google` verifies the GIS ID token server-side; linked via `google_id`/email; role always `CUSTOMER`; `password_hash` nullable — login falls back to a dummy hash             |
| Transactional email    | Resend provider with branded templates; every send logged in `email_deliveries`; failures recorded, never block checkout; credentials from the encrypted store                                 |
| Secrets via admin UI   | `PUT /admin/integrations/:provider/secrets` — write-only slots, configured flags only; ADMIN role required                                                                                    |
| Privilege isolation    | Public registration and OAuth create `CUSTOMER` only; staff/admin roles provisioned by an existing ADMIN via `/admin/staff`; customers cannot change their own role                             |

## Planned controls

- **Session rotation:** rotate the session token on login and privilege change; idle expiry.
- **Uploads:** pre-signed URLs with content-type and size limits; images served from a separate
  CDN origin.
- **Dependencies:** lockfile committed; `pnpm audit` and Dependabot/Renovate in CI.
- **Data protection:** TLS everywhere, encrypted DB backups, minimal PII in logs, NDPR-aligned
  retention policy (to be defined with the business).

## Reporting

Report suspected vulnerabilities privately to the maintainers; do not open public issues.
