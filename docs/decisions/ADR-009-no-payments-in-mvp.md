# ADR-009: No Payment Processing in the MVP

- **Status**: **Accepted 2026-12-26 (owner approval at G2 / OQ-05)**
- **Date**: 2026-12-26
- **Gate**: G2 (and G6 if payments are introduced later)
- **Related**: OQ-05, OQ-06, OQ-08, `docs/domain.md` §4.3

## Context

A real marketplace eventually needs payments. Integrating a gateway now would
add PCI scope, webhooks, refunds/chargebacks, failure states, and settlement
— large surface area before the core buying/selling loop is validated.
But payment behavior must never be invented silently (AGENTS.md rule 6).

## Decision

The MVP **places orders without capturing any payment**:

- No card/bank data is collected anywhere; no payment fields exist in the API.
- Order lifecycle has **no payment states**:
  `awaiting_confirmation → confirmed → fulfilled → completed`, plus
  `cancelled` (FR-ORD-04).
- Orders display `payment: not_processed` so buyers are not misled
  (FR-ORD-08).
- Settlement between buyer and seller happens **outside the platform**
  (assumption — owner must confirm, OQ-05).
- The `orders` module keeps a **`PaymentPort` seam**: a future gateway
  implements it (create intent, confirm, webhook, refund) and adds states via
  a new ADR without restructuring order placement.

## Alternatives considered

| Option                                       | Pros                                                            | Cons                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **No payments (recommended)**                | smallest MVP; no PCI scope; validates catalog/cart/orders first | orders are not self-serve-payable; revenue not captured                                    |
| Gateway now (hosted checkout)                | complete buyer journey                                          | PCI/SAQ work, webhook/idempotency design, refunds, test-mode ops — roughly doubles Phase 4 |
| Manual "invoice" flow with fake payment step | looks complete                                                  | fabricates behavior that does not exist — prohibited                                       |
| Crypto/manual bank transfer UI               | low integration cost                                            | still payment behavior; legal/compliance questions (G6)                                    |

## Consequences

- ✅ Phase 4 stays focused on idempotency, stock, and state correctness.
- ✅ No payment data → smaller security/compliance surface for G5.
- ⚠️ The MVP cannot demonstrate end-to-end revenue; buyers/sellers settle
  offline — must be clearly communicated in the UI.
- ⚠️ Payments later = new ADR + G6 approval + order-state extension.

## References

`docs/product.md` §5 · `docs/requirements.md` FR-ORD-04/08 ·
`docs/user-stories.md` C6 · `docs/roadmap.md` Phase 4, Phase 7
