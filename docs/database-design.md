# Database Design — MongoDB (mongoose)

Status: **G3 signed 2026-12-29** (owner + reviewer, solo repository —
OQ-40 answered: snapshot + single default) · Created 2026-12-29 (build
brief Phase 3) · Source of truth for _what exists_: the mongoose models in
`app/src/modules/*/[feature].model.ts` and `app/src/shared/audit.ts`.
Companion: `docs/domain.md` (entities), ADR-013 (engine + transactions),
ADR-006 (money), ADR-002 (attributes).

> **Scope note**: §1–§3 document the **implemented** baseline (Phases 1–2,
> green under `npm test`). §4–§6 design the **planned** collections
> (addresses, cart, orders) from the approved domain model — they are not
> implemented yet and must not be created until their roadmap phase.
> Open design gaps are flagged inline (OQ-40 resolved 2026-12-29; G3
> signed the same day).

## 1. Conventions (all collections)

| Rule        | Detail                                                                                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary key | `_id: string` — application-generated sortable id (`shared/ids.ts`), not ObjectId; keeps ids opaque in URLs and uniform across modules                                                         |
| Timestamps  | `created_at` / `updated_at` via mongoose `timestamps`; API serializes ISO-8601 `Z` (NFR-DATA-02)                                                                                               |
| Money       | integer minor units + `currency` (`price_minor`, `total_minor`) — never floats (ADR-006, NFR-DATA-01); MVP currency is `EUR` (OQ-07)                                                           |
| Deletes     | soft delete via `deleted_at` where history matters (products); `audit_logs` is append-only with pre-hook guards; no cascade deletes — integrity by service-layer checks (NFR-DATA-03, ADR-013) |
| References  | plain string ids, **no** populate/joins at read time; each read path fetches what it needs explicitly (access patterns, §3.2)                                                                  |
| Indexes     | declared on the model; `npm run migrate` / boot runs `syncIndexes()` idempotently (ADR-013 — replaces forward-only SQL migrations, NFR-DATA-04 intent)                                         |
| Uniqueness  | DB unique indexes are the **concurrency guard** behind service-level duplicate checks (check-then-write alone is not trusted)                                                                  |
| Validation  | mongoose schema enums/required + zod at the HTTP boundary (NFR-SEC-04); schema validation is a backstop, not the only gate                                                                     |

## 2. Implemented collections (Phases 1–2)

### 2.1 `users` — `auth` module

| Field           | Type                         | Notes                                                                                                                  |
| --------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `_id`           | string                       | PK                                                                                                                     |
| `email`         | string, **unique**           | stored lowercased; case-insensitive uniqueness by normalization before every write/query (FR-AUTH-01)                  |
| `password_hash` | string                       | scrypt (memory-hard KDF, argon2id class; Node `crypto`, no extra dependency) + per-password salt (ADR-005, FR-AUTH-06) |
| `name`          | string                       | 1–100 chars (api.md §3.1)                                                                                              |
| `role`          | enum `customer` \| `admin`   | single role per user (OQ-17); seller = separate profile, not a role                                                    |
| `status`        | enum `active` \| `suspended` | suspension invalidates sessions (FR-ADMIN-01)                                                                          |

Indexes: `{email: 1}` unique.

### 2.2 `sessions` — `auth` module

| Field                                      | Type   | Notes                                                                                                         |
| ------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------- |
| `_id`                                      | string | **HMAC-SHA256 digest of the opaque cookie token** — a stolen DB read cannot be replayed as a cookie (ADR-005) |
| `user_id`                                  | string | → `users._id`                                                                                                 |
| `created_at`, `last_seen_at`, `expires_at` | Date   | expiry enforced on read (FR-AUTH-04); 14-day idle TTL                                                         |

Indexes: `{user_id: 1}` (logout-all / suspension path), `{expires_at: 1}`
(cleanup). Sessions live in the DB → app tier stays stateless (NFR-SCAL-01).

