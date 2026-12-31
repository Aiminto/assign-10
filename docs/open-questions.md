# Open Questions — Requiring Owner Approval

Status: G1 + G2 closed 2026-12-26 · Rule: only **unresolved** decisions live
here. Once answered, the answer is recorded in the relevant ADR/doc and the
item is marked _Resolved_ with a date — never deleted silently. Referenced
IDs are used across other documents; do not renumber.

Legend — **Blocks**: the phase/gate that cannot start or close without it.

| ID    | Question                                                                                                    | Blocks                          | Status                                                                                                                        |
| ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| OQ-01 | Technology stack                                                                                            | G2 / Phase 1                    | Resolved 2026-12-26 (ADR-003)                                                                                                 |
| OQ-02 | Frontend delivery approach                                                                                  | G2 / Phase 3                    | Resolved 2026-12-26 (SPA) → amended 2026-12-29: Next.js SSR storefront (ADR-014)                                              |
| OQ-03 | Authentication methods                                                                                      | G2 / Phase 1                    | Resolved 2026-12-26 (ADR-005)                                                                                                 |
| OQ-04 | Media storage                                                                                               | G2 / Phase 2                    | Resolved 2026-12-26 (ADR-007)                                                                                                 |
| OQ-05 | Payment handling in MVP                                                                                     | G2 / Phase 4                    | Resolved 2026-12-26 (ADR-009)                                                                                                 |
| OQ-06 | Revenue/commission model                                                                                    | Phase 7                         | open                                                                                                                          |
| OQ-07 | Currency & locale                                                                                           | G2 / Phase 4                    | Resolved 2026-12-27 (single currency EUR)                                                                                     |
| OQ-08 | Tax responsibility                                                                                          | Phase 7                         | open                                                                                                                          |
| OQ-09 | Seller onboarding policy                                                                                    | Phase 2                         | open                                                                                                                          |
| OQ-10 | Delivery & shipping model                                                                                   | Phase 7                         | open                                                                                                                          |
| OQ-11 | Guest cart / guest checkout                                                                                 | Phase 4                         | open                                                                                                                          |
| OQ-12 | Personal-data deletion policy                                                                               | Phase 6                         | open                                                                                                                          |
| OQ-13 | Legal page content                                                                                          | Phase 6                         | open                                                                                                                          |
| OQ-14 | Email delivery                                                                                              | Phase 1                         | Resolved 2026-12-26 (no email in MVP)                                                                                         |
| OQ-15 | Re-moderation after edits                                                                                   | Phase 5                         | open                                                                                                                          |
| OQ-16 | Suspended-seller visibility                                                                                 | Phase 2                         | Resolved 2026-12-27 (hide + read-only)                                                                                        |
| OQ-17 | Dual roles (buyer = seller)                                                                                 | Phase 1                         | Resolved 2026-12-26 (single role)                                                                                             |
| OQ-18 | Vehicles scope                                                                                              | Phase 2                         | open                                                                                                                          |
| OQ-19 | Build vs buy                                                                                                | Phase 0                         | open (default "build" assumed, no blocker)                                                                                    |
| OQ-20 | Hosting / deployment target                                                                                 | Phase 6                         | open                                                                                                                          |
| OQ-21 | Test & CI tooling                                                                                           | Phase 1                         | Resolved 2026-12-26 (vitest + pg-mem → mongodb-memory-server per ADR-013)                                                     |
| OQ-22 | Variants & per-variant stock                                                                                | Phase 4                         | open                                                                                                                          |
| OQ-23 | Moderation policy (all listings vs trusted sellers)                                                         | Phase 2                         | Resolved 2026-12-27 (full review, MVP)                                                                                        |
| OQ-24 | Database engine: task requests MongoDB vs approved PostgreSQL (ADR-004)                                     | any persistence work            | Resolved 2026-12-27 (ADR-013: MongoDB)                                                                                        |
| OQ-25 | HTTP framework: task requests Express vs implemented Fastify                                                | any HTTP-layer change           | Resolved 2026-12-27 (ADR-013: Express)                                                                                        |
| OQ-26 | Requested module list/layout (incl. payments, reviews, wishlist) vs approved module map                     | Phase 2+                        | open — out-of-scope modules; catalog landed in `modules/catalog` (ADR-013), rest stays post-MVP per ADR-009                   |
| OQ-27 | Requested seller _role_ vs resolved OQ-17 single-role model                                                 | Phase 1 changes                 | open — conflicts with resolved OQ-17                                                                                          |
| OQ-28 | Media upload needs an object-storage provider (ADR-007 signed URLs)                                         | Phase 2 media                   | open — `POST /products/{id}/media` deferred                                                                                   |
| OQ-29 | `Category.status` values are never enumerated in the docs                                                   | Phase 2                         | open — `active`/`inactive` assumed                                                                                            |
| OQ-30 | Product state machine: FR-PROD-01 list vs domain §4.1 `edit` arrow vs api.md `restore`                      | Phase 2                         | Resolved 2026-12-27 (full documented set)                                                                                     |
| OQ-31 | FR-PROD-06 `PRODUCT_HAS_ORDERS` guard needs the orders module (Phase 4)                                     | Phase 4                         | open — seam shipped in Phase 2, test in Phase 4                                                                               |
| OQ-32 | Attribute length/uniqueness constraints (vin 17 unique, isbn 13) not representable in `AttributeDefinition` | Phase 2                         | open — needs `max_length`/`is_unique` fields                                                                                  |
| OQ-33 | Slug regex (api.md §3.4, hyphen-only) rejects seeded `home_appliances` (domain §6)                          | Phase 2                         | Resolved 2026-12-27 (keep slug, relax regex)                                                                                  |
| OQ-34 | Frontend framework: build brief requests Next.js (App Router) vs resolved OQ-02 (SPA)                       | frontend foundation             | Resolved 2026-12-29 (ADR-014: Next.js storefront, separate deployment; OQ-02 amended)                                         |
| OQ-35 | Auth library: build brief requests Auth.js vs ADR-005 server-side sessions (implemented, 96 tests green)    | any auth change                 | open — recommend keep ADR-005 while Express hosts the API; Auth.js only if Next.js becomes the full-stack host                |
| OQ-36 | Brief Phases 6–8 scope (variants, wishlist, coupons, reviews, Stripe) vs approved MVP                       | brief Phase 6+                  | open — variants=OQ-22, reviews/wishlist/coupons=`product.md` §5, Stripe=ADR-009 + gate G6                                     |
| OQ-37 | Brief tooling: pnpm (repo uses npm), Playwright, Docker (AGENTS rule 2 approval required)                   | brief Phase 4                   | open — recommend Playwright + Docker(ops/) now, keep npm; pnpm optional                                                       |
| OQ-38 | Brief's `docs/REQUIREMENTS.md`-style filenames vs existing cross-referenced lowercase docs                  | doc maintenance                 | open — recommend keep existing names, add only the 3 missing docs in lowercase                                                |
| OQ-39 | Brief module list omits `sellers` and `search` (approved marketplace)                                       | brief Phase 6+                  | open — recommend keep marketplace scope; brief list treated as incomplete                                                     |
| OQ-40 | Address semantics unspecified: order snapshot of shipping address? `is_default` uniqueness?                 | Phase 3 schema / Phase 4 orders | Resolved 2026-12-29 (1a: embedded immutable `address_snapshot`; 2a: single `is_default` via partial unique index) → FR-ORD-09 |

