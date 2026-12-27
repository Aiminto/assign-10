# ADR-003: Initial Technology Stack (Recommended Default)

- **Status**: **Accepted 2026-12-26 (owner approval at G2)**
- **Date**: 2026-12-26
- **Gate**: G2
- **Related**: OQ-01, OQ-02, OQ-21, ADR-004, ADR-011

## Context

No stack is chosen yet. AGENTS.md rule 7 forbids choosing technology without
documented trade-offs; this ADR records the options and a recommendation that
the owner may accept or replace.

## Decision (recommended)

| Concern          | Recommendation                                             | Why                                                                                       |
| ---------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Language         | TypeScript (strict)                                        | one language for API and web; strong typing for money/state machines; largest hiring/pool |
| Runtime          | Node.js LTS                                                | mature async I/O model fits request-driven API; excellent test tooling                    |
| Web framework    | Minimal, unopinionated router (e.g. Express/Fastify class) | small surface, easy to audit; avoids framework lock-in for a modular monolith             |
| Validation       | Schema-first validator at the HTTP boundary                | one place for FR-* validation, generates OpenAPI later                                    |
| ORM/query        | Query builder or lightweight ORM with raw-SQL escape hatch | keeps SQL explicit (NFR-SEC-05), avoids magic migrations                                  |
| Migrations       | Forward-only SQL files, run in CI                          | NFR-DATA-04, reviewable                                                                   |
| Test runner      | Ecosystem-native runner + containerized Postgres           | `docs/testing.md` gates                                                                   |
| Lint/format/type | Static checks in CI                                        | NFR-OPS-03                                                                                |

### Trade-offs vs alternatives (OQ-01)

| Stack                                  | Strengths                                                                                                   | Weaknesses                                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Node.js + TypeScript (recommended)** | one language end-to-end; fast iteration; huge ecosystem for auth/validation/tests; async fits I/O-bound API | CPU-bound work (image processing, heavy compute) needs offloading; dependency supply-chain risk requires scanning (NFR-SEC-07) |
| Python (Django/FastAPI)                | rapid development, batteries-included admin (nice for the admin workspace), strong data tooling             | async/typing discipline varies; admin framework couples app to conventions we deliberately modularize                          |
| Java/Kotlin (Spring)                   | strongest long-term maintainability, enterprise security maturity                                           | heavier ceremony; slower MVP iteration; JVM deploys are larger/slower to start                                                 |
| Go                                     | simple, fast, excellent concurrency, small binaries                                                         | fewer batteries for admin/ORM/migrations; slower feature velocity for a small team                                             |
| Ruby on Rails                          | fastest CRUD scaffolding                                                                                    | weaker typing for money/state invariants; async/performance ceilings                                                           |

**Decision rule**: if the team's primary language is not TypeScript, the
runner-up becomes the default — the architecture (ADR-001) is
stack-agnostic.

## Explicitly deferred

- **Frontend**: SPA vs SSR → OQ-02 (recommendation: SPA).
- **Hosting**: managed containers + managed Postgres → OQ-20.
- **CI/test tooling specifics**: OQ-21 (must meet `docs/testing.md` gates).

## Consequences

- ✅ Single-language codebase, wide tooling, low ceremony.
- ⚠️ Requires strict lint/boundary rules to keep the monolith clean.
- ⚠️ Supply-chain scanning becomes a mandatory CI gate (NFR-SEC-07).

## References

OQ-01 · OQ-02 · OQ-21 · `docs/architecture.md` §8 · `AGENTS.md` §3
