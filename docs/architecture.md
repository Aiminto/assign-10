# Architecture

Status: approved (G1, 2026-12-26) · amended 2026-12-29 (ADR-014: Next.js
storefront as a separate deployment) · Decisions: `docs/decisions/` (ADR-001..ADR-014)

## 1. Recommended shape: modular monolith

A **single deployable API application** with strict internal module
boundaries, one database (MongoDB, ADR-013), and a **separate Next.js
storefront** (ADR-014).

Why not the alternatives (ADR-001):

| Option                      | For                                                                          | Against                                                                                 | Verdict                                         |
| --------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Modular monolith            | One deploy, one transactional DB, trivial ops, fastest MVP, easy refactoring | Must enforce boundaries by discipline                                                   | **Chosen**                                      |
| Microservices               | Independent scaling/team autonomy                                            | Network boundaries, distributed transactions, 2–3× ops cost before product-market fit   | Rejected now; extraction points documented (§7) |
| Serverless functions        | Zero ops                                                                     | Cold starts, awkward multi-step checkout transactions, vendor lock-in                   | Rejected                                        |
| CMS/ecommerce off-the-shelf | Speed                                                                        | Six-category attribute model + marketplace sellers rarely fit; customization cost grows | Rejected (assumption — OQ-19)                   |

## 2. Module map

```
                    ┌───────────────────────────────┐
  Next.js store ──▶ │        API / HTTP layer       │  auth middleware, validation,
  (SSR, ADR-014)    │  (routes → DTO → module API)  │  error mapping, rate limits
                    └──────────────┬────────────────┘
                                   ▼
   ┌──────────┬──────────┬─────────┴───┬──────────┬──────────┬──────────┐
   │  auth    │ catalog  │   search    │  cart    │  orders  │  sellers │
   │ users,   │ categories│ index,     │ per-user │ checkout,│ profiles,│
   │ sessions │ products, │ query,     │ cart     │ state    │ their    │
   │ roles    │ attrs,    │ filters    │          │ machine  │ products │
   │          │ moderation│            │          │          │          │
   └────┬─────┴────┬─────┴─────┬──────┴────┬─────┴────┬─────┴────┬─────┘
        │          │           │           │          │          │
   ┌────▼──────────▼───────────▼───────────▼──────────▼──────────▼────┐
   │              shared kernel: money, ids, time, errors,            │
   │              audit, config, db (transactions), pagination        │
   └──────────────────────────────┬───────────────────────────────────┘
                                  ▼
                       MongoDB (system of record — ADR-013)
                                  │
                       object storage (images) ──▶ CDN (media only)
```

**Dependency rule**: modules depend only on the shared kernel and on each
other's _public interfaces_ (a small typed facade per module). No reaching
into another module's tables, services, or internals. Cross-cutting
transactions are coordinated by the caller (the HTTP layer or `orders`), never
by circular module calls.

| Module    | Owns                                                                       | Exposes                                        |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| `auth`    | users, credentials, sessions, roles                                        | identity resolution, `requireRole`             |
| `catalog` | categories, attribute definitions, products, attributes, media, moderation | product read model, product state transitions  |
| `search`  | query, filter, pagination over `active` products                           | `search(query, filters, page)`                 |
| `cart`    | carts and lines                                                            | cart read/write, stock pre-check               |
| `orders`  | orders, lines, idempotency, state machine, stock decrement/restore         | `placeOrder`, `transition`, stock reservation  |
| `sellers` | seller profiles, approval, seller-scoped views                             | seller authorization, seller dashboards        |
| `admin`   | user management, metrics, audit queries                                    | admin operations (delegates to owning modules) |

**Module ownership of build-brief terms** (scope itself is OQ-36/OQ-39 —
unchanged here; this table only says _where each concern lives_ if/when it
exists):

| Brief term                    | Approved home                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| authentication, authorization | `auth`                                                                                       |
| users, customer profiles      | `auth` (owns `users`; FR-AUTH-07..08)                                                        |
| products                      | `catalog`                                                                                    |
| categories                    | `catalog`                                                                                    |
| product variants              | `catalog` — **post-MVP**, OQ-22                                                              |
| inventory                     | `catalog` (stock field) + `orders` (decrement/restore in the checkout transaction)           |
| shopping cart                 | `cart`                                                                                       |
| checkout, orders              | `orders` (one module — checkout is the order-placement flow, not a separate bounded context) |
| admin dashboard               | `admin`                                                                                      |
| search                        | `search` (brief omitted it — FR-SEARCH-01..05)                                               |
| sellers                       | `sellers` (brief omitted it — FR-SELL-01..03)                                                |
| wishlist, coupons, reviews    | **post-MVP**, `product.md` §5 (OQ-36)                                                        |
| payments                      | **post-MVP**, ADR-009 — gate G6 (OQ-36)                                                      |

## 3. Data flow

**Browse → buy (happy path)**

1. Client `GET /api/v1/search?q=…&category=vehicles&limit=20&offset=0` →
   `search` queries only `active` products, returns page + total.
2. Client `GET /api/v1/products/{id}` → `catalog` returns core + typed
   attributes + media.
3. `POST /api/v1/cart/items` (cookie session) → `cart` validates active +
   stock, writes line.