### 2.3 `categories` — `catalog` module

`slug` (unique, public identifier), `name`, `sort_order`, `status`
(`active`/`inactive` — recorded assumption, OQ-29).
Indexes: `{slug: 1}` unique, `{sort_order: 1}`.

### 2.4 `attribute_definitions` — `catalog` module

`category_id`, `key`, `label`, `data_type` (enum `text|number|boolean|enum`),
`unit?`, `is_required`, `is_filterable`, `enum_values?`, `sort_order`.
Attributes are **data, not schema** (ADR-002, FR-ADMIN-02).
Indexes: `{category_id: 1, key: 1}` **unique** (one key per category),
`{category_id: 1, sort_order: 1}`.
Known gap: length/uniqueness constraints (VIN 17, ISBN 13) not
representable — OQ-32.

### 2.5 `products` — `catalog` module

Core per FR-CAT-06: `title`, `description`, `condition`, `price_minor`,
`currency`, `stock_available`, `images[]`, plus marketplace/lifecycle:
`seller_id` (nullable = first-party), `category_id`, `status`
(`draft|pending_review|active|inactive|archived`), `moderation_history[]`
(embedded, `_id:false`), `archived_at`, `deleted_at`.

Indexes:

| Index                                               | Serves                                               |
| --------------------------------------------------- | ---------------------------------------------------- |
| `{status: 1, deleted_at: 1, created_at: -1}`        | public listing (active + not-deleted, recency)       |
| `{seller_id: 1, status: 1, created_at: -1}`         | seller queue / per-seller pages (FR-SELL-01)         |
| `{category_id: 1, status: 1, created_at: -1}`       | category browsing (Phase 3 filters)                  |
| `{price_minor: 1}`                                  | price-range filters (Phase 3)                        |
| `{title: 'text', description: 'text'}` weighted 2:1 | `$text` search (ADR-008, name `product_text_search`) |

### 2.6 `product_attributes` — `catalog` module

One row per (product, definition): `value_text|value_number|value_boolean|value_enum`
— exactly one set, matching `data_type` (typed columns, not a generic
`value` field: enables numeric range filters, FR-SEARCH-03).

Indexes: `{product_id: 1}`; `{product_id: 1, attribute_definition_id: 1}`
**unique** (no duplicate value per definition — NFR-DATA-03 guard);
`{attribute_definition_id: 1, value_text: 1}` and
`{attribute_definition_id: 1, value_number: 1}` (filter resolution).

Lifecycle: rows are **deleted and rewritten in the same transaction** when
a product's category changes (FR-CAT-05) — never orphans.

### 2.7 `seller_profiles` — `sellers` module

`user_id` (**unique** — one profile per user; the index is the duplicate
guard), `shop_name`, `status` (`pending|approved|suspended`),
`approved_by`, `approved_at`.
Indexes: `{user_id: 1}` unique, `{status: 1, created_at: -1}`
(approval queue).

### 2.8 `audit_logs` — `shared/audit.ts`

`actor_user_id?`, `action`, `target_type`, `target_id`, `request_id`,
`payload_json` (stringified — never secrets/passwords), `created_at` only
(`updatedAt: false`). Append-only: pre-hooks on update/delete **throw**
(FR-ADMIN-03, NFR-SEC-09).
Indexes: `{actor_user_id: 1, created_at: -1}`, `{action: 1, created_at: -1}`,
`{target_type: 1, target_id: 1}`.

## 3. Relationships & access patterns

### 3.1 Relationship map (implemented portion)

```
users 1 ── * sessions
users 1 ── 0..1 seller_profiles (unique user_id)
users 1 ── * audit_logs (as actor)
categories 1 ── * attribute_definitions
categories 1 ── * products
products 1 ── * product_attributes * ── 1 attribute_definitions
products * ── 0..1 seller_profiles (seller_id, nullable)
```