---

## OQ-01 — Technology stack

**Need**: language/runtime, web framework, ORM/query layer, validation, test
framework for the monolith.
**Options**: (a) Node.js + TypeScript — one language across app/web, huge
ecosystem, async fits I/O; weaker CPU-bound perf, dependency churn.
(b) Python (Django/FastAPI) — batteries-included, fast to build; async typing
and deployment story more uneven. (c) Java/Kotlin (Spring) — enterprise
robustness, strong typing; heavier ceremony and slower iteration for a small
team. (d) Go — simple, fast, great concurrency; fewer built-in web/migration
conventions, slower feature velocity.
**Recommendation**: **(a) Node.js + TypeScript**, full trade-off table in
`docs/decisions/ADR-003-technology-stack.md`.
**Blocks**: G2 → Phase 1. **Status**: _Resolved 2026-12-26_ — owner approved
Node.js + TypeScript (ADR-003 Accepted).

## OQ-02 — Frontend delivery approach

**Options**: (a) SPA served as static files next to the API (shared JSON
API, clear boundary, testable API-first) — needs client routing/build step.
(b) Server-rendered templates — simpler deploy, less JS; weaker for a rich
filtering UI. (c) Meta-framework with SSR — best SEO/UX; adds rendering
complexity before it is needed.
**Recommendation**: **(a) SPA**, with SEO revisited post-MVP (product pages
are crawlable only if SSR/SSG is later justified).
**Blocks**: G2 → Phase 3. **Status**: _Resolved 2026-12-26_ — SPA approved;
Phase 1 is API-only, UI starts in Phase 3.
**Update 2026-12-29**: owner invoked the SEO justification named above —
reopened and re-resolved as **Next.js SSR storefront, separate deployment**
via **ADR-014** (OQ-34). The API stays Express (ADR-013); "SPA" in older
sections of these docs means the `web/` client, now Next.js.

