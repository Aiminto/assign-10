# Domain Model

Status: approved (G1, 2026-12-26) · Companion: `docs/decisions/ADR-002-shared-product-model.md`
and `ADR-004-persistence-postgresql.md`.

## 1. Model decision (summary)

**One shared product model with flexible, category-defined attributes.**
Core fields that every category shares live in the `product` table; everything
category-specific lives in typed attribute definitions and their values.
A per-category model (six product tables) was rejected: it duplicates
lifecycle, search, cart, and order logic six times and makes cross-category
features expensive (ADR-002).

Consequence: attributes are **data, not schema** — admins can add them without
a deploy (FR-ADMIN-02), at the cost of weaker compile-time guarantees and more
careful validation (mitigated by FR-CAT-04 and typed value columns).

## 2. Entities

| Entity                  | Meaning                                       | Key attributes                                                                                                                                                          |
| ----------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**                | An account with one role                      | id, email (unique, stored lowercased — no `citext` dependency), password_hash, role (`customer`/`admin`), status, created_at                                            |
| **SellerProfile**       | Marketplace presence of a seller user         | id, user_id (1:1), shop_name, status (`pending`/`approved`/`suspended`), approved_by, approved_at                                                                       |
| **Address**             | Shipping/billing address (MVP: shipping only) | id, user_id, line1, line2, city, region, postal_code, country, is_default                                                                                               |
| **Category**            | One of six top-level categories               | id, slug, name, sort_order, status                                                                                                                                      |
| **AttributeDefinition** | A typed, category-scoped attribute            | id, category_id, key, label, data_type (`text`\|`number`\|`boolean`\|`enum`), unit, is_required, is_filterable, enum_values, sort_order                                 |
| **Product**             | A sellable item (shared core)                 | id, seller_id (nullable = first-party), category_id, title, description, condition, price_minor, currency, stock_available, status, created_at, updated_at, archived_at |
| **ProductAttribute**    | Value of one attribute for one product        | id, product_id, attribute_definition_id, value_text, value_number, value_boolean, value_enum                                                                            |
| **Media**               | Product image/attachment                      | id, product_id, kind, url, storage_key, sort_order, status                                                                                                              |
| **Cart / CartLine**     | Server-side per-user cart                     | cart: id, user_id, updated_at; line: id, cart_id, product_id, quantity                                                                                                  |
| **Order**               | A placed purchase                             | id, buyer_id, status, currency, total_minor, idempotency_key, placed_at, updated_at                                                                                     |
| **OrderLine**           | Immutable snapshot of a purchased item        | id, order_id, product_id (nullable if archived), seller_id, title_snapshot, unit_price_minor, quantity, currency                                                        |
| **AuditLog**            | Append-only record of privileged actions      | id, actor_user_id, action, target_type, target_id, request_id, payload_json, created_at                                                                                 |

## 3. Relationships

```
User 1 ── 0..1 SellerProfile
User 1 ── * Address
User 1 ── * Cart 1 ── * CartLine * ── 1 Product
User 1 ── * Order 1 ── * OrderLine * ── 1 Product (reference, nullable)
User 1 ── * AuditLog (as actor)

Category 1 ── * AttributeDefinition
Category 1 ── * Product
Product 1 ── * ProductAttribute * ── 1 AttributeDefinition
Product 1 ── * Media
OrderLine * ── 1 User (seller_id → owner of the product at time of sale)
```

Rules:

- A product belongs to exactly one category (FR-CAT-05).
- A product's seller is fixed at creation; transfers are out of scope.
- Order lines never cascade-delete with products (FR-PROD-06, NFR-DATA-03).
- `ProductAttribute` rows are rewritten whenever the category changes.

## 4. Lifecycle states

### 4.1 Product status

```
draft ──submit──▶ pending_review ──approve──▶ active
  ▲                    │                        │
  └────reject(reason)──┘                        │delist
  ▲                                            ▼
  └──────────────edit──────────────────── inactive
                                                │archive
                                                ▼
                                            archived
```

- Illegal transitions → `422 ILLEGAL_STATE_TRANSITION` (FR-PROD-01).
- Public read allowed only for `active` (FR-PROD-03).
- `archived` is terminal for the seller; admin may restore to `inactive`
  (admin-only escape hatch, documented).

### 4.2 SellerProfile status

`pending → approved → suspended` (admin-controlled). `suspended` blocks new
product submissions and hides the seller's products from public results
(assumption — OQ-16).

### 4.3 Order status

