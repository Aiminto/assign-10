# Requirements — Testable Statements

Status: approved (G1, 2026-12-26) · amended 2026-12-29 (Phase 1 of build
brief: FR-AUTH-07..08, FR-ADDR-01..04, NFR-DATA-03 aligned with ADR-013) ·
Source: `docs/product.md` · Format: Given/When/Then style,
each statement independently verifiable. IDs are stable; do not renumber.

## 1. Functional requirements

### 1.1 Identity & access (FR-AUTH)

- **FR-AUTH-01** A guest providing a unique email and a password meeting the
  password policy (≥12 chars, 3 character classes) receives a `201` and an
  active session; the same email returns `409 EMAIL_TAKEN`.
- **FR-AUTH-02** A registered user with correct credentials receives a `200`
  and a session cookie; incorrect credentials return `401 INVALID_CREDENTIALS`
  with identical timing and message for unknown-email and wrong-password cases.
- **FR-AUTH-03** A session cookie identifies the user on subsequent requests;
  logout invalidates it server-side so reuse returns `401`.
- **FR-AUTH-04** Sessions expire after 14 days of inactivity and on logout;
  expiry returns `401 SESSION_EXPIRED`.
- **FR-AUTH-05** Role escalation is impossible: a `customer` receiving `403`
  on any `seller` or `admin` operation, and the denial is audited.
- **FR-AUTH-06** Passwords are never stored, logged, or returned in plaintext
  (verifiable by inspecting the DB and logs after registration).
- **FR-AUTH-07** A signed-in user reads their own profile
  (`GET /api/v1/users/me`: name, email, role, `seller_status`) and updates
  `name` and/or `password` (`PATCH`); a password change requires the
  `current_password`, re-validates the password policy, and revokes all
  other sessions while the current one stays valid.
- **FR-AUTH-08** Profile data is never returned to any other user; only an
  admin may read or modify another user's account (FR-ADMIN-01).

### 1.2 Catalog & categories (FR-CAT)

- **FR-CAT-01** The system contains exactly the six seeded categories
  (electronics, furniture, vehicles, books, fashion, home appliances); a guest
  receives them via `GET /api/v1/categories`.
- **FR-CAT-02** Each category defines typed attribute definitions (name, type,
  unit, required flag, filterable flag, applicable values) editable only by an
  admin.
- **FR-CAT-03** A seller creating a product must supply all attributes marked
  required for that category; missing attributes return
  `422 MISSING_REQUIRED_ATTRIBUTE` naming each field.
- **FR-CAT-04** The same attribute value is rejected when its type does not
  match the definition (`422 ATTRIBUTE_TYPE_MISMATCH`), e.g. non-numeric
  `mileage` for a vehicle.
- **FR-CAT-05** One product belongs to exactly one category; changing a
  product's category revalidates its attributes against the target category.
- **FR-CAT-06** A product has exactly one shared core (title, description,
  condition, price, currency, stock, images) regardless of category.

### 1.3 Product lifecycle & moderation (FR-PROD)

- **FR-PROD-01** A product moves only through legal states:
  `draft → pending_review → active → inactive → archived`, plus
  `pending_review → draft` (rework) and `active → inactive` (delist).
  Any other transition returns `422 ILLEGAL_STATE_TRANSITION`.
- **FR-PROD-02** Only the owning seller or an admin may edit a product;
  others receive `403`.
- **FR-PROD-03** Only `active` products are visible to guests and buyers;
  all other states return `404` on the public endpoint.
- **FR-PROD-04** An admin approving a `pending_review` product sets it to
  `active` within one request; rejecting returns it to `draft` with a required
  reason (≥10 chars).
- **FR-PROD-05** A seller archives their own product; archived products remain
  queryable by the seller and admin but never public.
- **FR-PROD-06** A product referenced by order lines cannot be deleted
  (`409 PRODUCT_HAS_ORDERS`); it must be archived instead. A product with no
  order lines may be soft-deleted by an admin. Order history remains readable
  in all cases (NFR-DATA-03).

### 1.4 Discovery & search (FR-SEARCH)

- **FR-SEARCH-01** A guest searching "office chair" receives only `active`
  products, ranked title-match first, p95 latency ≤ 400 ms at 100k products.
- **FR-SEARCH-02** A guest can filter by category, price range, and any
  `filterable=true` attribute; combined filters apply as AND; results state
  the applied filters.
- **FR-SEARCH-03** Filter ranges on typed attributes use numeric comparison
  (e.g. `year >= 2018`), not string comparison.
- **FR-SEARCH-04** Pagination is stable: `limit` (default 20, max 100) and
  `offset`, with `total`; identical requests return identical ordering.
- **FR-SEARCH-05** Empty result sets return `200` with an empty list, never
  `404` or `500`.

### 1.5 Cart & checkout (FR-CART)

