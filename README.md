# BubbleRush

**Wholesale Prices. Unlimited Fun.**

Wholesale-focused e-commerce platform for bubble guns, bubble blasters, bubble machines and party
products, for individual customers and bulk buyers, priced in Naira (₦).

> **Status:** Iterations 1–6 complete — storefront, checkout, Bachs payments, COD,
> order fulfilment, the full admin/business-management system, Google OAuth, Resend
> transactional email, admin-managed integrations with encrypted credentials, and
> centralized store settings are live. See
> [docs/ITERATION_PROGRESS.md](docs/ITERATION_PROGRESS.md).

## Stack

| Layer    | Technology                                                                   |
| -------- | ---------------------------------------------------------------------------- |
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 3, React Router, TanStack Query   |
| Backend  | Node.js 22, Express 4, TypeScript, Zod, Pino, Argon2id sessions              |
| Database | PostgreSQL, Prisma 6                                                         |
| Payments | Bachs + pay-on-delivery ([docs/PAYMENT_INTEGRATION.md](docs/PAYMENT_INTEGRATION.md)) |
| Email    | Resend (branded templates, delivery logging)                              |
| Auth     | Email/password (Argon2id sessions) + Google OAuth                          |
| Tooling  | pnpm workspaces, ESLint 9, Prettier 3, Vitest, GitHub Actions                |

## Repository layout

```text
.
├── apps/
│   ├── api/                 Express API (Prisma schema + migrations in prisma/)
│   └── web/                 React SPA
├── packages/
│   └── shared/              Shared constants, types, Zod schemas, Naira formatting
├── docs/                    Technical documentation
├── docker-compose.yml       Local PostgreSQL
└── .github/workflows/ci.yml CI: validate, lint, format, typecheck, test, build
```

## Getting started

Prerequisites: Node.js ≥ 22.9, pnpm 9, PostgreSQL 14+ (or Docker).

```bash
pnpm install
docker compose up -d                       # local PostgreSQL (or use your own)
cp apps/api/.env.example apps/api/.env     # adjust DATABASE_URL if needed
pnpm db:deploy                             # apply migrations
pnpm --filter @bubblerush/api db:seed      # admin user + demo catalogue (optional)
pnpm dev                                   # API http://localhost:4000, web http://localhost:5173
```

Seeded admin sign-in: `admin@bubblerush.test` / `Admin123!` (change before any real deployment).

Check the API: `curl http://localhost:4000/api/v1/health` and
`curl http://localhost:4000/api/v1/health/ready`.

## Scripts (root)

| Script                                   | Description                                 |
| ---------------------------------------- | ------------------------------------------- |
| `pnpm dev`                               | Build shared, run API and web in watch mode |
| `pnpm dev:api` / `pnpm dev:web`          | Run one app                                 |
| `pnpm build`                             | Build all packages                          |
| `pnpm typecheck`                         | TypeScript checks across the workspace      |
| `pnpm test`                              | Vitest across the workspace                 |
| `pnpm lint`                              | ESLint                                      |
| `pnpm format` / `pnpm format:check`      | Prettier                                    |
| `pnpm db:validate`                       | Validate the Prisma schema                  |
| `pnpm db:generate`                       | Generate the Prisma client                  |
| `pnpm db:migrate`                        | Create/apply a migration in development     |
| `pnpm db:deploy`                         | Apply migrations (CI/production)            |
| `pnpm db:studio`                         | Prisma Studio                               |
| `pnpm --filter @bubblerush/api db:seed`  | Seed admin user + demo catalogue            |
| `pnpm --filter @bubblerush/web test:e2e` | Playwright browser tests (needs API + DB)   |

## Documentation

- [Project overview](docs/PROJECT_OVERVIEW.md)
- [Requirements](docs/REQUIREMENTS.md)
- [System architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [API documentation](docs/API_DOCUMENTATION.md)
- [Payment integration (Bachs)](docs/PAYMENT_INTEGRATION.md)
- [Security](docs/SECURITY.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Iteration progress](docs/ITERATION_PROGRESS.md)
