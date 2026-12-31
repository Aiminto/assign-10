# API Specification — v1

Status: approved (G1, 2026-12-26) · Contract freeze at **G4** (before Phase 4).
Style: REST + JSON, resource-oriented. Base path `/api/v1`.
Decisions: ADR-011 (REST/JSON), `docs/decisions/ADR-005-authentication.md`.

## 1. Conventions

### 1.1 Transport & auth

- HTTPS only; JSON request/response bodies (`Content-Type: application/json`),
  except media upload.
- Authentication: session cookie (name: `sid`), `HttpOnly; Secure; SameSite=Lax`
  plus a CSRF token in the `X-CSRF-Token` header for all mutations.
  Token flow: `GET /auth/csrf` sets a readable `csrf` cookie; every mutating
  request must echo it in the header (double-submit, ADR-005). Missing or
  mismatched → `403 CSRF_INVALID`, authenticated or not.
- Roles: `guest` → `customer` → `admin`. A **seller** is not a role: it is a
  `customer` with an approved `SellerProfile` (OQ-17). Ownership checks are
  always applied on top of role.
- Operational probes (no auth): `GET /healthz` (liveness), `GET /readyz`
  (readiness; `503` when the database is unreachable).
- Cross-origin (CORS): the API serves the separately deployed storefront
  (ADR-014). Only origins in the `WEB_ORIGINS` allow-list (comma-separated,
  validated at boot, **required in production**) receive CORS headers; the
  request's origin is echoed with `Access-Control-Allow-Credentials: true`
  and `Vary: Origin`. Preflights (`OPTIONS` with
  `Access-Control-Request-Method`) are answered `204` — allowed origins get
  the allow-lists (`content-type`, `x-csrf-token`, `x-request-id`), unknown
  origins get an empty response; all other responses are left untouched so
  the browser enforces the block. CORS does **not** make cookies work
  cross-site: `web/` and the API must still share one registrable domain
  (ADR-014 §4).

### 1.2 Pagination, filtering, sorting

- Query params: `limit` (default 20, max 100), `offset` (default 0).
- Response envelope for lists:

```json
{ "data": [ … ], "page": { "limit": 20, "offset": 0, "total": 137, "has_more": true } }
```

- `total` is exact for MVP (≤100k rows with indexed filters).
- Filters are explicit query params (`category=vehicles`, `min_price=1000`,
  `max_price=20000`, `year_min=2018`); attribute filters use
  `attr_<key>=<value>` (e.g. `attr_fuel_type=electric`). Multiple filters AND
  together. Unknown filter keys → `400 UNKNOWN_FILTER`.
- Sorting: `sort` ∈ documented allow-list (`price_asc`, `price_desc`,
  `created_desc`, `relevance`); default `relevance` for search, `created_desc`
  otherwise. Invalid → `400 INVALID_SORT`.
- Text search: `q` (max 200 chars, case-insensitive).

### 1.3 Timestamps & money

- Timestamps: ISO-8601 UTC with `Z` (NFR-DATA-02).
- Money: `{ "amount_minor": 199900, "currency": "EUR" }` — integer minor
  units (NFR-DATA-01). Single currency in the MVP: `EUR` only (OQ-07,
  resolved 2026-12-27); any other value → `422`.

### 1.4 Idempotency

- `POST /orders` requires header `Idempotency-Key` (UUID, ≤64 chars).
  Replay within 24 h returns the original order with `200`; first call `201`.

### 1.5 Rate limiting

- 60 req/min/user, 10 login attempts/15 min per account+IP.
  Exceeded → `429` with `Retry-After` (NFR-SEC-08).

## 2. Error convention (RFC 9457)

All non-2xx responses use `application/problem+json`:

```json
{
  "type": "https://api.example/errors/validation",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "Human-readable summary.",
  "request_id": "01J…",
  "errors": [
    { "field": "email", "code": "INVALID_EMAIL", "message": "Must be a valid email." }
  ]
}
```