- **FR-CART-01** A logged-in buyer can add an active product to their cart;
  adding an inactive product returns `404`.
- **FR-CART-02** Quantities are integers ≥ 1 and never exceed the product's
  available stock at add time or checkout time; otherwise `409 STOCK_EXCEEDED`.
- **FR-CART-03** A cart is per-user, server-side, and readable after relogin
  within the session lifetime.
- **FR-CART-04** A guest adding to cart or checking out receives `401`.
  Guest carts do not exist in the MVP: a cart exists only for a signed-in
  user (assumption — OQ-11).

### 1.6 Orders (FR-ORD)

- **FR-ORD-01** Checkout with a non-empty cart creates exactly one order
  containing immutable line items (product id, title snapshot, unit price
  snapshot, quantity, currency).
- **FR-ORD-02** Sending the same `Idempotency-Key` twice within 24 h returns
  the original order (`200`) instead of creating a duplicate.
- **FR-ORD-03** An order's total equals the sum of line totals; currency is
  uniform across lines; no floating-point arithmetic is used.
- **FR-ORD-04** An order passes only through legal states
  (`awaiting_confirmation → confirmed → fulfilled → completed`, plus
  `→ cancelled`); illegal transitions return `422 ILLEGAL_STATE_TRANSITION`.
- **FR-ORD-05** Only the buyer can view their order; the seller sees orders
  containing their products (line-level scope); the admin sees all.
- **FR-ORD-06** The buyer may cancel only in `awaiting_confirmation`;
  the seller may confirm or fulfill; the admin may cancel in any pre-completed
  state with a reason. All actions are audit-logged.
- **FR-ORD-07** Stock is decremented atomically at order creation; a
  concurrent checkout for the last unit results in exactly one success and
  one `409`.
- **FR-ORD-08** No payment is captured by the platform in MVP; the order
  documents state `payment: not_processed` and no payment data is collected.
- **FR-ORD-09** A placed order stores an **immutable snapshot** of the
  buyer's shipping address (OQ-40, resolved 2026-12-29); editing or
  deleting the address later never alters a placed order — the same
  principle as line snapshots (FR-ORD-01).

### 1.7 Seller workspace (FR-SELL)

- **FR-SELL-01** A seller sees only their own products and orders in every
  list endpoint (verified by cross-tenant test).
- **FR-SELL-02** A seller can create, edit, submit, and archive their products
  without admin involvement except moderation approval.
- **FR-SELL-03** A seller's account must be `approved` by an admin before any
  product can reach `pending_review`; otherwise `403 SELLER_NOT_APPROVED`.

### 1.8 Administration (FR-ADMIN)

- **FR-ADMIN-01** An admin can list, search, and change the role/status of any
  user; suspending a user immediately invalidates their sessions.
- **FR-ADMIN-02** An admin can create/edit attribute definitions and reorder
  categories without a code deploy (seed data is data, not code).
- **FR-ADMIN-03** Every admin mutation is audit-logged with actor, action,
  target, timestamp, and request id, retrievable via an admin endpoint.
- **FR-ADMIN-04** An admin dashboard reports counts (users, active products,
  orders by state) computed from the primary database.

### 1.9 Address book (FR-ADDR)

- **FR-ADDR-01** A signed-in user CRUDs their own shipping addresses
  (`GET/POST/PATCH/DELETE /api/v1/users/me/addresses`); another user's
  address is never readable or modifiable (`404`, not `403`, to avoid
  enumeration).
- **FR-ADDR-02** `country` is an ISO-3166 alpha-2 code; `line1`, `city`,
  `postal_code` are required; payloads are Zod-validated at the boundary
  (NFR-SEC-04).
- **FR-ADDR-03** At most one address per user is `is_default` (OQ-40,
  resolved 2026-12-29); setting a new default clears the previous one
  atomically (partial unique index).
- **FR-ADDR-04** Checkout accepts only an `address_id` owned by the buyer
  (api.md §4.2); the placed order stores an immutable snapshot of that
  address (FR-ORD-09, OQ-40).

## 2. Non-functional requirements

### 2.1 Performance (NFR-PERF)

- **NFR-PERF-01** p95 latency ≤ 400 ms for product list/search and ≤ 300 ms
  for single-resource reads under 100 concurrent users.
- **NFR-PERF-02** p95 latency ≤ 800 ms for checkout with stock decrement.
- **NFR-PERF-03** The system serves 500 requests/s sustained for read
  endpoints without error-rate above 0.1 %.
- **NFR-PERF-04** No endpoint's response time degrades more than 30 % when
  data volume grows 10× (10k → 100k products) — enforced by query-plan review
  and indexed columns.

### 2.2 Scalability & availability (NFR-SCAL)

- **NFR-SCAL-01** The MVP deploys as a single stateless application plus one
  database, and supports horizontal app scaling behind a load balancer without
  code changes (session store must not be in-process memory).