## OQ-03 — Authentication methods

**Need**: which sign-in methods MVP supports.
**Options**: (a) Email + password only (simplest, no external dependency).
(b) + email verification on signup (requires email delivery, OQ-14).
(c) + OAuth/social login (third-party dependency, extra surface).
**Recommendation**: **(a) for MVP**, with password reset gated on OQ-14;
verification and OAuth post-MVP.
**Blocks**: G2 → Phase 1. **Status**: _Resolved 2026-12-26_ — email +
password only (ADR-005 Accepted; no verification, no OAuth in MVP).

## OQ-04 — Media storage

**Options**: (a) S3-compatible object storage + CDN (cheap, scalable,
separate origin; needs an account/config). (b) Local disk volume (zero setup;
poor for multi-replica and backups). (c) Serve from the app itself (simplest;
mixes static traffic with API, weak isolation).
**Recommendation**: **(a)**; local disk acceptable for local dev only.
**Blocks**: G2 → Phase 2. **Status**: _Resolved 2026-12-26_ — S3-compatible
object storage + CDN (ADR-007 Accepted; concrete provider chosen in Phase 2).

## OQ-05 — Payment handling in MVP

**Need**: explicit approval that the MVP places orders **without capturing
payment** (FR-ORD-08, ADR-009).
**Options**: (a) No payments — orders are created `awaiting_confirmation`
and confirmed manually/offline; no card data anywhere. (b) Integrate a
gateway now — adds PCI scope, refunds, webhooks, failure states; significantly
grows Phase 4.
**Recommendation**: **(a)**; design keeps a `PaymentPort` seam so a gateway
plugs in without reworking the order model.
**Blocks**: G2 → Phase 4. **Status**: _Resolved 2026-12-26_ — owner approved
"no payments in the MVP" (ADR-009 Accepted). Any later payment work is G6.

## OQ-06 — Revenue/commission model

**Need**: is the platform commission-based, subscription-based, or
first-party retail? Commission rates and who charges them.
**Recommendation**: decide before Phase 7; MVP records no financial
settlements either way.
**Blocks**: Phase 7. **Status**: open (business decision).

## OQ-07 — Currency & locale

**Need**: single vs multi-currency; which currency; locale formatting.
**Assumption in docs**: exactly one currency (suggested `USD`), one locale,
prices as integer minor units (ADR-006).
**Recommendation**: confirm the **single currency code**; multi-currency
post-MVP.
**Blocks**: G2 → Phase 4 (schema field is fixed at Phase 2). **Status**:
_Resolved 2026-12-27_ — owner chose **single currency EUR**: products store
`price_minor` (integer cents) + `currency: "EUR"`; the API rejects any other
currency code (422). Locale formatting stays out of the MVP.

## OQ-08 — Tax responsibility

**Need**: who calculates/collects/remits tax, whether prices are tax-inclusive,
and what appears on receipts.
**Recommendation**: MVP collects no tax and issues no fiscal documents; must
be resolved before charging anyone (G6).
**Blocks**: Phase 7 / any launch with payments. **Status**: open.

## OQ-09 — Seller onboarding policy

**Need**: self-serve registration vs invitation vs admin approval; required
seller KYC data.
**Assumption in docs**: admin approval required (FR-SELL-03), minimal
seller data (shop name).
**Recommendation**: keep admin approval for MVP; revisit with a legal review.
**Blocks**: Phase 2 (product submission rules). **Status**: open.

## OQ-10 — Delivery & shipping model

**Need**: flat rate, free, per-seller, carrier integration, pickup, or
seller-arranged delivery; who bears cost.
**Recommendation**: MVP defines **no shipping calculation** — buyers and
sellers arrange delivery outside the platform; order UI must say so.
**Blocks**: Phase 7 (G6 if introduced earlier). **Status**: open.

## OQ-11 — Guest cart / guest checkout

**Need**: whether guests can browse-to-cart without an account.
**Assumption in docs**: no guest carts; login required to add/checkout
(FR-CART-04), cart persists for logged-in users.
**Recommendation**: keep for MVP (simpler fraud/abuse surface); guest
checkout post-MVP.
**Blocks**: Phase 4. **Status**: open.

## OQ-12 — Personal-data deletion policy

**Need**: full erase vs anonymization; what is retained for order history and
audit (NFR-DATA-05, NFR-SEC-09).
**Recommendation**: anonymize identity fields, retain order/audit records
with no personal identifiers; confirm with legal advice before launch.
**Blocks**: Phase 6. **Status**: open.

