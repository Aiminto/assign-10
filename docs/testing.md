# Testing Strategy

Status: approved (G1, 2026-12-26) · Companion: `docs/requirements.md` (verification map),
`AGENTS.md` §5 (rules).

## 1. Principles

1. Tests are part of every change (AGENTS.md §5); no merging without them.
2. Test behavior and business rules, not implementation details.
3. The pyramid: many unit → fewer integration → few E2E. Never invert it.
4. Tests must be deterministic, isolated, and parallel-safe; a flaky test is a
   failed test.
5. Every test failure maps to a requirement ID — otherwise the test is
   probably testing the wrong thing.

## 2. Unit tests

**Scope**: pure business logic with no I/O — state machines, money math,
validation rules, authorization decisions, attribute typing.

| Target                               | Examples                               | Requirement IDs        |
| ------------------------------------ | -------------------------------------- | ---------------------- |
| Product state machine                | legal/illegal transitions              | FR-PROD-01             |
| Order state machine                  | transitions + stock restore            | FR-ORD-04, FR-ORD-06   |
| Money                                | totals, no float, currency uniformity  | FR-ORD-03, NFR-DATA-01 |
| Attribute validation                 | missing/type mismatch/enum             | FR-CAT-03, FR-CAT-04   |
| Password policy, email normalization | strength, case-insensitive uniqueness  | FR-AUTH-01             |
| Pagination/filter parsing            | limit clamp, sort allow-list, `attr_*` | FR-SEARCH-04           |

**Style**: table-driven where possible; one assertion theme per case; name =
behavior ("rejects order cancel after confirm").

## 3. Integration tests

**Scope**: HTTP endpoint → module → real database (test container/sandbox),
run per module and per route group. This is the bulk of the suite.

Minimum per endpoint (FR coverage):

1. happy path → correct status + body shape
2. authentication missing → `401`
3. authorization wrong role → `403`; wrong owner → `404`
4. validation failure → `422` with `code` + `field`
5. state conflict → `409` / `422` as specified

Critical suites:

| Suite        | Covers                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------- |
| Auth         | register/login/logout/session expiry/uniform 401 (FR-AUTH-01..06)                             |
| Catalog      | CRUD, moderation queue, illegal transitions (FR-CAT, FR-PROD)                                 |
| Search       | filters AND-combined, numeric range, only `active`, empty → 200 (FR-SEARCH)                   |
| Cart         | stock limits, quantity rules, persistence across login (FR-CART)                              |
| Orders       | idempotency replay, atomic stock decrement, snapshot immutability, total math (FR-ORD-01..08) |
| Cross-tenant | seller A never sees seller B's products/orders (FR-SELL-01)                                   |
| Admin        | role changes, suspension invalidates sessions, audit rows written (FR-ADMIN)                  |
| Concurrency  | two checkouts for last unit → exactly one 201 (FR-ORD-07)                                     |

Migrations run from scratch on every suite run (NFR-DATA-04).

## 4. End-to-end tests

**Scope**: real browser against a locally running stack; small number, high
value. One test per critical journey in `docs/user-stories.md`:

| Journey           | Story  | Assertion focus                                    |
| ----------------- | ------ | -------------------------------------------------- |
| Buyer purchase    | C1→C6  | search → detail → cart → order confirmation        |
| Buyer tracking    | C7     | cancel before confirmation, stock restored         |
| Seller listing    | S1→S2  | submit → admin approve → product visible in search |
| Seller fulfilment | S4     | confirm → fulfil → buyer sees status               |
| Admin moderation  | A1, A3 | reject with reason, suspend user, audit visible    |

Rules: E2E tests never assert on CSS classes or pixel positions; they assert
on user-visible text and API-visible state. Run on CI per merge to main; full
suite nightly.

## 5. Security testing

