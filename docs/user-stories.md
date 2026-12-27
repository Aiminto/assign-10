# User Stories & Acceptance Criteria

Status: approved (G1, 2026-12-26) · Format: As a …, I want …, so that …
Each story maps to requirements in `docs/requirements.md` and a phase in
`docs/roadmap.md`. AC = acceptance criteria (Given/When/Then).

## 1. Customer (buyer) journeys

### C1 — Register and sign in

_As a buyer, I want to create an account and sign in, so that I can check out
and track my orders._

- FR-AUTH-01, FR-AUTH-02, FR-AUTH-04
- AC1: Given a unique email and a valid password, when I submit registration,
  then I am signed in and see my account page.
- AC2: Given an email already registered, when I submit, then I see
  "Email already in use" and no account is created.
- AC3: Given a weak password, when I submit, then I see which rule failed.
- AC4: Given a valid session, when I return within 14 days, then I am still
  signed in; after logout the same cookie is rejected.

### C2 — Browse a category

_As a buyer, I want to open a category and see its products, so that I can
explore without knowing exact terms._

- FR-CAT-01, FR-SEARCH-02, FR-SEARCH-04
- AC1: Given I open "Furniture", when data loads, then I see only active
  furniture products with pagination controls.
- AC2: Given no matching products, when I open a filtered view, then I see an
  empty state with a way to clear filters (not an error page).

### C3 — Search and filter

_As a buyer, I want to search and narrow by price and category attributes, so
that I find the right item quickly._

- FR-SEARCH-01, FR-SEARCH-02, FR-SEARCH-03
- AC1: Given the query "gaming laptop", when results return, then title matches
  rank above description-only matches.
- AC2: Given I filter vehicles by `year >= 2018` and price ≤ 20,000, then all
  results satisfy both, with numeric (not lexicographic) year ordering.
- AC3: Given active and draft products exist, then only active ones appear.

### C4 — Product detail

_As a buyer, I want full product information with images and attributes, so
that I can decide to buy._

- FR-CAT-06, FR-PROD-03
- AC1: Given an active product, when I open it, then I see core fields, all
  category attributes, images, price, stock, and condition.
- AC2: Given a non-active product, when I open its URL, then I receive 404.

### C5 — Cart management

_As a buyer, I want to add, change, and remove items, so that I can prepare an
order._

- FR-CART-01..03
- AC1: Given stock of 2, when I add 3, then I see a clear "only 2 available"
  error and the cart is unchanged.
- AC2: Given I change quantity to 0, then the line is removed.
- AC3: Given I re-login on a new device, then my cart is intact.

### C6 — Place an order

_As a buyer, I want to submit my cart as an order, so that the seller can
fulfil it._

- FR-ORD-01, FR-ORD-02, FR-ORD-03, FR-ORD-07, FR-ORD-08
- AC1: Given a valid cart, when I place the order, then I receive an order id,
  line snapshots, total, and status `awaiting_confirmation`.
- AC2: Given I double-click submit with the same idempotency key, then exactly
  one order exists.
- AC3: Given the last unit is bought concurrently, then one order succeeds and
  the other gets `409`.
- AC4: Then the UI states payment has not been processed and collects no card
  data.

### C7 — Track and cancel an order

_As a buyer, I want to see my order status and cancel while unconfirmed, so
that I stay in control._

- FR-ORD-04, FR-ORD-05, FR-ORD-06
- AC1: Given my order list, when I open an order, then I see its full history.
- AC2: Given status `awaiting_confirmation`, when I cancel, then it becomes
  `cancelled` and stock is restored.
- AC3: Given status `confirmed`, when I try to cancel, then I get a clear
  rejection explaining only the seller/admin can act.

### C8 — Recover access

_As a buyer, I want password reset by email, so that I can regain access._

- FR-AUTH-04 (related), OQ-14
- AC1: Given a registered email, when I request reset, then a single-use
  token valid 30 min is issued and the response does not reveal whether the
  email exists.
- AC2: _(MVP: deferred if email delivery is unavailable — see OQ-14.)_

## 2. Seller journeys

### S1 — Apply and get approved

_As a prospective seller, I want an admin to approve my account, so that the
marketplace stays trustworthy._

- FR-SELL-03, FR-ADMIN-01
- AC1: Given a seller account pending approval, when I try to submit a product,
  then I get `403 SELLER_NOT_APPROVED` with a status explanation.

### S2 — Create and submit a product

_As a seller, I want to list a product with its category attributes, so that
buyers find it._

- FR-CAT-03..06, FR-PROD-01, FR-PROD-02, FR-SELL-02
- AC1: Given I choose category "Vehicles", when I fill required attributes
  (VIN, year, mileage, condition), then the draft saves.
- AC2: Given I omit `mileage`, then I see `MISSING_REQUIRED_ATTRIBUTE`.
- AC3: Given my draft, when I submit, then it becomes `pending_review` and I
  see "awaiting review".

### S3 — Manage listing after approval

_As a seller, I want to edit price and stock of an approved product, so that
inventory stays current._

- FR-PROD-02, FR-PROD-05, FR-PROD-06
- AC1: Given an active product, when I change price, then the change is live
  immediately without re-review (assumption — OQ-15).
- AC2: Given a product with orders, when I archive it, then it disappears from
  the store but its order history is intact.

### S4 — Fulfil orders

_As a seller, I want to see and progress orders containing my products, so
that buyers receive their items._

- FR-ORD-04..06, FR-SELL-01
- AC1: Given an order with my line items, when I confirm, then status becomes
  `confirmed` and the buyer sees it.
- AC2: Given an order containing only another seller's items, then I cannot
  see or change it (cross-tenant test).

## 3. Administrator journeys

### A1 — Moderate products

_As an admin, I want to approve or reject submissions with a reason, so that
listings stay accurate._

- FR-PROD-04, FR-ADMIN-03
- AC1: Given a `pending_review` product, when I approve, then it is publicly
  visible immediately.
- AC2: Given I reject without a reason (or <10 chars), then validation fails.

### A2 — Govern categories and attributes

_As an admin, I want to add attribute definitions (e.g. "energy_rating"), so
that new category requirements don't need a code release._

- FR-CAT-02, FR-ADMIN-02
- AC1: Given I add a required, numeric, filterable attribute to "Home
  appliances", then sellers must provide it on the next save, and it becomes
  filterable in search.

### A3 — Manage users

_As an admin, I want to suspend abusive users and assign roles, so that the
platform is safe._

- FR-ADMIN-01, FR-AUTH-05
- AC1: Given I suspend a user, then their sessions are invalidated on the next
  request and the action is audit-logged.

### A4 — Monitor the business

_As an admin, I want headline metrics, so that I can act on operations._

- FR-ADMIN-04
- AC1: Given the dashboard, when I open it, then counts by user, active
  product, and order state match the database within the page's refresh window.

## 4. Story → phase map

| Story          | Phase | Depends on |
| -------------- | ----- | ---------- |
| C1, C8         | 1     | —          |
| S1, A3         | 1     | C1         |
| C2, C3, C4     | 3     | phase 2    |
| S2, S3, A1, A2 | 2     | S1         |
| C5, C6, C7     | 4     | C1–C4, S2  |
| S4, A4         | 5     | C6         |
