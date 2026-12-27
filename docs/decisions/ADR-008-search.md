# ADR-008: Database-Native Search for the MVP

- **Status**: Accepted (revisit on measured evidence) — **implementation
  amended 2026-12-27 by ADR-013**: MongoDB `$text` index replaces Postgres
  GIN; module boundary unchanged
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: ADR-004, ADR-013, `docs/architecture.md` §6

## Context

Buyers need text search plus category/price/attribute filters over `active`
products only, at p95 ≤ 400 ms with ~100k products (NFR-PERF-01).
Options: native PostgreSQL full-text search, external search engine,
third-party hosted search.

## Decision

Implement search **inside PostgreSQL**:

- GIN full-text index on title + description (+ a generated weight favoring
  title matches, FR-SEARCH-01).
- B-tree/GIN indexes on `status`, `category_id`, `price_minor`, seller, and
  the typed attribute value columns used by filters.
- `search` module owns the query and exposes `search(q, filters, page)` —
  callers are unaware of the implementation.

## Alternatives considered

| Option                        | Pros                                                                               | Cons                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Postgres FTS (chosen)**     | zero extra systems; strongly consistent with CRUD (no index lag); one backup story | weaker relevance tuning; no typo tolerance/facets at scale                    |
| Elasticsearch/OpenSearch      | great relevance, facets, typo tolerance                                            | second system to run/sync before it is justified; dual-write consistency risk |
| Hosted search (Algolia-class) | fast to build, great UX                                                            | cost, vendor lock-in, data egress, still needs a sync path                    |
| LIKE/ILIKE scan               | trivial to write                                                                   | does not meet performance targets beyond toy data                             |

## Consequences

- ✅ No sync jobs: an approved product is searchable in the same transaction
  (consistency by construction).
- ✅ Filters and text share one query plan; one store to back up.
- ⚠️ Relevance is basic — acceptable until measured otherwise.
- **Revisit trigger**: query p95 > 400 ms at target volume _after_ indexing
  and query tuning, or a product requirement for typo tolerance/facets.
  Revisit = swap the `search` module internals only (ADR-001 boundary), with
  a new ADR.

## References

`docs/requirements.md` FR-SEARCH-01..05, NFR-PERF-01/04 ·
`docs/architecture.md` §6–7
