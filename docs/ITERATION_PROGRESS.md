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