| Layer                  | Tooling/approach                                                          | Gate                                          |
| ---------------------- | ------------------------------------------------------------------------- | --------------------------------------------- |
| Static analysis (SAST) | linter + security rules in CI                                             | no high/critical (NFR-SEC-07)                 |
| Dependency scan        | lockfile audit in CI                                                      | no known critical CVEs; exceptions documented |
| Secrets scanning       | pre-commit + CI                                                           | zero findings (NFR-SEC-06)                    |
| Authz tests            | dedicated suite: every endpoint × every role (matrix in `docs/api.md` §4) | 100 % of endpoints covered                    |
| Injection              | parameterized-query check + fuzz inputs (`'`, `--`, null bytes)           | no 500s, no data leakage                      |
| Session/CSRF           | cookie flags, CSRF rejection, session invalidation after logout/suspend   | FR-AUTH-03, NFR-SEC-02                        |
| Rate limiting          | burst login/API attempts                                                  | `429` + `Retry-After` (NFR-SEC-08)            |
| Uploads                | wrong type, oversized, double extension                                   | rejected (`415`/`413`)                        |
| Payload limits         | >100 KB body, >50 attributes                                              | rejected (NFR-SEC-04)                         |

Run: on every PR (fast subset) + full pass before G5.

## 6. Performance testing

| Test           | Scenario                                                     | Target                                  |
| -------------- | ------------------------------------------------------------ | --------------------------------------- |
| Read load      | search + product detail, 100k products, 100 concurrent users | p95 ≤ 400 ms / ≤ 300 ms (NFR-PERF-01)   |
| Sustained read | 500 rps mixed reads for 10 min                               | error rate ≤ 0.1 % (NFR-PERF-03)        |
| Checkout       | place order with stock decrement under load                  | p95 ≤ 800 ms (NFR-PERF-02)              |
| Growth check   | same suite at 10k vs 100k rows                               | ≤30 % latency degradation (NFR-PERF-04) |

Run: nightly and before any release candidate; results recorded in the PR that
changes schema or query patterns. Failure → index/query fix, not target
loosening (targets change only via ADR + owner approval).

## 7. Test data & environments

- **Fixtures**: seeded six categories + attribute definitions (mirroring
  `docs/domain.md` §6) + a small fixed product set; no hand-crafted data in
  assertions.
- **Isolation**: each test gets its own DB/schema; transactions rolled back or
  recreated per test.
- **Determinism**: fixed clock/UUID injection in tests; no reliance on real
  time except dedicated expiry tests.
- **Environments**: local (dev compose), CI (ephemeral containers), staging
  (production-like, no real personal data).
- **Integration database**: tests run against **mongodb-memory-server**, an
  in-memory MongoDB (single-node replica set, so transactions work), because
  the development environment has no Docker/PostgreSQL (OQ-21, pattern
  unchanged by ADR-013). Set `MONGODB_URI` to run the same suite against a
  real MongoDB. It is dev/test-only — production always uses MongoDB
  (ADR-013).

## 8. Coverage & quality gates

| Gate                             | Threshold                                                          | Enforced                                 |
| -------------------------------- | ------------------------------------------------------------------ | ---------------------------------------- |
| Unit + integration line coverage | ≥ 80 % overall, ≥ 90 % for `orders`, `auth`, `catalog` state logic | CI fails below floor                     |
| Endpoint authorization coverage  | 100 % of endpoints × role matrix                                   | CI check                                 |
| Requirement traceability         | every FR/NFR ID appears in at least one test name or tag           | review + CI grep                         |
| Flakiness                        | 0 tolerated across 3 consecutive CI runs                           | rerun policy: max 1 auto-rerun, then fix |
| Performance                      | §6 targets                                                         | nightly job, blocks release              |

Coverage floors may never be lowered to make CI green (AGENTS.md §5).

## 9. CI pipeline (per push)

1. lint + type check + format check
2. unit tests
3. migration from scratch + integration tests
4. security subset (SAST, deps, secrets)
5. build artifact
6. main branch: E2E + nightly performance job

**Status (2026-12-29)**: steps 1–4 run on every push via
`.github/workflows/ci.yml` (static checks, unit + integration suites, and a
lockfile dependency audit; eslint is the current SAST stand-in). Deferred
with their tooling (**OQ-37**): step 5 (no build step exists yet — the API
runs from source; the artifact will be the Docker image), step 6 (Playwright
E2E + nightly performance), the §8 coverage gate (`@vitest/coverage-v8` not
yet approved) and secrets scanning (scanner not yet approved).