| HTTP | `code`                                                                                                                       | When                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 400  | `INVALID_JSON`, `UNKNOWN_FILTER`, `INVALID_SORT`                                                                             | malformed request                      |
| 401  | `AUTH_REQUIRED`, `INVALID_CREDENTIALS`, `SESSION_EXPIRED`                                                                    | not authenticated                      |
| 403  | `FORBIDDEN`, `CSRF_INVALID`, `SELLER_NOT_APPROVED`, `SUSPENDED`                                                              | authenticated but not allowed          |
| 404  | `NOT_FOUND`                                                                                                                  | missing or not visible to this actor   |
| 409  | `EMAIL_TAKEN`, `STOCK_EXCEEDED`, `IDEMPOTENCY_CONFLICT`, `STATE_CONFLICT`, `PRODUCT_HAS_ORDERS`                              | conflicting state                      |
| 413  | `PAYLOAD_TOO_LARGE`                                                                                                          | >100 KB or >50 attributes              |
| 415  | `UNSUPPORTED_MEDIA_TYPE`                                                                                                     | bad upload type                        |
| 422  | `VALIDATION_FAILED`, `MISSING_REQUIRED_ATTRIBUTE`, `ATTRIBUTE_TYPE_MISMATCH`, `ILLEGAL_STATE_TRANSITION`, `REASON_TOO_SHORT` | semantically invalid                   |
| 429  | `RATE_LIMITED`                                                                                                               | throttling                             |
| 500  | `INTERNAL_ERROR`                                                                                                             | unexpected; only `request_id` returned |

Rules: never leak stack traces/SQL (NFR-SEC-05); `404` is used instead of
`403` when visibility itself must be hidden; all errors carry `request_id`.

## 3. Resources & operations

Legend: **R**oles required beyond guest: C=customer, S=seller, A=admin.
"Scope" = ownership rule.

### 3.1 Auth & identity

| Method | Path             | Role  | Notes                                                                         |
| ------ | ---------------- | ----- | ----------------------------------------------------------------------------- |
| GET    | `/auth/csrf`     | guest | → `{ "csrf_token": … }`, sets the `csrf` cookie; required before any mutation |
| POST   | `/auth/register` | guest | body: `email`, `password`, `name`. → `201` + session. Rate-limited.           |
| POST   | `/auth/login`    | guest | body: `email`, `password`. → `200` + session. Uniform 401 (FR-AUTH-02).       |
| POST   | `/auth/logout`   | C/S/A | invalidates session → `204`                                                   |
| GET    | `/auth/me`       | C/S/A | → current user + role + seller status                                         |

Password reset in the MVP is **admin-assisted** (OQ-14: no email delivery):
an admin sets a new password via `PATCH /users/{id}` (`new_password`), which
invalidates all target sessions. The `/auth/password-reset/*` endpoints are
deferred until email delivery is approved.

Validation: `email` RFC-5322 ≤254 chars, unique, case-insensitive;
`password` ≥12 chars, ≥3 classes (FR-AUTH-01); `name` 1–100 chars.

### 3.2 Users (self & admin)

| Method | Path                                             | Role  | Notes                                                                                                                                                                                            |
| ------ | ------------------------------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/users/me`                                      | C/S/A | profile + `seller_status`                                                                                                                                                                        |
| PATCH  | `/users/me`                                      | C/S/A | `name`, `password` (`current_password` required for a change; other sessions revoked)                                                                                                            |
| GET    | `/users`                                         | A     | list: `q`, `role`, `status`, pagination                                                                                                                                                          |
| GET    | `/users/{id}`                                    | A     | detail                                                                                                                                                                                           |
| PATCH  | `/users/{id}`                                    | A     | `role`, `status` (`active`/`suspended`), `new_password` (admin reset, OQ-14); suspension invalidates sessions (FR-ADMIN-01); an admin cannot change their own role/status → `409 STATE_CONFLICT` |
| GET    | `/users/me/addresses`, `POST`, `PATCH`, `DELETE` | C/S/A | shipping addresses; `country` ISO-3166                                                                                                                                                           |

### 3.3 Seller profile

| Method | Path              | Role  | Notes                                                                                                                          |
| ------ | ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/seller/profile` | C     | apply: `shop_name` → status `pending`; one profile per user → `409 STATE_CONFLICT`                                             |
| GET    | `/seller/profile` | C/S/A | own profile + status (404 when none)                                                                                           |
| GET    | `/sellers/{id}`   | guest | public: only `approved` sellers resolve, else `404`                                                                            |
| GET    | `/sellers`        | A     | approval queue: filter `status`, pagination                                                                                    |
| PATCH  | `/sellers/{id}`   | A     | body `status`; legal transitions only (`pending`⇄ `approved`/`suspended`, no self-transition) → `422 ILLEGAL_STATE_TRANSITION` |

