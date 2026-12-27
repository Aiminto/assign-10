# Product Vision — Multi-Category E-Commerce Platform

Status: approved (G1, 2026-12-26) · Owner: project owner · Last updated: 2026-12-26

## 1. Vision

One trustworthy marketplace where buyers discover and purchase across six
categories — electronics, furniture, vehicles, books, fashion, home appliances —
with a single account, a single checkout, and consistent search and browsing.

The differentiator is **category depth without six separate systems**: a shared
product core plus category-specific attributes (see `docs/domain.md`, ADR-002).

## 2. Target users

| Persona                       | Need                                                           | Success signal                                  |
| ----------------------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| **Buyer** (primary)           | Find the right item fast, trust the listing, complete purchase | Time-to-first-result < 3 s; checkout completion |
| **Seller** (primary)          | List inventory, manage orders, reach buyers                    | Listing published < 10 min; order SLA           |
| **Administrator** (secondary) | Govern catalog, users, and disputes                            | Moderation turnaround; catalog quality          |
| **Guest visitor**             | Browse before committing                                       | Browse-to-registration conversion               |

## 3. Business model assumptions

These are **assumptions, not decisions** — each has an open question.

- **A1** Marketplace model: third-party sellers list and fulfill; platform
  additionally operates an admin-managed (first-party) catalog.
- **A2** Revenue is commission on completed orders (rate TBD — OQ-06).
- **A3** Single operating country, single currency, seller-of-record and tax
  obligations deferred (OQ-07, OQ-08).
- **A4** Sellers are onboarded by invitation/admin approval, not self-serve
  registration (OQ-09).

## 4. MVP scope

Vertical slices, in dependency order (details: `docs/roadmap.md`).

**In scope**

1. Accounts: register, login, logout, sessions, roles (customer, seller, admin).
2. Catalog: six seeded categories, category attribute definitions, product
   create/edit/submit, admin moderation (draft → pending → active/inactive).
3. Discovery: category browsing, text search, attribute filters, product detail.
4. Purchase: cart, checkout, order placement, order status lifecycle,
   buyer/seller/admin order views.
5. Seller workspace: their products, inventory counts, their orders.
6. Admin workspace: user management, product moderation, category/attribute
   governance, basic metrics.
7. Non-functional baseline: security hardening, performance targets in
   `docs/requirements.md`, observability, CI test gates.

**Explicitly out of scope for MVP** (see §5)

## 5. Out of scope (post-MVP)

- Payment gateway integration, refunds, wallets, installments (OQ-05).
- Real-time delivery tracking, carriers, shipping-rate calculation (OQ-10).
- Tax calculation, invoicing, fiscal documents (OQ-08).
- Reviews/ratings, wishlists, recommendations, personalization.
- Promotions, coupons, gift cards, loyalty.
- Multi-currency, multi-language, internationalization.
- Native mobile apps; progressive web app polish beyond responsive web.
- Chat/messaging between buyers and sellers.
- Fraud detection, chargeback handling, automated dispute resolution.
- Sub-categories deeper than one level; cross-category product trees.
- Returns/RMA workflow (only plain order cancellation in MVP).

## 6. MVP success criteria

- A buyer can go from search → product → cart → order in one session.
- A seller can publish an approved product and see it in search.
- An admin can moderate a product and manage users without direct DB access.
- All `docs/requirements.md` NFRs pass the performance and security gates.

## 7. Principles

1. Simple and maintainable over novel.
2. One shared product model; category magic lives in attribute definitions.
3. Everything not documented does not exist — ask before inventing.
4. Vertical slices over layer-by-layer delivery.
