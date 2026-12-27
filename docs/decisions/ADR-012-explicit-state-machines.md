# ADR-012: Explicit Order and Product State Machines

- **Status**: Accepted
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: `docs/domain.md` §4, `docs/requirements.md` FR-PROD-01, FR-ORD-04

## Context

Products move through moderation and visibility states; orders move through
fulfilment states. Implicit status strings scattered through services cause
invalid transitions, inconsistent stock handling, and untestable behavior.

## Decision

Both lifecycles are **explicit state machines owned by their module**, with:

- A single transition table per entity; every transition names its allowed
  actors (buyer / seller / admin) and side effects.
- Illegal transitions rejected with `422 ILLEGAL_STATE_TRANSITION`
  (never partially applied).
- **Side effects bound to the transition**:
  - `active → inactive|archived` removes the product from public search;
  - order `→ cancelled` restores stock atomically;
  - `draft → pending_review` locks seller edits to allowed fields.
- Transitions are recorded in the audit log with actor, from/to, request id.
- Unit tests enumerate the full table (every allowed and every rejected pair).

**Product**: `draft → pending_review → active → inactive → archived`
(+ `pending_review → draft` on rejection, admin restore `archived → inactive`).
**Order**: `awaiting_confirmation → confirmed → fulfilled → completed`,
terminal `cancelled` (see ADR-009 for the absence of payment states).

## Alternatives considered

| Option                                     | Pros                                                          | Cons                                                         |
| ------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------ |
| **Explicit machines (chosen)**             | testable, auditable, impossible states are rejected centrally | slight upfront modeling                                      |
| Free-form status strings + scattered `if`s | fast initially                                                | illegal states appear in prod; stock side effects get missed |
| Full workflow engine library               | generic                                                       | heavy dependency, indirection for two simple graphs          |
| Event-sourcing                             | complete history                                              | operational and cognitive cost far beyond MVP needs          |

## Consequences

- ✅ FR-PROD-01 / FR-ORD-04 are enforced in exactly one place.
- ✅ Stock restore can never be forgotten (it lives on the transition).
- ⚠️ Adding a state means touching the table, tests, `docs/domain.md`, and
  `docs/api.md` together (AGENTS.md rule 9).

## References

`docs/domain.md` §4 · `docs/requirements.md` FR-PROD-01, FR-ORD-04/06 ·
`docs/testing.md` §2
