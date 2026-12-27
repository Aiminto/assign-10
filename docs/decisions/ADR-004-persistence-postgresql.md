# ADR-004: PostgreSQL as System of Record

- **Status**: **Superseded 2026-12-27 by `ADR-013-express-mongodb.md`**
  (owner decision — MongoDB is now the system of record; see OQ-24)
- **Date**: 2026-12-26
- **Gate**: G3
- **Related**: ADR-002, ADR-008, `docs/domain.md`, ADR-013

## Context

The domain needs transactions (order + stock decrement + idempotency),
referential integrity, typed filtering over flexible attributes, and JSON only
where genuinely useful. Candidates: PostgreSQL, MySQL, a document store, a
search-first store.

## Decision

Use **PostgreSQL** as the only system of record.

- Forward-only, versioned SQL migrations; applied from scratch in CI.
- Foreign keys everywhere; money as `BIGINT` minor units (ADR-006).
- Attribute values use typed columns with indexes on filterable ones
  (`value_number`, `value_text`) — supporting ADR-002.
- Full-text search via native GIN indexes powers MVP search (ADR-008).
- Point-in-time recovery: RPO ≤ 15 min, RTO ≤ 60 min (NFR-SCAL-03).
- Separate DB roles: migration role vs least-privilege app role.

## Alternatives considered

| Option                                                   | Pros                                                                                                                            | Cons                                                                                           |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **PostgreSQL (chosen)**                                  | ACID + strong consistency; JSONB for rare flexible needs; excellent full-text + range indexing; one tool covers CRUD and search | vertical scaling first; no built-in distributed mode                                           |
| MySQL/MariaDB                                            | familiar, managed everywhere                                                                                                    | weaker JSON/full-text/range capabilities for our filter model                                  |
| Document store (Mongo-class)                             | flexible attributes for free                                                                                                    | no cross-document transactions where we need them; referential integrity by convention         |
| Search-first store (Elastic/OpenSearch class) as primary | great search                                                                                                                    | cannot be the source of truth; adds a second system before it is needed (deferred via ADR-008) |

## Consequences

- ✅ Checkout is a single ACID transaction (ADR-001).
- ✅ Search and CRUD share one store → no sync jobs in MVP.
- ⚠️ Attribute-filter indexes must be added deliberately as filters ship
  (NFR-PERF-04).
- ⚠️ Revisit only with measured evidence: read replicas, then search engine
  extraction (architecture §7).

## References

`docs/domain.md` · `docs/requirements.md` NFR-DATA-01..04, NFR-SCAL-03 ·
`docs/roadmap.md` Phase 2 (G3)
