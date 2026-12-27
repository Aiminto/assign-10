# ADR-013: Express + MongoDB Stack Revision

- **Status**: **Accepted 2026-12-27 (owner decision)** — supersedes ADR-004;
  amends ADR-003 (query layer), ADR-005 (session storage), ADR-008 (search
  implementation)
- **Date**: 2026-12-27
- **Gate**: G3 (schema baseline now derived from this ADR)
- **Related**: OQ-24, OQ-25, ADR-001, ADR-002, ADR-003, ADR-004, ADR-005,
  ADR-008

## Context

A build directive requested the backend on **Node.js + Express + MongoDB**
with a feature-based modular layout. The owner approved switching the
persistence engine to MongoDB and porting the HTTP layer to Express
(answers to OQ-24 and OQ-25, 2026-12-27). ADR-004 had selected PostgreSQL
and explicitly rejected a document store; the existing Fastify + Kysely
implementation of Phase 1 is green (56 tests) but is being ported.

## Decision

1. **MongoDB is the system of record**, accessed through **mongoose**
   (schemas, validators, indexes).
2. **Express** is the HTTP framework (permitted by ADR-003's
   "Express/Fastify class"); Fastify and its plugins are removed once the
   port is green.
3. **Schema baseline** lives in mongoose models: collection/document
   validation, compound and unique indexes, `timestamps: true`.
4. **Migrations** become idempotent **index/seed scripts** run at boot and
   in tests (forward-only in spirit: no destructive edits; NFR-DATA-04
   intent preserved).
5. **Atomicity**: multi-document transactions (checkout: order + stock +
   idempotency key) require a **replica set**. Local dev and tests run a
   single-node replica set (`mongodb-memory-server` in tests); production
   must be a replica set. Sessions/transactions use mongoose
   `session.withTransaction`.
6. **Money** stays integer minor units + ISO-4217 (ADR-006) stored as
   BSON int64/double-safe integers — validated as integers ≤ 1e9
   (`docs/api.md` §3.5), so no float precision risk (NFR-DATA-01).
7. **Search** (ADR-008) is implemented with MongoDB `$text` indexes over
   title + description plus indexed filter fields — same module boundary,
   swapped internals.

## Alternatives considered

| Option                              | Pros                                                                                    | Cons                                                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Express + MongoDB (chosen)**      | owner-approved; flexible attributes fit document model; mongoose gives schema + indexes | transactions need replica set; loses SQL/FK referential integrity (by-convention integrity); full rewrite |
| Keep Fastify + PostgreSQL           | zero churn, ACID without replica-set constraint                                         | rejected by owner decision (OQ-24/OQ-25)                                                                  |
| Express + PostgreSQL                | framework swap only, keeps SQL                                                          | rejected by owner decision on persistence                                                                 |
| Mongoose vs native `mongodb` driver | mongoose: declarative schemas/validation/indexes, less boilerplate                      | ODM abstraction; escape hatch = `collection.watch/aggregation` (acceptable)                               |

## Consequences

- ✅ Attribute documents and category-scoped flexible data map naturally to
  documents (ADR-002 goal preserved: shared core + typed attributes).
- ✅ Single language, single store; no sync jobs (search = same store).
- ⚠️ **Referential integrity is by convention**: `seller_id`,
  `category_id`, `product_id` references are enforced in services, not by
  foreign keys. Every read path must tolerate a dangling reference
  (order-line snapshots already do — domain §3).
- ⚠️ **Checkout must run inside a transaction on a replica set**; a
  standalone `mongod` cannot satisfy FR-ORD-07. Environments without a
  replica set are not supported.
- ⚠️ Phase 1 was rewritten (HTTP layer + data layer); the API contract
  (`docs/api.md`) is unchanged, so clients are unaffected.
- ⚠️ G3 (schema baseline) now covers mongoose schemas + index scripts.

## References

`docs/open-questions.md` OQ-24, OQ-25 · `docs/architecture.md` ·
`docs/testing.md` §7 · `AGENTS.md` §6 (G3)
