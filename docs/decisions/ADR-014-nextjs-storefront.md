# ADR-014: Next.js Storefront as a Separate Deployment

- **Status**: **Accepted 2026-12-29 (owner: "Approve to proceed to
  PHASE 2 — ARCHITECTURE"; frontend preference stated 2026-12-29)** —
  amends OQ-02; resolves OQ-34; does **not** change ADR-013 (API) or
  ADR-005 (auth, pending OQ-35)
- **Date**: 2026-12-29
- **Gate**: none (documentation only; frontend code starts with the first UI
  slice)
- **Related**: OQ-02, OQ-11, OQ-20, OQ-34, OQ-35, OQ-37, ADR-005, ADR-011,
  ADR-013, `docs/architecture.md`

## Context

OQ-02 resolved (2026-12-26) the frontend as a **static SPA**, with SSR
deferred until SEO justified it. The 2026-12-29 build brief specifies
**Next.js (App Router) + React + Tailwind CSS**, and the owner stated the
intended shape: Next.js, server-side rendering, **separate deployments for
client and server**. `docs/architecture.md` §2/§8 still describes a static
`web/` SPA calling the Express API. AGENTS rule 7 requires the trade-off to
be written down before code.

## Decision

1. **`web/` is a Next.js (App Router) application** — TypeScript strict,
   React, Tailwind CSS — deployed **separately** from the API (`app/`).
2. **The Express API (ADR-013) is unchanged and stays the only business
   logic**: `web/` calls `/api/v1` over HTTP; route handlers/server
   components perform no domain rules, validation, or DB access of their
   own (module boundaries, `docs/architecture.md` §2, remain the API's).
3. **Rendering split (amends OQ-02)**: catalog, product detail, category
   and search-result pages are **server-rendered** (SSR/SSG) for
   crawlability and first paint — the justification OQ-02 named for
   revisiting SPA; cart, checkout, account, and dashboards use client
   components for interactivity. This is "SSR-first", not zero client JS.
4. **Cookie topology**: the session cookie is `SameSite=Lax`
   (ADR-005/`docs/api.md` §1.1), so `web/` and the API must be served under
   **one registrable domain** (e.g. `app.example.com` + `api.example.com`,
   or one `*.vercel.app` project domain set). Cross-regis­trable-domain
   hosting would silently break mutations and is not supported until
   OQ-20 says otherwise.
5. **Auth is untouched by this ADR**: ADR-005 sessions remain the contract;
   the Auth.js question is OQ-35 and does not block the storefront.
6. **API contract is consumed, not duplicated**: `web/` types come from
   `docs/api.md` (G4) / shared types only — no second source of truth.

## Alternatives considered

| Option                                    | Pros                                                                                       | Cons                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **Next.js client + Express API (chosen)** | SSR/SEO; preserves ADR-013 and all 96 tests; owner's stated shape; two independent deploys | two deployables; cookie domain must be planned (§4); build/CI for two apps            |
| Next.js full-stack (route handlers = API) | one deploy; Auth.js natural fit                                                            | supersedes ADR-013; rewrites HTTP layer + most integration tests; premature (G4 open) |
| Next.js BFF proxy in front of Express     | same-origin cookies without domain planning; one public entry                              | extra hop/layer to maintain; proxy must not grow domain logic                         |
| Keep static SPA (OQ-02 as written)        | zero churn                                                                                 | no SSR/SEO — rejected by owner decision 2026-12-29                                    |

## Consequences

- ✅ Crawlable product/category pages (NFR-UX, `product.md` §6 buyer
  journeys) without touching the API.
- ✅ `docs/architecture.md` §1/§8 updated in the same change (AGENTS
  rule 9); API contract (G4) and auth (ADR-005) unaffected.
- ⚠️ Two applications to install, lint, test, and deploy — the tooling for
  `web/` (pnpm? Playwright? Docker?) is **OQ-37** and must be approved
  before the frontend foundation lands.
- ⚠️ Deployment target (Vercel or other) is **OQ-20** — still open; the
  one-registrable-domain rule (§4) constrains it.
- ⚠️ E2E tests (Playwright) become the only layer proving the
  cookie/CORS/SSR interplay end-to-end — planned with OQ-37.

**Update 2026-12-29 (build brief Phase 4)**: the CORS half of §2/§4 is
implemented — `WEB_ORIGINS` allow-list parsed and validated at boot
(required in production), `createCors` middleware answering preflights with
credentials support (`app/src/http/cors.ts`), contract documented in
`docs/api.md` §1.1, covered by `app/tests/unit/config.test.ts` and
`app/tests/integration/cors.test.ts`. The cookie-domain half of §4 remains
a deployment constraint on OQ-20.

## References

OQ-02 · OQ-11 · OQ-20 · OQ-34 · OQ-35 · OQ-37 · ADR-005 · ADR-011 ·
ADR-013 · `docs/architecture.md` §1, §2, §8 · `docs/roadmap.md`