No FKs exist (ADR-013): every service read **tolerates a dangling
reference** (e.g. product with a missing seller renders as first-party /
is hidden per OQ-16), and write paths validate references inside the
module that owns them.

### 3.2 Hot read paths → index mapping

| Access pattern (FR)               | Query shape                                                              | Index                                                   |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| Public product list (FR-PROD-03)  | `status=active`, `deleted_at=null`, sort `created_at` desc, limit/offset | products `{status, deleted_at, created_at}`             |
| Category browse (FR-SEARCH-02)    | `category_id` + `status`                                                 | products `{category_id, status, created_at}`            |
| Text search (FR-SEARCH-01)        | `$text` with weights                                                     | products text index                                     |
| Seller dashboard (FR-SELL-01)     | `seller_id` + `status`                                                   | products `{seller_id, status, created_at}`              |
| Auth on every request             | session `_id` lookup (digest)                                            | sessions `_id` (PK)                                     |
| Login rate limiting / cleanup     | `expires_at`                                                             | sessions `{expires_at}`                                 |
| Admin audit queries (FR-ADMIN-03) | actor/action/target + time                                               | audit_logs three indexes                                |
| Attribute filter (FR-SEARCH-03)   | definition + typed value                                                 | product_attributes `{attribute_definition_id, value_*}` |

Pagination is `limit`/`offset` with `total` (FR-SEARCH-04); list endpoints
sort on an indexed suffix so pages stay stable.

## 4. Planned collections (not yet implemented)

Design per `docs/domain.md` §2–§3; each lands with its roadmap phase and
extends this doc in the same change (AGENTS rule 9).

### 4.1 `addresses` — with cart/orders slice (Phase 4; FR-ADDR-01..04)

`user_id`, `line1`, `line2?`, `city`, `region?`, `postal_code`, `country`
(ISO-3166 alpha-2), `is_default`, timestamps.
Indexes: `{user_id: 1}`; **`{user_id: 1, is_default: 1}` partial unique**
(`is_default: true` only) — enforces one default per user atomically
(FR-ADDR-03, OQ-40 option 2a — decided 2026-12-29).
Ownership: every address read/write filters `user_id` = session user
(no cross-user enumeration; FR-ADDR-01).

### 4.2 `carts` + `cart_lines` — Phase 4 (FR-CART-01..04)

`carts`: `user_id` (**unique** — one server-side cart per user, OQ-11
guest carts do not exist), `updated_at`.
`cart_lines`: `cart_id`, `product_id`, `quantity` (int ≥ 1), timestamps;
**unique `{cart_id: 1, product_id: 1}`** (adding twice increments quantity
instead of duplicating a line), `{cart_id: 1}`.
Stock is **not** decremented at add time — re-checked at add and again at
checkout (FR-CART-02 → `409 STOCK_EXCEEDED`).

### 4.3 `orders` + `order_lines` — Phase 4 (FR-ORD-01..09)

`orders`: `buyer_id`, `status` (state machine, ADR-012), `currency`,
`total_minor`, `idempotency_key` (**unique** — replay guard, FR-ORD-02),
`placed_at`, `updated_at`, plus the shipping-address decision (**OQ-40
option 1a**, decided 2026-12-29 → **FR-ORD-09**): an embedded immutable
`address_snapshot` sub-document (`line1…country`) so later address
edits/deletions cannot alter a placed order (same principle as line
snapshots).
Indexes: `{buyer_id: 1, placed_at: -1}` (order history, FR-ORD-05),
`{idempotency_key: 1}` unique, `{status: 1, placed_at: -1}` (admin views).

