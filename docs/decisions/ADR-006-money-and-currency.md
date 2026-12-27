# ADR-006: Money as Integer Minor Units with Explicit Currency

- **Status**: Accepted (currency code pending OQ-07)
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: OQ-07, `docs/domain.md` §5.2

## Context

Prices, totals, and stock-related money math appear in products, carts, and
orders. Floating-point money causes rounding defects; storing formatted
strings breaks arithmetic and sorting.

## Decision

- All monetary values are stored as **integer minor units** in `BIGINT`
  columns suffixed `_minor` (`price_minor`, `unit_price_minor`,
  `total_minor`), plus an explicit **ISO-4217 currency code** on the money
  value object.
- API shape: `{ "amount_minor": 199900, "currency": "USD" }`.
- Rounding rule: totals are sums of line totals — no intermediate rounding;
  no percentage math in MVP (no commissions yet, OQ-06).
- **Exactly one currency in the MVP** (OQ-07); cross-currency orders are
  rejected at validation.
- A CI test asserts no float/double column holds monetary values
  (NFR-DATA-01).

## Alternatives considered

| Option                              | Pros                      | Cons                                                                        |
| ----------------------------------- | ------------------------- | --------------------------------------------------------------------------- |
| **Minor units + currency (chosen)** | exact, sortable, standard | must remember unit scale per currency (only relevant if currency set grows) |
| Decimal type                        | human-readable            | slower, easy to misuse, still needs currency semantics                      |
| Floating point                      | none for money            | rounding bugs — prohibited                                                  |
| Currency-agnostic number            | simple                    | silently wrong once a second currency exists                                |

## Consequences

- ✅ Deterministic totals (FR-ORD-03) and exact test assertions.
- ✅ Single-currency assumption is explicit and change-controlled (OQ-07).
- ⚠️ Any future multi-currency work must add conversion, FX rounding, and
  per-currency scale handling — treated as a G6-gated change.

## References

`docs/requirements.md` NFR-DATA-01, FR-ORD-03 · `docs/api.md` §1.3
