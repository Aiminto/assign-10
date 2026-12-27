# ADR-001: Modular Monolith over Microservices

- **Status**: Accepted
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: `docs/architecture.md`, ADR-004

## Context

MVP must deliver six categories, seller marketplace, and checkout with a small
team and unknown scale. Microservices promise independent scaling but impose
network boundaries, distributed transactions, and operational overhead from
day one. A plain monolith is simple but tends toward tangled code as modules
grow.

## Decision

Build **one deployable application** with strictly enforced internal module
boundaries (`auth`, `catalog`, `search`, `cart`, `orders`, `sellers`, `admin`),
one PostgreSQL database, and a separate static web client.

Boundary enforcement rules:

- Modules communicate only through typed public interfaces (facades).
- Cross-module calls carry an explicit `actor`; no implicit context.
- Shared kernel limited to: money, ids, time, errors, audit, config, db,
  pagination.
- No cross-module table access; each module owns its tables.
- CI lint rule flags imports that violate the boundary map.

## Alternatives considered

| Option                        | Pros                                                                           | Cons                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| **Modular monolith (chosen)** | single transaction across order+stock; one deploy; cheap ops; easy refactoring | boundaries are discipline, not physics                                                         |
| Microservices                 | independent scaling/deploy per team                                            | distributed transactions for checkout; 2–3× ops cost; premature before product-market fit      |
| Serverless functions          | no server management                                                           | awkward multi-step checkout transactions; cold starts; lock-in                                 |
| Off-the-shelf platform        | fastest start                                                                  | six-category attributes + marketplace sellers poorly fit; customization cost compounds (OQ-19) |

## Consequences

- ✅ Checkout is a single ACID transaction (idempotency + stock decrement).
- ✅ Fastest path to a working, testable MVP.
- ⚠️ Scaling is vertical + replicated app tier until a module is extracted.
- ⚠️ Requires the CI boundary check to stay honest.
- **Documented extraction points** (evidence-driven, post-MVP): `search`
  (query load/relevance), `media` (already off-origin), notifications.
  `orders` stays in the monolith longest.

## References

`docs/architecture.md` §1–2, §7 · `docs/roadmap.md` Phase 0