- **NFR-SCAL-02** Availability target 99.5 % per calendar month for MVP;
  planned maintenance excluded.
- **NFR-SCAL-03** Database point-in-time recovery allows ≤ 15 minutes of data
  loss (RPO ≤ 15 min) and ≤ 60 minutes to restore (RTO ≤ 60 min).

### 2.3 Security (NFR-SEC)

- **NFR-SEC-01** All traffic is HTTPS-only; HTTP redirects and
  `Strict-Transport-Security` are enforced.
- **NFR-SEC-02** Cookies are `HttpOnly`, `Secure`, `SameSite=Lax`; CSRF
  protection is verified on every state-changing cookie-authenticated request.
- **NFR-SEC-03** Every endpoint enforces authentication and role authorization
  server-side; client-side hiding is never the control.
- **NFR-SEC-04** Input is validated against a schema at the boundary; payloads
  exceeding 100 KB or with >50 attributes are rejected `413/422`.
- **NFR-SEC-05** Database queries are parameterized everywhere (mongoose
  builders/`$expr`-free filters; no raw string concatenation); an automated
  check fails the build on raw string concatenation into queries.
- **NFR-SEC-06** Secrets come from the environment/secret manager; the
  repository and logs contain no credentials (verified by secret scanning in CI).
- **NFR-SEC-07** The service complies with OWASP ASVS L1; a dependency and
  static-analysis scan gates the build with no high/critical findings.
- **NFR-SEC-08** Rate limits: 10 login attempts/15 min per account and per IP,
  60 API requests/min per user, returning `429` with `Retry-After`.
- **NFR-SEC-09** Audit records for auth, moderation, and admin actions are
  append-only and retained ≥ 12 months.

### 2.4 Data & integrity (NFR-DATA)

- **NFR-DATA-01** Money is stored as integer minor units plus ISO-4217 code;
  a test asserts no float column exists for monetary values.
- **NFR-DATA-02** All timestamps are UTC; API returns ISO-8601 with `Z`.
- **NFR-DATA-03** Referential integrity is enforced in the service layer
  (no database foreign keys — ADR-013): no orphan order lines, carts, or
  product attributes; every read path tolerates a dangling reference, and
  deletion guards (`409 PRODUCT_HAS_ORDERS`) run inside the owning module.
- **NFR-DATA-04** Migrations are forward-only, versioned, and applied in CI
  against a fresh database.
- **NFR-DATA-05** Personal data deletion requests anonymize the account while
  preserving order records (assumption — OQ-12).

### 2.5 Reliability & operations (NFR-OPS)

- **NFR-OPS-01** Every request carries/derives a `request_id` propagated to
  structured logs; errors log the id without stack traces.
- **NFR-OPS-02** Health (`/healthz`) and readiness (`/readyz`) endpoints drive
  orchestrator checks.
- **NFR-OPS-03** CI runs static checks, unit, integration, and security scans
  on every push; main-branch builds are deployable artifacts.
- **NFR-OPS-04** Rolling or blue-green deploys complete without downtime;
  rollback to the previous version ≤ 5 minutes.
- **NFR-OPS-05** Alerts fire on error rate > 1 %/5 min, p95 latency > 1 s,
  and DB connection saturation.

### 2.6 Usability & accessibility (NFR-UX)

- **NFR-UX-01** Core buyer journeys are usable at 360 px width (responsive).
- **NFR-UX-02** Web UI meets WCAG 2.1 AA for contrast, keyboard navigation,
  and form labelling.
- **NFR-UX-03** Every error response maps to a user-readable message; no raw
  codes or stack traces reach the UI.

### 2.7 Compliance & audit (NFR-COMP)

- **NFR-COMP-01** Legal pages (terms, privacy, returns policy) are required
  before launch but are content, not code — owner-supplied (OQ-13).
- **NFR-COMP-02** No personal data is stored beyond what the documented flows
  require; no analytics trackers in MVP.

## 3. Verification map

| Area      | Requirement IDs  | Verified by                                |
| --------- | ---------------- | ------------------------------------------ |
| Identity  | FR-AUTH-01..08   | unit + integration + security tests        |
| Catalog   | FR-CAT-01..06    | integration tests                          |
| Lifecycle | FR-PROD-01..06   | unit (state machine) + integration         |
| Discovery | FR-SEARCH-01..05 | integration + performance test             |
| Cart      | FR-CART-01..04   | integration                                |
| Orders    | FR-ORD-01..09    | unit + integration + concurrency test      |
| Seller    | FR-SELL-01..03   | integration (cross-tenant)                 |
| Admin     | FR-ADMIN-01..04  | integration + audit test                   |
| Addresses | FR-ADDR-01..04   | integration (when the endpoints land)      |
| NFRs      | NFR-*            | performance, security, and ops test suites |
