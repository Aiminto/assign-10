# Implementation Roadmap

Status: approved (G1, 2026-12-26) · Phase 1 in progress · Principle:
**vertical slices**, ordered by business value and dependency. Each phase ends
with a demonstrable, tested capability — not a layer.

## Phase 0 — Foundation & approvals (no product code)

- Owner approves this documentation set (**G1**), stack (**ADR-003 / G2**),
  and open questions **OQ-01..OQ-05**.
- Repo skeleton decisions only (layout per `docs/architecture.md` §8),
  CI pipeline definition, migration tooling choice.
- **Deliverable**: approved docs, decided stack, CI green on an empty app.
- **Exit**: G2 closed. _Nothing in later phases may start before this._

## Phase 1 — Identity & access (first vertical)

Value: every later feature needs accounts and roles.

- Register/login/logout/session, password policy, role model
  (`customer`, `admin`; seller = approved `SellerProfile`, OQ-17), CSRF,
  rate limiting, audit log foundation.
- Seller profile application + admin approval; admin user management +
  suspension.
- **Stories**: C1, C8 (admin-assisted reset — no email in MVP, OQ-14), S1,
  A3.
- **Tests**: auth suite, session/CSRF security suite, role matrix.
- **Exit criteria**: FR-AUTH-01..06, FR-SELL-03, FR-ADMIN-01 pass; authz
  matrix 100 % covered.

## Phase 2 — Catalog core (seller + admin vertical)

Value: sellers can list; admin governs. Unblocks everything user-visible.

- Categories + attribute definitions (seeded, admin-editable), product CRUD
  with typed attribute validation, media upload (signed URL), full lifecycle
  state machine, moderation queue (approve/reject), soft delete.
- **Stories**: S2, S3, A1, A2.
- **Tests**: catalog integration suite, state-machine units, moderation flow,
  upload security.
- **Exit criteria**: FR-CAT-01..06, FR-PROD-01..06, FR-ADMIN-02 pass;
  **G3 (schema baseline)** closed.

## Phase 3 — Discovery (buyer value #1)

Value: buyers can actually find products.

- Public product list + detail, search endpoint, category/price/attribute
  filters with numeric ranges, pagination + sorting, empty states.
- **Stories**: C2, C3, C4.
- **Tests**: search suite (incl. only-`active`, AND filters), performance
  baseline at 100k products (NFR-PERF-01/04).
- **Exit criteria**: FR-SEARCH-01..05 pass; perf baseline recorded.

## Phase 4 — Cart & checkout (revenue vertical)

Value: the platform can take orders — the core business transaction.

- Server-side cart, checkout, order placement with idempotency + atomic stock
  decrement, order state machine, buyer order views/cancellation, order
  snapshots.
- **Explicitly excluded**: payment capture (ADR-009), shipping rates (OQ-10).
- **Stories**: C5, C6, C7.
- **Tests**: orders suite incl. concurrency and idempotency replay;
  **G4 (API contract freeze)** closes at the end of this phase.
- **Exit criteria**: FR-CART-01..04, FR-ORD-01..08 pass end-to-end.

## Phase 5 — Seller & admin operations

Value: the marketplace becomes operable day-to-day.

- Seller dashboard (their products, stock edits, their orders, fulfilment
  transitions), admin metrics, audit-log viewer, order management views.
- **Stories**: S4, A4.
- **Tests**: cross-tenant suite, metrics accuracy, audit completeness.
- **Exit criteria**: FR-SELL-01..02, FR-ORD-05..06, FR-ADMIN-03..04 pass.

## Phase 6 — Hardening & launch

Value: production readiness.

- Performance suite run (all NFR-PERF), security review (**G5**), load test,
  backup/restore drill (NFR-SCAL-03), observability (logs, metrics, alerts),
  error handling polish, responsive/a11y pass (NFR-UX-01..03), legal content
  supplied by owner (OQ-13).
- **Exit criteria**: all NFRs verified; G5 signed; rollback drill ≤ 5 min.

## Phase 7+ — Post-MVP (backlog only, needs owner approval)

Payment integration · delivery/shipping rates & tracking · tax · reviews ·
promotions · wishlist · multi-currency/i18n · returns/RMA · recommendations ·
deeper taxonomy · messaging · fraud tooling.
Each starts with an ADR and an update to `docs/product.md` scope.

## Dependency graph

```
Phase 0 ──▶ Phase 1 ──▶ Phase 2 ──▶ Phase 3 ──▶ Phase 4 ──▶ Phase 5 ──▶ Phase 6 ──▶ Phase 7+
```

- Phase 3 and Phase 4 both depend on Phase 2; 3 can run in parallel with 4's
  early work only if Phase 1+2 are done (search needs catalog; checkout needs
  cart+catalog, not search).
- Phase 5 needs Phase 4 (orders) and Phase 2 (products).
- No phase may skip its exit criteria; open questions block their phases
  (see `docs/open-questions.md`).

## Milestone → approval gate map

| Milestone                                         | Gate        |
| ------------------------------------------------- | ----------- |
| End of Phase 0                                    | G1 + G2     |
| End of Phase 2                                    | G3          |
| End of Phase 4                                    | G4          |
| End of Phase 6                                    | G5 → launch |
| Any payment/delivery/tax/legal/marketplace change | G6          |

## Build-brief phase mapping (2026-12-29)

The owner's 10-phase build brief maps onto this roadmap as follows. The
**roadmap stays authoritative** for ordering (vertical slices, gates); the
brief's phases are re-expressed here so nothing is silently skipped or
double-tracked.

| Brief phase             | Roadmap equivalent                         | Notes                                                                                                                       |
| ----------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 1 — Requirements        | Phase 0 (done) + this mapping              | ✅ done 2026-12-29: OQ-34..40, FR-AUTH-07..08, FR-ADDR-01..04                                                               |
| 2 — Architecture        | Phase 0 (done) + ADR-014                   | ✅ done 2026-12-29                                                                                                          |
| 3 — Database            | Phase 2 exit (**G3**) + Phase 4 schema     | ✅ **G3 signed 2026-12-29** (OQ-40 resolved: snapshot + single default; FR-ORD-09); cart/orders land with their slices      |
| 4 — Foundation          | Phase 0 (done) for `app/`; `web/` skeleton | ✅ done 2026-12-29: CORS (ADR-014), CI (NFR-OPS-03), graceful shutdown; `web/` scaffold + tooling still OQ-37               |
| 5 — Authentication      | Phase 1                                    | ✅ done (ADR-005; audited 2026-12-29 — COOKIE_SECURE enforced in prod; Auth.js question = OQ-35)                            |
| 6 — Core modules        | Phase 2 (✅) + Phase 3 + Phase 4           | ✅ catalog audited 2026-12-29 (FR-CAT-05/06 tests added); G3 signed → discovery unblocked; variants/wishlist gated by OQ-36 |
| 7 — Checkout and orders | Phase 4                                    | incl. idempotency, stock, state machine; closes **G4**                                                                      |
| 8 — Payments (Stripe)   | Phase 7+ backlog                           | ⛔ ADR-009 — **G6** required first (OQ-36)                                                                                  |
| 9 — Frontend            | Phase 3 UI + Phase 5 dashboards            | Next.js storefront per ADR-014                                                                                              |
| 10 — Quality assurance  | Phase 6 (hardening) + per-slice tests      | AGENTS §5: tests ship **with each slice**, not only at the end                                                              |