## OQ-13 — Legal page content

**Need**: terms of service, privacy policy, returns/refunds policy text.
Owner-supplied content; not written by the team.
**Blocks**: Phase 6 (launch). **Status**: open (content pending from owner).

## OQ-14 — Email delivery

**Need**: whether an email provider exists for password reset and
notifications (FR-AUTH-04 / story C8).
**Options**: (a) provider now (enables reset + order emails). (b) no email in
MVP — password reset admin-assisted; no notifications.
**Recommendation**: decide with OQ-03; if (b), document admin-assisted reset
as an explicit support process.
**Blocks**: Phase 1 (story C8). **Status**: _Resolved 2026-12-26_ — (b) no
email in the MVP: password reset is admin-assisted via `PATCH /users/{id}`
(`new_password`), which revokes all target sessions; no notifications.
`/auth/password-reset/*` endpoints are deferred until a provider exists.

## OQ-15 — Re-moderation after edits

**Need**: do seller edits to an approved product (price, stock, description)
require re-approval?
**Assumption in docs**: price/stock edits are live immediately; **category or
attribute changes return the product to `pending_review`** (story S3).
**Recommendation**: confirm — alternatives are "all edits re-review" (safe,
slower) or "trust sellers" (fast, riskier).
**Blocks**: Phase 5. **Status**: open.

## OQ-16 — Suspended-seller visibility

**Need**: what happens to an approved seller's active products when the
seller is suspended.
**Assumption in docs**: their products are hidden from public results and
become read-only; existing orders remain actionable by admin (domain §4.2).
**Recommendation**: confirm; alternative is keeping products visible while
blocking new orders.
**Blocks**: Phase 2. **Status**: _Resolved 2026-12-27_ — owner confirmed the
docs assumption: a suspended seller's products are **hidden from public
reads** (list excludes them, detail returns 404) and **read-only** (the
seller cannot create/edit/submit); admins still see everything.

## OQ-17 — Dual roles

**Need**: can one account be both buyer and seller, or are they separate
accounts?
**Assumption in docs**: **single role per user** — sellers are `customer`
users with an approved `SellerProfile` (domain §5.1), so a seller buys with
the same account.
**Recommendation**: confirm this model (it is the current design).
**Blocks**: Phase 1. **Status**: _Resolved 2026-12-26_ — confirmed: single
role per user; `users.role` ∈ {`customer`, `admin`} and seller status derives
from `SellerProfile` (`app/src/modules/sellers/seller.model.ts`).

## OQ-18 — Vehicles scope

**Need**: are vehicles simple goods (title/price/condition) or full vehicle
listings (VIN history, registration, location, dealer fields)?
**Assumption in docs**: simple goods with vehicle attributes
(`docs/domain.md` §6); no history/registration data.
**Recommendation**: confirm; richer vehicle data would add attributes only,
not a new model — but VIN verification would be a real integration (G6).
**Blocks**: Phase 2. **Status**: open.

## OQ-19 — Build vs buy

**Need**: confirm the platform is custom-built rather than configured from an
e-commerce platform/marketplace product.
**Trade-off**: custom fits the shared-model + marketplace requirements;
off-the-shelf is faster initially but expensive at six categories + sellers
(architecture §1).
**Recommendation**: build (this project). **Blocks**: Phase 0. **Status**:
open — the docs and this repository already assume custom build; treat as
confirmed unless the owner objects. Not a blocker for Phases 1–5.

## OQ-20 — Hosting / deployment target

**Need**: cloud provider, managed DB, container platform, region, budget.
**Recommendation**: any managed container + managed **MongoDB Atlas**
(ADR-013 superseded the original "PostgreSQL" wording); choose on
cost/region before Phase 6 — does not block earlier phases (local + CI only).
**Blocks**: Phase 6. **Status**: open.
**Update 2026-12-29**: DB is **MongoDB Atlas** (ADR-013, owner-stated);
ADR-014 §4 requires `web/` and the API under **one registrable domain**
(same-site cookies) — any candidate must satisfy that; OQ-37 (Docker/pnpm/
Playwright) pairs with this decision.

## OQ-21 — Test & CI tooling

**Need**: test runner, browser automation tool, CI provider, performance tool.
**Recommendation**: choose alongside OQ-01 (same ecosystem); must satisfy
`docs/testing.md` gates regardless of tool. **Blocks**: Phase 1.
**Status**: _Resolved 2026-12-26_ — **vitest** for unit + integration tests,
**pg-mem** as the in-memory Postgres for integration tests (no Docker in the
dev environment; real PostgreSQL via `DATABASE_URL` when available),
`typescript` + `eslint` + `prettier` for static checks. Browser/E2E tooling
is deferred to Phase 3; CI is deferred until the repo is under version
control (owner: "no git for now").

