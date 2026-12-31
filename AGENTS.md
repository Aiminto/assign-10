# AGENTS.md — Project Rules for AI and Human Contributors

Applies to every contributor (human or agent) working in this repository.

## 1. Project context

Multi-category e-commerce platform covering: electronics, furniture, vehicles,
books, fashion, home appliances.

- Product strategy: `docs/product.md`
- Requirements: `docs/requirements.md`
- Domain model: `docs/domain.md`
- Architecture: `docs/architecture.md`
- API contract: `docs/api.md`
- Testing: `docs/testing.md`
- Roadmap: `docs/roadmap.md`
- Decisions: `docs/decisions/` (ADRs)
- Open decisions needing owner approval: `docs/open-questions.md`

**Read `docs/architecture.md` and the relevant ADR before writing code.**

## 2. Hard rules

1. **No application code** until gates **G1** (documentation) and **G2**
   (stack + OQ-01..OQ-05) are closed — see §6. Phase 0 in
   `docs/roadmap.md` ends at exactly those gates.
2. **No package installs** without explicit approval naming the package and reason.
3. **No fabricated files**: never create placeholder/implementation files that
   pretend functionality exists (no empty `service.ts`, no stub controllers).
4. **Do not modify application source** in documentation-only tasks.
5. **Inspect before changing**: read existing files first; never overwrite
   unknown work.
6. **No silent invention** of payment, delivery, tax, legal, or marketplace
   behavior. If it is not in `docs/`, it does not exist. Model the gap, then ask.
7. **No technology choice without trade-offs** written in an ADR.
8. **No new scope**: anything not in the MVP scope of `docs/product.md` goes to
   `docs/open-questions.md` first.
9. **Docs and code stay consistent**: a change to behavior updates the matching
   doc in the same change.
10. **Assumptions are recorded**: every missing fact becomes a numbered item in
    `docs/open-questions.md` plus the ADR/doc that depends on it.

## 3. Coding standards (effective from Phase 1)

- **Language/stack**: see `docs/decisions/ADR-003-technology-stack.md`
  (recommended default pending owner approval).
- **Structure**: one bounded module per business capability
  (`auth`, `catalog`, `search`, `cart`, `orders`, `sellers`, `admin`).
  Modules expose a public interface only; cross-module calls go through that
  interface, never through another module's internals.
- **Naming**: verbs for functions, nouns for types/tables/routes. Consistent
  domain terms from `docs/domain.md` (`Product`, `Listing`, `Order`).
- **Data**: relational schema is the source of truth. Migrations are
  forward-only, reviewed, and reversible-by-migration (no manual DB edits).
- **Money**: integer minor units + ISO-4217 currency code. Never floats.
- **Dates**: store UTC; API exposes ISO-8601 with `Z`.
- **Errors**: typed domain errors mapped to RFC 9457 problem responses
  (see `docs/api.md`). Never leak stack traces or SQL.
- **Comments**: explain _why_, not _what_.
- **Config**: environment-driven, validated at boot, secrets never in code or docs.

## 4. Workflow

1. Pick a vertical slice from `docs/roadmap.md`.
2. Confirm the slice's acceptance criteria in `docs/user-stories.md`.
3. Implement behind the existing module boundaries.
4. Add/extend tests (unit + integration at minimum for new behavior).
5. Run the full test suite and static checks locally.
6. Self-review against §5 and §7 checklists.
7. Open a PR with: what changed, why, test evidence, doc updates, risks.
8. Merge only after required approval (§6).

## 5. Testing requirements

- Every new behavior ships with tests in the same change.
- Unit tests for business rules and validation.
- Integration tests for every API endpoint (happy path + authorization +
  validation failure).
- End-to-end tests only for the vertical's critical journey (see
  `docs/testing.md`).
- Security tests for anything touching auth, roles, or input parsing.
- Coverage floors: `docs/testing.md` §8. Never reduce coverage to pass CI.
- Flaky tests are fixed or deleted, never quarantined silently.

## 6. Approval checkpoints

| #   | Gate                                                               | Approved by      | Blocks    |
| --- | ------------------------------------------------------------------ | ---------------- | --------- |
| G1  | Documentation foundation (this repo state)                         | Owner            | any code  |
| G2  | Stack selection (ADR-003) + `open-questions.md` items OQ-01..OQ-05 | Owner            | Phase 1   |
| G3  | Schema/migration baseline (ADR-004 → ADR-013)                      | Owner + reviewer | Phase 2   |
| G4  | Public API contract freeze for v1 (docs/api.md)                    | Owner + reviewer | Phase 4   |
| G5  | Security review before first production deploy                     | Owner + reviewer | launch    |
| G6  | Any new payment/delivery/tax/legal/marketplace behavior            | Owner            | any phase |

No checkpoint may be skipped by an agent. If blocked, stop and ask.

_Status (2026-12-26): **G1** and **G2** closed by the owner — docs approved,
stack accepted (ADR-003), OQ-01..OQ-05 answered. **G3–G6** remain open.
Phase 1 (identity & access) is implemented and green; stack revised
2026-12-27 to Express + MongoDB (**ADR-013**, OQ-24/OQ-25 resolved);
Phase 2 (catalog core) implemented and green — 96 tests, lint clean
(2026-12-27). Next slice: Phase 3 (discovery), pending G3._

_Build brief (2026-12-29): Phases 1–6 (requirements, architecture, database,
foundation, authentication, core modules) complete — FR-AUTH-07..08 +
FR-ADDR-01..04 added, NFR-DATA-03 corrected for MongoDB, OQ-34..OQ-40
opened (OQ-40 resolved same day: address snapshot + single default →
FR-ORD-09), **ADR-014** (Next.js storefront, separate deployment)
accepted, roadmap mapped to the brief's 10 phases,
`docs/database-design.md` written, foundation audited: CORS allow-list
(`WEB_ORIGINS`, ADR-014), CI (`.github/workflows/ci.yml`, NFR-OPS-03),
graceful shutdown (NFR-OPS-04), auth audited against ADR-005 (parity;
production now requires `COOKIE_SECURE=true`), catalog audited (FR-CAT-05/06
tests added; 109 tests green). **G3 signed 2026-12-29** (owner + reviewer,
solo repo) → discovery unblocked. Pending owner decisions: OQ-35 (Auth.js),
OQ-36 (brief scope incl. Stripe→G6), OQ-37 (pnpm/Playwright/Docker +
coverage/secrets tooling)._

## 7. Pre-merge checklist

- [ ] Change maps to a roadmap phase and a user story.
- [ ] Module boundaries respected; no cross-module internals.
- [ ] Tests added/updated and passing; no coverage regression.
- [ ] Validation, authz, and error mapping covered for new endpoints.
- [ ] Docs updated in the same change.
- [ ] No secrets, no fabricated behavior, no scope creep.
- [ ] New decisions captured as ADRs; new unknowns in `docs/open-questions.md`.