```
awaiting_confirmation ──seller/admin──▶ confirmed ──seller──▶ fulfilled ──system/admin──▶ completed
          │                                  │
          └──buyer/cancel──▶ cancelled ◀──admin(cancel + reason)──┘
```

- `cancelled` is terminal; stock is restored on cancellation (FR-ORD-02,
  FR-ORD-07).
- `completed` reached manually in MVP (no delivery integration — OQ-10).
- **No payment state exists**: MVP does not capture payment (FR-ORD-08).

### 4.4 User status

`active → suspended → active` (admin). Suspension invalidates sessions
immediately (FR-ADMIN-01).

## 5. Business rules (consolidated)

1. **Roles**: `customer < seller < admin`; sellers are customers with an
   approved `SellerProfile`. One role per user in MVP (no dual-role — OQ-17).
2. **Pricing**: `price_minor` is an integer ≥ 0 in a single currency (OQ-07);
   free items allowed (`0`).
3. **Stock**: `stock_available ≥ 0`; decremented atomically at order creation,
   restored on cancellation (FR-ORD-07).
4. **Idempotency**: `(buyer_id, idempotency_key)` unique for 24 h (FR-ORD-02).
5. **Immutability**: order line snapshots are never updated after creation.
6. **Moderation**: only `pending_review → active` requires an admin.
7. **Attribute integrity**: every product has exactly one value per required
   attribute of its category; no orphan values (NFR-DATA-03).
8. **First-party catalog**: `seller_id IS NULL` products are managed by admins
   and behave identically to seller products otherwise.
9. **Audit**: auth, moderation, role/status, and order state changes are
   append-only (NFR-SEC-09).
10. **Deletion**: users and products are never hard-deleted once referenced by
    orders; anonymization per NFR-DATA-05.

## 6. Category-specific attributes

Core (all categories): title, description, condition
(`new|refurbished|used`), price, currency, stock, images, brand _(optional)_.

| Category (slug)     | Attributes (key: type, required, filterable)                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **electronics**     | `brand`: text, req, filterable · `model`: text, req · `warranty_months`: number(months), opt, filterable · `connector`: enum(usb-c, lightning, micro-usb, other), opt, filterable                                                                                                                                                                                 |
| **furniture**       | `material`: enum(wood, metal, fabric, leather, glass, composite), req, filterable · `width_cm`, `depth_cm`, `height_cm`: number(cm), req, filterable (range) · `assembly_required`: boolean, req · `room`: enum(living, bedroom, office, dining, outdoor), opt, filterable                                                                                        |
| **vehicles**        | `vin`: text(17), req, unique · `year`: number, req, filterable · `mileage_km`: number(km), req, filterable (range) · `fuel_type`: enum(petrol, diesel, electric, hybrid, other), req, filterable · `transmission`: enum(manual, automatic), req, filterable · `body_type`: enum(sedan, suv, hatchback, van, truck, other), opt, filterable · `doors`: number, opt |
| **books**           | `isbn`: text(13), req · `author`: text, req, filterable · `publisher`: text, opt, filterable · `publication_year`: number, opt, filterable · `language`: text, req, filterable · `format`: enum(paperback, hardcover, ebook), req, filterable · `page_count`: number, opt                                                                                         |
| **fashion**         | `size`: enum(xs, s, m, l, xl, xxl, 32..42 for footwear), req, filterable · `color`: text, req, filterable · `gender`: enum(men, women, unisex, kids), req, filterable · `material_composition`: text, opt · `season`: enum(spring, summer, autumn, winter, all), opt, filterable                                                                                  |
| **home_appliances** | `brand`: text, req, filterable · `model`: text, req · `energy_rating`: enum(a, b, c, d, e), opt, filterable · `capacity_l`: number(liters), opt, filterable · `installation_required`: boolean, req · `power_watts`: number(W), opt, filterable                                                                                                                   |

Notes:

- Attribute definitions are seeded, then admin-editable (FR-ADMIN-02).
- `enum` values are validated against `enum_values`; unknown values → `422`.
- Units are metadata on the definition; the API sends `{key, value, unit}`.
- Vehicles are treated as goods, not listings-with-features (no VIN history,
  no vehicle registration data — OQ-18).

## 7. Invariants worth stating explicitly

- No price/total is ever computed with floating point (NFR-DATA-01).
- A cart line always references an `active` product at add time; checkout
  revalidates state and stock (FR-CART-02).
- Search index contains only `active` products (FR-SEARCH-01).
- Category changes rebuild `ProductAttribute` rows and re-run required-attr
  validation (FR-CAT-05).