### 3.4 Categories & attributes

| Method | Path                          | Role  | Notes                                                                                |
| ------ | ----------------------------- | ----- | ------------------------------------------------------------------------------------ |
| GET    | `/categories`                 | guest | ordered tree (flat, 6 items) + attribute definitions                                 |
| GET    | `/categories/{slug}`          | guest | one category + its attribute definitions                                             |
| POST   | `/categories`                 | A     | `slug`, `name`, `sort_order`                                                         |
| PATCH  | `/categories/{id}`            | A     | rename/reorder/status                                                                |
| POST   | `/categories/{id}/attributes` | A     | `key`, `label`, `data_type`, `unit?`, `is_required`, `is_filterable`, `enum_values?` |
| PATCH  | `/attributes/{id}`            | A     | same fields; changing `data_type` requires empty product set for that attribute      |

Validation: `slug` `^[a-z][a-z0-9_-]{2,40}$` unique (relaxed per OQ-33,
resolved 2026-12-27, so the seeded `home_appliances` slug is valid); `key`
`^[a-z][a-z0-9_]{1,40}$` unique per category; `enum_values` ≥2 when
`data_type=enum`.

### 3.5 Products

| Method | Path                        | Role             | Scope                                                     | Notes                                                                                                                      |
| ------ | --------------------------- | ---------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/products`                 | guest            | active only                                               | filters: `category`, `min_price`, `max_price`, `seller_id`, `status`, `sort` (see below)                                   |
| GET    | `/products/{id}`            | guest / S / A    | guest: `active` only, else `404` · owner/admin: any state | core + attributes (+ moderation history for owner/admin)                                                                   |
| POST   | `/products`                 | S (approved) / A | own / any                                                 | body: `category_slug`, core, `attributes[]` → `draft`                                                                      |
| PATCH  | `/products/{id}`            | S/A              | own                                                       | core + attributes; revalidates on category change (FR-CAT-05); editing an `inactive` product returns it to `draft` (OQ-30) |
| POST   | `/products/{id}/submit`     | S/A              | own                                                       | `draft` → `pending_review`                                                                                                 |
| POST   | `/products/{id}/approve`    | A                | any                                                       | → `active`                                                                                                                 |
| POST   | `/products/{id}/reject`     | A                | any                                                       | → `draft`, body `reason` ≥10 chars                                                                                         |
| POST   | `/products/{id}/deactivate` | S/A              | own                                                       | → `inactive`                                                                                                               |
| POST   | `/products/{id}/archive`    | S/A              | own                                                       | → `archived`                                                                                                               |
| POST   | `/products/{id}/restore`    | A                | any                                                       | `archived` → `inactive` (admin-only escape hatch, domain §4.1)                                                             |
| DELETE | `/products/{id}`            | A                | any                                                       | soft delete; `409 PRODUCT_HAS_ORDERS` if referenced by order lines (FR-PROD-06)                                            |
| POST   | `/products/{id}/media`      | S/A              | own                                                       | signed upload URL, ≤5 images, jpg/png/webp ≤5 MB — **deferred to Phase 3 (OQ-28), not mounted yet**                        |

Core validation: `title` 3–120; `description` 10–5000; `condition` ∈
`new|refurbished|used`; `price_minor` integer 0–1000000000; `stock` integer
0–1000000; `currency` accepts only `EUR` (single-currency MVP, OQ-07) →
`422` with field `currency`; attributes validated per `docs/domain.md` §6 →
`MISSING_REQUIRED_ATTRIBUTE` / `ATTRIBUTE_TYPE_MISMATCH`.

Listing semantics (Phase 2):

- `status` — a non-`active` value requires the owner scope
  (`seller_id` = own profile) or admin, else `403 FORBIDDEN` (OQ-16);
  guests/buyers always read `active` only.
- `seller_id` — non-admins only ever see an approved seller's products; a
  suspended or unknown profile yields an empty list (OQ-16).
- `q` and `attr_*` are **not** implemented yet: any unknown filter key →
  `400 UNKNOWN_FILTER`, invalid `sort` → `400 INVALID_SORT` (§1.2). Full
  text search and attribute filters arrive with §3.6 in Phase 3.
- Products are soft-deleted (`deleted_at`); deleted products disappear from
  every read path, including admin reads (`404`).

### 3.6 Search

| Method | Path      | Role  | Notes                                                                                         |
| ------ | --------- | ----- | --------------------------------------------------------------------------------------------- |
| GET    | `/search` | guest | `q` + category/price/`attr_*` filters + pagination; empty → `200` + empty list (FR-SEARCH-05) |

### 3.7 Cart

| Method | Path                   | Role  | Notes                                                 |
| ------ | ---------------------- | ----- | ----------------------------------------------------- |
| GET    | `/cart`                | C/S/A | lines with current price & stock snapshot flags       |
| POST   | `/cart/items`          | C     | `product_id`, `quantity` ≥1; validates active + stock |
| PATCH  | `/cart/items/{lineId}` | C     | `quantity` (0 = remove)                               |
| DELETE | `/cart/items/{lineId}` | C     | `204`                                                 |
| DELETE | `/cart`                | C     | clear                                                 |

### 3.8 Orders

| Method | Path                  | Role                                                                | Scope                     | Notes                                                                                       |
| ------ | --------------------- | ------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| POST   | `/orders`             | C                                                                   | own                       | `Idempotency-Key` required; body: `address_id` → `201`                                      |
| GET    | `/orders`             | C                                                                   | own                       | `status` filter, pagination                                                                 |
| GET    | `/orders/{id}`        | C/S/A                                                               | buyer, line-seller, admin | line-scoped for sellers (FR-ORD-05)                                                         |
| POST   | `/orders/{id}/cancel` | C (own, `awaiting_confirmation`) / A (any pre-completed + `reason`) |                           | restores stock                                                                              |
| PATCH  | `/orders/{id}/status` | S (own lines) / A                                                   | order visible to actor    | body: `status` ∈ `confirmed\|fulfilled\|completed`; server validates transition (FR-ORD-04) |

Validation: `address_id` must belong to buyer; cart non-empty; stock rechecked
atomically (FR-ORD-07). The order stores an immutable **snapshot** of the
address — later edits/deletions never change it (FR-ORD-09, OQ-40).

### 3.9 Admin

| Method | Path                                    | Role | Notes                                                             |
| ------ | --------------------------------------- | ---- | ----------------------------------------------------------------- |
| GET    | `/admin/metrics`                        | A    | counts by user/product/order state                                |
| GET    | `/admin/audit-logs`                     | A    | filters: `actor`, `action`, `target_type`, date range, pagination |
| GET    | `/admin/products?status=pending_review` | A    | moderation queue                                                  |
| PATCH  | `/users/{id}`                           | A    | user management: role/status/password (see §3.2)                  |
| GET    | `/sellers`, `PATCH /sellers/{id}`       | A    | seller approval queue and status transitions (see §3.3)           |

## 4. Authorization matrix (summary)

| Operation class                                | guest | customer | seller          | admin |
| ---------------------------------------------- | ----- | -------- | --------------- | ----- |
| Read active products/search                    | ✓     | ✓        | ✓               | ✓     |
| Own profile/cart/orders                        | —     | ✓        | ✓ (as customer) | ✓     |
| Create/submit own products                     | —     | —        | ✓ (approved)    | ✓     |
| Moderate products                              | —     | —        | —               | ✓     |
| Manage users/roles/categories/attributes/audit | —     | —        | —               | ✓     |
| Confirm/fulfil orders                          | —     | —        | own lines       | all   |

Enforcement: middleware checks role; module guards check ownership using an
explicit `actor` object. Fail closed (§4 of `docs/architecture.md`).

## 5. Versioning & evolution

- Path-versioned (`/api/v1`); additive changes only within v1.
- Breaking changes → `/api/v2` + ADR + deprecation note in this file.
- This contract is frozen at G4; pre-G4 edits are expected during Phases 1–3.