4. `POST /api/v1/orders` with `Idempotency-Key` → HTTP layer opens **one DB
   transaction**: validate cart → re-check stock → insert order + snapshot
   lines → decrement stock → record idempotency key → commit → audit log.
   On unique-violation of the key, return the stored order (FR-ORD-02).
5. Seller `PATCH /api/v1/orders/{id}/status` → `orders` state machine
   validates transition → audit → 200.

**Write path for listings**: seller creates `draft` → edits freely →
`submit` → admin `approve`/`reject` → `active` appears in `search` index
(same transaction as the state change; no async sync in MVP — see §6).

## 4. Security boundaries

| Boundary        | Control                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Internet → API  | TLS only, HSTS, rate limits (NFR-SEC-08), 100 KB payload cap                                                                     |
| Session         | Server-side session row; cookie `HttpOnly/Secure/SameSite=Lax`; CSRF double-submit token on mutations (ADR-005)                  |
| Route → module  | Every route declares required role + ownership check; authorization is server-side and centralised in middleware + module guards |
| Module → module | Public interfaces only; a module cannot assume caller identity — it receives an explicit `actor` (user id, role)                 |
| App → DB        | Single least-privilege DB user; mongoose schemas + parameterized queries only; index/seed scripts run separately                 |
| Secrets         | Environment/secret manager, boot-time validation, never in repo or logs (NFR-SEC-06)                                             |
| Media           | Uploaded to object storage, served from a separate origin/CDN; server-side type/size validation; no HTML/JS uploads              |
| Audit           | Append-only table; only `admin` may read it; no update/delete path exists                                                        |

Trust levels: **guest < customer < seller < admin**. Everything not explicitly
granted is denied (fail closed).

## 5. Integrations

| Integration              | MVP                                | Notes                                         |
| ------------------------ | ---------------------------------- | --------------------------------------------- |
| MongoDB                  | yes                                | system of record (ADR-013)                    |
| Object storage + CDN     | yes                                | images only (ADR-007)                         |
| Email delivery           | **no / stub**                      | password reset & notifications need it; OQ-14 |
| Payment provider         | **no**                             | deliberately absent (ADR-009)                 |
| Shipping/carrier         | **no**                             | OQ-10                                         |
| Tax service              | **no**                             | OQ-08                                         |
| Search engine (external) | **no**                             | DB-native search for MVP (ADR-008)            |
| Analytics/trackers       | **no**                             | NFR-COMP-02                                   |
| Observability            | structured logs + metrics endpoint | traces optional post-MVP                      |

All future integrations are added **behind an existing module interface**
(e.g. a `PaymentPort` in `orders`), never as scattered direct calls.

## 6. Data flow & consistency notes

- **Single writer DB**: all writes go through MongoDB transactions (replica
  set, ADR-013); no dual writes in MVP.
- **Search consistency**: index = `active` products in the same DB, queried in
  the same request → strongly consistent, zero sync jobs. When volume outgrows
  this, swap the `search` module's implementation (ADR-008) without touching
  callers.
- **Media**: uploads go directly to object storage via a short-lived signed
  URL issued by the API; the DB stores metadata only.
- **Reads**: list endpoints use keyset-friendly indexed queries with
  `limit/offset`; N+1 access to attributes is avoided with a single join/fetch.
- **Cache**: none in MVP (no Redis). Add only when a measured hotspot exists
  (ADR-010) — sessions live in the DB so app instances stay stateless.

## 7. Scalability considerations

1. **Stateless app tier** → horizontal scaling behind a load balancer
   (NFR-SCAL-01); sticky sessions not required.
2. **Database first bottleneck**: index every filter/sort column (category,
   status, price, `seller_id`, attribute value columns); connection pooling;
   read replica only after measured need.
3. **Extraction points** (post-MVP, evidence-driven):
   - `search` → dedicated engine if query p95 or relevance demands it.
   - `media` upload/serving → already off-origin, may become a service.
   - `orders` → stays monolithic longest (transactional core).
4. **Vertical growth**: expected MVP scale (≤100k products, ≤500 rps reads)
   is well within one DB + 2–3 app replicas; no sharding design needed now.
5. **Background work**: no queue in MVP; any future async work (emails,
   reindex) gets a jobs table + worker inside the same repo before any
   message broker is introduced.

## 8. Repository layout (target, created only when code starts)

```
/ (repo root)
  AGENTS.md
  README.md
  docs/ …                      # this documentation
  app/                         # the modular monolith API (one deployable)
    src/modules/{auth,catalog,sellers,admin}/   # search/cart/orders from Phase 3/4
    src/shared/                 # config, db, logger, audit, migrate, errors,
                                # ids, pagination, password
    src/http/                  # app, server, middleware, validation, errors mapping
    tests/{unit,integration}/
  web/                         # Next.js (App Router) storefront — ADR-014,
                               # separate deployment; calls /api/v1, no domain logic
  ops/                         # docker, CI, deploy config (not created yet)
```

**Deployment shape (ADR-014)**: two deployables — `app/` (Express API) and
`web/` (Next.js) — plus MongoDB Atlas. Both web hosts must share one
registrable domain so the `SameSite=Lax` session cookie works (ADR-014 §4).
`web/` never touches the database and contains no business rules; all
validation, authorization, and money logic stay in `app/`.

Phases 1–2 (identity/access + catalog core) are implemented in this layout
(ADR-013); `search`, `cart` and `orders` modules appear only when their
roadmap phases start.
