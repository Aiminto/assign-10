# ADR-010: No Caching Layer in the MVP

- **Status**: Accepted (revisit on measured evidence)
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: ADR-005, ADR-008, `docs/architecture.md` §6

## Context

Sessions, product reads, and search are the hot paths. The tempting default
is to add Redis immediately for sessions and caches. That introduces a
second system, cache invalidation logic, and a new failure mode before any
hotspot is measured.

## Decision

- **No Redis/memcached/in-process cache in the MVP.**
- Sessions live in PostgreSQL (ADR-005) — keeps app instances stateless and
  horizontally scalable without a shared cache.
- Product/search reads hit PostgreSQL with proper indexes (ADR-004/008).
- Cache-aside is only introduced after profiling shows a specific hotspot,
  and only **inside a module** behind its existing interface, with an ADR.

## Alternatives considered

| Option                       | Pros                                                                | Cons                                                          |
| ---------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| **No cache (chosen)**        | one less system; no invalidation bugs; strong consistency trivially | higher DB read load                                           |
| Redis from day one           | faster reads; shared sessions                                       | invalidation correctness, ops burden, another failure mode    |
| In-process cache             | fastest                                                             | breaks stateless scaling (NFR-SCAL-01) with multiple replicas |
| CDN caching of API responses | cheap at edge                                                       | invalidation complexity for personalized/cart data            |

## Consequences

- ✅ Read path correctness and testability are simple; consistency with
  search is by construction.
- ✅ Scaling stays "add app replicas + tune indexes" (architecture §7).
- ⚠️ If read load approaches NFR-PERF-03 limits, the first lever is read
  replicas/CDN for anonymous reads, then targeted cache — each with an ADR.

## References

`docs/requirements.md` NFR-PERF-01/03, NFR-SCAL-01 ·
`docs/architecture.md` §6–7
