# Marketplace — multi-category e-commerce platform

A modular-monolith REST API covering electronics, furniture, vehicles, books,
fashion and home appliances. Built with **Express 5 + TypeScript + MongoDB**
(see [`docs/decisions/ADR-013-express-mongodb.md`](docs/decisions/ADR-013-express-mongodb.md)).

> **Documentation is the source of truth.** Start with [`AGENTS.md`](AGENTS.md)
> (project rules and approval gates), then `docs/`.

## Status

| Phase | Scope                                                                       | State                  |
| ----- | --------------------------------------------------------------------------- | ---------------------- |
| 1     | Identity & access (auth, RBAC, sessions, admin users, seller onboarding)    | ✅ implemented, tested |
| 2     | Catalog core (categories, typed attributes, product lifecycle & moderation) | ✅ implemented, tested |
| 3     | Discovery (search, filters, media)                                          | ⏳ next slice          |
| 4     | Cart & orders                                                               | ⏳                     |

Gates G1 (docs) and G2 (stack + OQ-01..05) are closed; **G3–G6 remain open**
(see `AGENTS.md` §6). Payments, reviews and wishlist are post-MVP
(ADR-009, `docs/product.md` §5).

## Stack

- **Runtime**: Node.js ≥ 22, TypeScript (strict), ESM via `tsx`
- **HTTP**: Express 5 + helmet + express-rate-limit + cookie-parser (CSRF double-submit)
- **Database**: MongoDB via mongoose; multi-document writes run in transactions
  (tests use an in-memory **replica set** — `mongodb-memory-server`)
- **Validation**: zod at every boundary (422 RFC 9457 problem responses)
- **Logging**: pino with per-request `request_id` correlation
- **Tests**: vitest (unit + integration + authorization matrices)

## Getting started

```bash
npm install
cp .env.example .env          # then edit MONGODB_URI / SESSION_SECRET
npm run migrate               # applies the index baseline (idempotent)
npm run dev                   # http://localhost:3000
```

No local MongoDB? Any MongoDB ≥ 6 with replica-set semantics works; tests
never touch it — they spin up their own in-memory replica set.

### Environment (see `.env.example`)

| Variable                             | Purpose                                    |
| ------------------------------------ | ------------------------------------------ |
| `MONGODB_URI`                        | connection string (required in production) |
| `SESSION_SECRET`                     | ≥16 chars; sessions + CSRF                 |
| `SESSION_TTL_DAYS`                   | session lifetime (default 14)              |
| `COOKIE_SECURE`                      | `true` behind HTTPS                        |
| `RATE_LIMIT_*`, `LOGIN_RATE_LIMIT_*` | global and login throttles                 |
| `LOG_LEVEL`                          | pino level                                 |

Secrets live only in the environment — never in code or docs (AGENTS.md §3).

## Scripts

| Command           | What it does                                   |
| ----------------- | ---------------------------------------------- |
| `npm run dev`     | dev server with reload                         |
| `npm start`       | production-style boot (runs migrations + seed) |
| `npm run migrate` | idempotent schema baseline (indexes)           |
| `npm test`        | full vitest suite (96 tests)                   |
| `npm run lint`    | typecheck + eslint + prettier check            |
| `npm run format`  | prettier write                                 |

## API surface (v1)

All routes are prefixed `/api/v1`. Money is integer minor units, **EUR only**;
timestamps are ISO-8601 UTC; errors are RFC 9457 problem+JSON with stable
machine-readable codes — the full contract lives in [`docs/api.md`](docs/api.md).

```
GET    /api/v1/health                    liveness + readiness
GET    /api/v1/categories                seeded categories + typed attributes
GET    /api/v1/products                  public listing (active, approved sellers)
GET    /api/v1/products/{id}             detail; 404 for hidden products
POST   /api/v1/products                  approved seller → draft
POST   /api/v1/products/{id}/submit      draft → pending_review
POST   /api/v1/products/{id}/approve     admin: pending_review → active
POST   /api/v1/products/{id}/reject      admin: → draft with reason ≥10 chars
…      (deactivate / archive / restore / DELETE — see docs/api.md §3.5)
POST   /api/v1/auth/register|login|logout, GET /session, …
POST   /api/v1/seller/profile            seller onboarding (pending → approved)
GET    /api/v1/admin/users, /admin/audit-logs
```

## Layout

```
app/src/modules/<feature>/   feature.<layer>.ts  (routes, controller, service,
                                                  model, validation, types)
app/src/shared/              config, db, logger, audit, migrate, errors, ids,
                             pagination, password
app/src/http/                app, server, middleware, validation, rate-limit
app/tests/{unit,integration} one file per feature/behaviour
docs/                        product, requirements, domain, architecture, api,
                             database-design, testing, roadmap, decisions (ADRs),
                             open-questions, user-stories
```

Modules expose a public interface only (`modules/<feature>/index.ts`);
cross-module calls never reach into another module's internals
(`docs/architecture.md` §2).

## Testing

```bash
npm test                 # unit + integration + authz + validation
```

Each integration file boots its own app over an in-memory MongoDB replica
set, so suites stay isolated and run in parallel forks. Coverage floors and
the testing strategy are documented in `docs/testing.md`.

## Key decisions

| ADR                                                    | Decision                                |
| ------------------------------------------------------ | --------------------------------------- |
| [ADR-013](docs/decisions/ADR-013-express-mongodb.md)   | Express 5 + MongoDB (current stack)     |
| [ADR-014](docs/decisions/ADR-014-nextjs-storefront.md) | Next.js storefront, separate deployment |
| [ADR-009](docs/decisions/)                             | no payments/reviews/wishlist in the MVP |
| [ADR-008](docs/decisions/)                             | MongoDB `$text` search (Phase 3)        |

Open questions and owner decisions are tracked in `docs/open-questions.md`.
