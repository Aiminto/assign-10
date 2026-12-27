# ADR-002: Shared Product Model with Category-Defined Flexible Attributes

- **Status**: Accepted
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: `docs/domain.md`, ADR-004

## Context

The platform spans six categories with genuinely different attributes
(VIN/mileage vs ISBN/page count vs size/color). Options were: separate tables
per category, a single table with all columns, or a shared core plus typed
attribute definitions/values.

## Decision

**One `product` table** holds the shared core (title, description, condition,
price, currency, stock, status, seller, category). **Category-specific data**
lives in `attribute_definition` (typed, category-scoped, admin-editable) and
`product_attribute` values stored in **typed value columns**
(`value_text`, `value_number`, `value_boolean`, `value_enum`) — a controlled
EAV, not free-form JSON.

Rules (see `docs/domain.md` §5–7):

- required/type/enum validation enforced server-side on every write;
- a product has exactly one value per required attribute of its category;
- filters on `value_number` use numeric comparison (FR-SEARCH-03);
- category change rebuilds attribute rows and revalidates.

## Alternatives considered

| Option                                      | Pros                                                                                                              | Cons                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Shared core + typed attributes (chosen)** | one lifecycle/search/cart/order path; admin can add attributes without a deploy (FR-ADMIN-02); schema stays small | weaker compile-time guarantees; validation must be explicit; joins for attribute filters              |
| Six category tables                         | strongest typing, simplest queries                                                                                | duplicates every lifecycle, search, cart and order rule ×6; cross-category features become migrations |
| Single wide table with all columns          | one join                                                                                                          | 40+ mostly-empty columns; changes need deploys; category bloat                                        |
| JSON-only attributes                        | maximum flexibility                                                                                               | no reliable constraints/indexes; filtering and validation become application-side guesswork           |

## Consequences

- ✅ Adding a category attribute is data + a test, not a migration + deploy.
- ✅ Search, cart, orders are category-agnostic.
- ⚠️ Attribute queries need care (typed columns + indexes, see ADR-004).
- ⚠️ Every write path must run the attribute validator (FR-CAT-03/04).
- **Rejected**: per-category product models — would require a new ADR and a
  documented justification (AGENTS.md rule 7).

## References

`docs/domain.md` §1, §6 · `docs/requirements.md` FR-CAT-01..06