`order_lines`: `order_id`, `product_id` (**nullable** — product may be
hard-gone; FR-PROD-06 keeps history readable), `seller_id` (product owner
_at time of sale_), `title_snapshot`, `unit_price_minor`, `quantity`,
`currency` — **immutable after insert**; totals are computed server-side
from these rows, never from client input (FR-ORD-01/03, "never trust
client-provided prices").
Indexes: `{order_id: 1}`, `{seller_id: 1, created_at: -1}`
(seller order views, FR-ORD-05).

**Write path (all in one transaction — replica set required, ADR-013)**:
validate cart → re-check stock → insert order + lines → decrement
`products.stock_available` → record idempotency key → commit → audit.
Concurrent last-unit checkout: exactly one commit wins; the loser gets
`409` (FR-ORD-07). Stock decrement uses a conditional update
(`stock_available: {$gte: qty}`) _inside_ the transaction so oversell is
impossible even without the transaction; the transaction additionally
bundles the order documents.

### 4.4 Deferred collections (explicitly out of MVP)

`media` (ADR-007 signed-URL upload — provider unresolved, OQ-28),
`payments` (ADR-009 — G6), `reviews`, `wishlists`, `coupons`,
`product_variants` (OQ-22) — none may be created before their owning
decision closes (OQ-36).

## 5. Embedding vs referencing decisions

| Data                          | Choice                                   | Why                                                                                  |
| ----------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------ |
| Moderation history on product | **embed** (`moderation_history[]`)       | read with the product, written only by moderation, bounded size (≤ lifecycle events) |
| Attribute values              | **reference** (own collection)           | unbounded per category, must be queried/filtered across products (indexes §2.6)      |
| Session → user                | **reference**                            | sessions are numerous, short-lived, cleaned by TTL index                             |
| Cart lines                    | **reference** (own collection)           | quantity updates per line; unique `{cart, product}` guard                            |
| Order → lines                 | **reference**                            | lines are the immutable snapshot set; queried per order and per seller               |
| Order → address               | **embed snapshot** (OQ-40 1a)            | fulfillment must survive address edits — a reference would drift                     |
| Seller approval trail         | **fields on profile** (`approved_by/at`) | bounded (one approval event), read with the profile                                  |
| Audit payload                 | **embed as `payload_json` string**       | append-only, read only through admin queries, avoids a second collection             |

Rule of thumb applied: **embed** when the child is bounded, written and
read with the parent, and never queried independently; **reference** when
unbounded, independently queried, or needing its own lifecycle/indexes.

## 6. Consistency & operations

- **Transactions**: multi-document writes (checkout, category-change
  attribute rewrite) run in `session.withTransaction`; production must be a
  **replica set** (Atlas) — standalone `mongod` is unsupported (ADR-013).
  Tests use `mongodb-memory-server` single-node replica set.
- **Idempotency**: unique indexes (`idempotency_key`, `user_id` on carts,
  `{cart_id, product_id}`) turn duplicate submissions into stored-result
  replays, not errors or double-writes (FR-ORD-02).
- **Index discipline**: every filter/sort column in §3.2 is indexed
  (NFR-PERF-04); new list endpoints must name their index in this doc
  before merge. `syncIndexes()` at boot keeps model and DB aligned;
  index changes are reviewed like migrations (no manual `mongosh` edits).
- **Backup**: Atlas point-in-time recovery must meet RPO ≤ 15 min /
  RTO ≤ 60 min (NFR-SCAL-03) — verified in Phase 6 drill, provider
  selected under OQ-20.
- **Secrets**: connection string only via `MONGODB_URI` env (NFR-SEC-06);
  never in code, logs, or docs.

## 7. G3 checklist (schema baseline sign-off)

- [x] All implemented collections documented (§2) and match the models
- [x] Indexes declared for every documented access path (§3.2)
- [x] Money/timestamps/id conventions recorded (§1)
- [x] Planned collections designed from approved docs only (§4)
- [x] **OQ-40 resolved** (address snapshot + default uniqueness) — §4.1/4.3
      now record the decided options (2026-12-29)
- [x] Owner + reviewer sign-off (AGENTS §6, G3) — **signed 2026-12-29**,
      owner acting as reviewer (solo repository)