## OQ-22 — Variants & per-variant stock

**Need**: fashion sizes/colors and similar combinations imply stock **per
variant**, but the MVP model has one `stock_available` per product
(domain §2, rule 3).
**Options**: (a) MVP = no variants; seller lists each size as its own product
(simple, more listings, weaker filters). (b) Variant model now (SKU-level
stock; more schema, cart and order complexity). (c) Post-MVP migration to
variants.
**Recommendation**: **(a) for MVP with (c) as a planned evolution** — but this
must be an explicit owner decision because it shapes cart/order schema in
Phase 4.
**Blocks**: Phase 4 (schema in Phase 2 should avoid painting us in).
**Status**: open — _high priority._

## OQ-23 — Moderation policy

**Need**: must **every** product pass admin review, or do approved/trusted
sellers publish instantly?
**Assumption in docs**: every product goes through `pending_review`
(domain §4.1).
**Recommendation**: keep full review for MVP (quality control at low volume),
revisit when moderation becomes a bottleneck.
**Blocks**: Phase 2. **Status**: _Resolved 2026-12-27_ — owner confirmed
**full review for every product**: all products pass `pending_review` before
becoming `active` (domain §4.1 / FR-PROD-01..04 unchanged).

## OQ-24 — Database engine (task request vs ADR-004)

**Need**: a build task requests **MongoDB**, but the owner-approved
`ADR-004-persistence-postgresql.md` selects PostgreSQL as the only system of
record and explicitly rejects a document store (no cross-document
transactions where checkout needs them; referential integrity by convention).
The existing green implementation (Kysely + SQL migrations + 56 tests) is
built on PostgreSQL, and ADR-005 stores sessions in PostgreSQL.
**Options**: (a) keep PostgreSQL (recommended — no rewrite, decision stands);
(b) switch to MongoDB — requires a new ADR superseding ADR-004, G3 rework of
the schema baseline, reimplementation of idempotent/atomic order+stock
transactions via MongoDB multi-document transactions, replacement of all
tests, and package installs (`mongoose`/`mongodb`) under AGENTS.md rule 2.
**Recommendation**: **(a)**; MongoDB only if the owner explicitly supersedes
ADR-004 knowing the cost.
**Blocks**: any persistence/schema work. **Status**: _Resolved 2026-12-27_ —
owner chose **(b) switch to MongoDB**; recorded in
`ADR-013-express-mongodb.md` (supersedes ADR-004).

## OQ-25 — HTTP framework (task request vs implemented Fastify)

**Need**: a build task requests **Express**; the repo implements **Fastify**.
ADR-003 approves the "Express/Fastify class", so Express is not forbidden —
but Fastify is already implemented, tested, and wired with cookies, rate
limiting, body limits, request IDs, and RFC 9457 error mapping.
**Options**: (a) keep Fastify (recommended — zero churn, tests green);
(b) port the HTTP layer to Express — rewrites `app/src/http/*`, replaces
`@fastify/cookie`/`@fastify/rate-limit` with equivalents, and risks
regressions for no documented benefit.
**Recommendation**: **(a)**.
**Blocks**: any HTTP-layer change. **Status**: _Resolved 2026-12-27_ —
owner chose **(b) port to Express**; recorded in
`ADR-013-express-mongodb.md` (within ADR-003's framework class).

## OQ-26 — Requested module list vs approved module map

**Need**: a build task requests modules `auth, users, categories, products,
inventory, cart, orders, payments, reviews, wishlist, admin` with
`<feature>.*.ts` file naming. The approved module map
(`docs/architecture.md` §2/§8) is `auth, catalog, search, cart, orders,
sellers, admin` + `shared/` + `http/`, with `users` owned by `auth` and
inventory owned by `catalog`/`orders`.
**Conflicts**: `payments` (ADR-009 — no payments in MVP, G6 for any payment
work), `reviews` and `wishlist` (`docs/product.md` §5 — explicitly post-MVP)
are **out of scope**; building them would violate AGENTS.md rule 8 (no new
scope).
**Options**: (a) keep the approved module map and file layout (recommended);
(b) rename/restructure modules — needs an ADR update and touches all existing
code/tests for naming only.
**Recommendation**: **(a)**; scope the task to approved modules only.
**Blocks**: Phase 2+. **Status**: open.
**Update 2026-12-27**: option (a) taken — Phase 2 shipped categories and
products inside `modules/catalog/` with the `<feature>.<layer>.ts` naming
(`category.*`, `product.*`), so the build task's file-layout request is
satisfied without new modules. `payments`/`reviews`/`wishlist` remain
post-MVP (ADR-009, `docs/product.md` §5) until the owner reopens them.

## OQ-27 — Seller as a role vs resolved OQ-17

**Need**: a build task requests role-based authorization for `customer`,
`seller`, `administrator`. OQ-17 is **Resolved 2026-12-26**: single role per
user — `users.role` ∈ {`customer`, `admin`}; a seller is a `customer` with an
approved `SellerProfile`, and the API contract (`docs/api.md` §1.1) states
"a seller is not a role".
**Options**: (a) keep the resolved model — authorization = role
(`customer`/`admin`) + seller-profile status + ownership checks (recommended);
(b) reopen OQ-17 and add a `seller` role — contradicts the resolved decision
and requires schema + API + test changes.
**Recommendation**: **(a)**.
**Blocks**: Phase 1 changes. **Status**: open — flagged as a conflict with a
resolved decision; default remains (a) unless the owner reopens OQ-17.

## OQ-28 — Media upload (object-storage provider)

**Need**: `POST /products/{id}/media` (api.md §3.5) issues signed upload
URLs for ≤5 images (jpg/png/webp ≤5 MB, ADR-007). That requires an approved
object-storage provider (S3/R2/GCS/…) and its credentials — a real
integration decision, not a library install.
**Assumption in docs**: ADR-007 chose "signed URL upload" but no provider.
**Recommendation**: pick the provider at Phase 2.1; until then Phase 2 ships
the product `images` field (URL strings only, settable via create/PATCH) and
the media route is not mounted (unimplemented routes 404 per api.md §2).
**Blocks**: Phase 2 media. **Status**: open.

## OQ-29 — `Category.status` values

**Need**: `docs/domain.md` §2 gives `Category` a `status` field but no
enumeration anywhere in the docs; api.md §3.4 lets admins change status.
**Assumption**: `active | inactive` (matching the `Product`-style flag and
the rename/reorder/status note).
**Recommendation**: confirm; an inactive category should presumably reject
new products in that category (not yet enforced — needs the owner's rule).
**Blocks**: Phase 2. **Status**: open — `active`/`inactive` implemented as
the recorded assumption; no "block new products in inactive category" rule
is enforced (would be silent invention).

## OQ-30 — Product state machine contradiction

**Need**: FR-PROD-01 enumerates 5 legal transitions, but `docs/domain.md`
§4.1 draws `inactive ──edit──▶ draft` and `docs/api.md` §3.5 documents
`POST /products/{id}/restore` (`archived → inactive`). Without the latter
two, `inactive` is a dead end with no path back to `active`.
**Recommendation**: implement the full documented set (FR-PROD-01's five +
`archived → inactive` restore, admin-only + `inactive → draft` when the
owner/admin edits an inactive product); everything else stays
`422 ILLEGAL_STATE_TRANSITION`.
**Blocks**: Phase 2. **Status**: _Resolved 2026-12-27_ — owner chose the full
documented set; api.md §3.5 notes updated accordingly.

## OQ-31 — `PRODUCT_HAS_ORDERS` guard needs orders

**Need**: FR-PROD-06 returns `409 PRODUCT_HAS_ORDERS` when deleting a product
referenced by order lines. The `orders`/`order_lines` collections exist only
from Phase 4, so the guard has nothing to query in Phase 2.
**Assumption**: `product.service` checks `mongoose.connection.models.OrderLine`
— registered by the orders module — and consults it when present; until then
no product can be referenced by an order, so the 409 path is unreachable.
**Recommendation**: add the integration test for `409 PRODUCT_HAS_ORDERS`
with the Phase 4 orders slice (the seam is already in place).
**Blocks**: Phase 4 (full FR-PROD-06 verification). **Status**: open.

## OQ-32 — Attribute length & uniqueness constraints

**Need**: `docs/domain.md` §6 specifies `vin`: text(**17**), **unique** and
`isbn`: text(**13**), but `AttributeDefinition` (domain §2) has no
`min_length`/`max_length`/`is_unique` fields, so a generic schema cannot
express those rules; special-casing key names in the service would be
hard-coded invention.
**Options**: (a) add optional `min_length`, `max_length`, `is_unique` to
`AttributeDefinition` (schema change, G3 rework — recommended); (b) enforce
VIN/ISBN only in service code keyed by attribute key (fragile, admin edits
break it); (c) defer.
**Recommendation**: (a) before Phase 5 (vehicles/orders matter then).
**Blocks**: Phase 2 full FR-CAT-04 coverage. **Status**: open — Phase 2
validates type/required/enum only; length and VIN uniqueness are not
enforced.

## OQ-33 — Slug regex rejects the seeded `home_appliances`

**Need**: `docs/domain.md` §6 seeds the slug `home_appliances`; `docs/api.md`
§3.4 validates slugs with `^[a-z][a-z0-9-]{2,40}$` (no underscore), which
rejects it.
**Recommendation**: keep the seeded slug (it is the documented data) and
relax the regex to `^[a-z][a-z0-9_-]{2,40}$`.
**Blocks**: Phase 2. **Status**: _Resolved 2026-12-27_ — owner chose to keep
`home_appliances`; api.md §3.4 regex amended.

## OQ-34 — Frontend framework (build brief vs OQ-02)

**Need**: the build brief specifies **Next.js (App Router)**; OQ-02 is
_Resolved 2026-12-26_ as **SPA** ("UI starts in Phase 3"), and ADR-013 keeps
the API on Express. The owner stated on 2026-12-29: Next.js, server-side
rendering, separate deployments for client and server.
**Options**: (a) **Next.js storefront as a separate deployment** calling the
Express `/api/v1` API (amends OQ-02; preserves ADR-013 and all 96 tests;
SSR for catalog/product pages; same-site cookie plan needed for the
`SameSite=Lax` session cookie) — matches the owner's stated shape;
(b) Next.js full-stack (route handlers replace Express) — supersedes
ADR-013, rewrites the HTTP layer and most integration tests;
(c) Next.js BFF proxying Express — two deployments, same-origin cookies
free, one extra proxy layer.
**Recommendation**: **(a)**, formalized as **ADR-014** before frontend code
(AGENTS rule 7). If (b) or (c) is wanted, say so — the cost differs sharply.
**Blocks**: frontend foundation (brief Phase 4) → Phase 3 UI.
**Status**: _Resolved 2026-12-29_ — owner approved Phase 2; ADR-014
Accepted records option **(a)** (Next.js storefront + Express API, separate
deployments); OQ-02 amended in the same change.

## OQ-35 — Auth.js vs ADR-005 (build brief vs accepted ADR)

**Need**: the brief specifies **Auth.js**; ADR-005 (Accepted, OQ-03/OQ-17
resolved) specifies hand-rolled server-side DB sessions with immediate
revocation, double-submit CSRF, and admin-assisted password reset — all
implemented and covered by the auth/authorization test suites.
**Options**: (a) **keep ADR-005** as-is (zero churn; auth module already
satisfies FR-AUTH-01..06; a library can be swapped in later behind the same
module interface); (b) **Auth.js** — natural only if OQ-34 option (b)
(full-stack Next.js) is chosen; supersedes ADR-005, reworks auth module +
tests, and its default cookie/CSRF behavior must be mapped to
`docs/api.md` §1–2 before G4; (c) **Better Auth** — TypeScript library with
MongoDB adapter and DB sessions; fits Express; amends ADR-005 (schema
ownership inside the `auth` module, routes mounted under `/api/v1`, CSRF
parity).
**Recommendation**: **(a)** while Express hosts the API; revisit only
together with OQ-34.
**Blocks**: any auth change. **Status**: open.

## OQ-36 — Brief Phases 6–8 scope vs approved MVP

**Need**: the brief adds **product variants, wishlist, coupons/discounts,
reviews, and Stripe payments** (Phase 8). Current approvals: variants =
OQ-22 open (MVP = no variants); wishlist/reviews/coupons =
`docs/product.md` §5 explicitly post-MVP (also OQ-26); payments = ADR-009
Accepted ("no payments in MVP; any later payment work is **G6**").
**Options**: (a) **keep the approved MVP scope** (recommended — AGENTS
rules 6/8; extras stay in the roadmap Phase 7+ backlog, each entering later
as its own vertical slice with ADR + `product.md` amendment);
(b) add a subset now — each addition needs an owner decision recorded here
first (variants = resolve OQ-22; wishlist/coupons/reviews = amend
`product.md` §5 + new FRs + tests);
(c) add Stripe now — **formal G6 approval** (owner + reviewer), supersedes
ADR-009, roughly doubles the checkout slice (webhooks, idempotency,
refund states, test-mode ops).
**Recommendation**: **(a)** for this build; (b)/(c) only by explicit owner
selection item by item.
**Blocks**: brief Phases 6–8. **Status**: open.

## OQ-37 — Brief tooling (pnpm, Playwright, Docker)

**Need**: the brief specifies **pnpm**, **Playwright**, and **Docker**.
Repo state: npm + `package-lock.json` (AGENTS rule 2 → package/tooling
changes need explicit approval naming package + reason); OQ-21 resolved
vitest + `mongodb-memory-server` and states **no Docker in the dev
environment**; browser/E2E tooling was deferred to Phase 3.
**Options**: (a) **approve Playwright (E2E) + Docker for deployment config
only** (`ops/`, consistent with architecture §8) and **keep npm** — no
lockfile churn (recommended); (b) approve all three including a switch to
pnpm (regenerates the lockfile; all contributor commands change);
(c) defer all tooling until their phases arrive.
**Recommendation**: **(a)**; Playwright lands with the first E2E slice,
Docker with OQ-20 (deployment).
**Blocks**: brief Phase 4 (foundation) / Phase 10 (E2E).
**Status**: open — no packages installed pending approval.
**Update 2026-12-29**: Phase 4 landed the CI baseline
(`.github/workflows/ci.yml`, testing.md §9 steps 1–4) with the existing
npm toolchain. Also awaiting approval under this item: `@vitest/coverage-v8`
(coverage gate, testing.md §8) and a secrets scanner (testing.md §9.4).

## OQ-38 — Documentation filenames (build brief vs existing docs)

**Need**: the brief lists `docs/REQUIREMENTS.md`, `ARCHITECTURE.md`,
`API_DESIGN.md`, `TESTING.md`, `SECURITY.md`, `DATABASE_DESIGN.md`,
`DEPLOYMENT.md`. The repo already has `requirements.md`, `architecture.md`,
`api.md`, `testing.md`, `product.md`, `domain.md`, `roadmap.md`,
`user-stories.md` — cross-referenced from AGENTS.md, all ADRs, and the code
comments; renaming breaks every link (AGENTS rule 9).
**Options**: (a) **keep the existing lowercase names** for the four that
exist and **add only the genuinely missing three** in the same convention —
`docs/database-design.md` (brief Phase 3), `docs/security.md`,
`docs/deployment.md` (recommended); (b) rename everything to the brief's
names — large mechanical churn, all cross-references updated in one change.
**Recommendation**: **(a)**.
**Blocks**: doc updates in later phases. **Status**: open — working
assumption (a) applied from 2026-12-29; no renames performed.
**Update 2026-12-29**: `docs/database-design.md` created (build brief
Phase 3). Remaining: `docs/security.md`, `docs/deployment.md`.

## OQ-39 — Brief module list omits sellers and search

**Need**: the brief's module list (auth, users, products+variants,
categories, inventory, cart, wishlist, coupons, checkout, orders, payments,
reviews, admin) contains **no `sellers` and no `search` module**, but the
approved product is a six-category **marketplace with third-party sellers**
(`product.md` §2/§3, FR-SELL-_, implemented seller onboarding) and search is
the Phase 3 buyer value (FR-SEARCH-01..05).
**Options**: (a) **keep the approved marketplace scope**; the brief's list
is treated as incomplete, and module ownership stays per architecture §2
(users→`auth`, inventory→`catalog`/`orders`, checkout→`orders`) —
recommended; (b) simplify to a single-store (admin-managed) catalog —
requires amending `product.md`, FR-SELL-_, and deciding what happens to the
implemented seller code/tests.
**Recommendation**: **(a)**.
**Blocks**: brief Phase 6+. **Status**: open.

## OQ-40 — Address semantics (order snapshot & default address)

**Need**: `api.md` §4.2 requires `address_id` (owned by the buyer) at
checkout and `domain.md` defines `Address` (incl. `is_default`), but the
`Order` entity stores **no address**, so two behaviors are unspecified:
(1) does the order keep an **immutable snapshot** of the shipping address
(editing/deleting the address later must not alter a placed order — same
principle as line snapshots, FR-ORD-01/NFR-DATA-03), and (2) is at most
one address per user `is_default` (and what breaks if none is)?
**Options for (1)**: (a) snapshot the address fields onto the order at
checkout (recommended — fulfillment must survive address edits);
(b) reference only (order shows current address — drift risk).
**Options for (2)**: (a) enforce single default, auto-clear others on
set (recommended); (b) allow many defaults, first wins; (c) no rule.
**Recommendation**: **(1a) + (2a)**; record as FR-ORD/FR-ADDR amendments
when answered.
**Blocks**: Phase 3 schema (G3) and Phase 4 orders.
**Status**: _Resolved 2026-12-29_ — owner chose **(1a) embedded immutable
`address_snapshot` + (2a) single `is_default` per user (partial unique
index); recorded as **FR-ORD-09**, FR-ADDR-03/04 amendments, `domain.md`
Order/Address rows, and `database-design.md` §4.1/§4.3. G3 signed the
same day (owner + reviewer, solo repository).
