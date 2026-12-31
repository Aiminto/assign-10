# ADR-005: Session-Based Authentication with Server-Side Sessions

- **Status**: Accepted 2026-12-26 (OQ-03 resolved: email + password only in
  the MVP; verification and OAuth deferred)
- **Date**: 2026-12-26
- **Gate**: G1
- **Related**: OQ-03, OQ-14, `docs/api.md` §1.1

## Context

MVP needs login for customers, sellers, and admins, immediate revocation
(suspension, logout), and CSRF protection for a cookie-reading SPA.
Alternatives: stateless bearer tokens (JWT), third-party identity provider,
framework-managed sessions.

## Decision

- **Server-side sessions** stored in the database (PostgreSQL as of
  2026-12-26; **MongoDB** since ADR-013), exposed as an opaque,
  random, high-entropy `sid` cookie:
  `HttpOnly; Secure; SameSite=Lax`.
- Session row holds user id, created/last-seen, expiry (14 days idle).
  Logout and suspension delete/invalidate rows → immediate revocation.
- **CSRF**: double-submit token (`X-CSRF-Token`) required on every mutation;
  rejected with `403 CSRF_INVALID`.
- Passwords: strong KDF (argon2id class) with per-password salt; never logged
  or returned (FR-AUTH-06).
- Methods: email + password only (OQ-03). Reset/verification gated on OQ-14.

## Alternatives considered

| Option                        | Pros                                                                              | Cons                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **DB sessions (chosen)**      | instant revocation; simple; server controls expiry; no token leakage blast radius | DB read per request (cheap, indexed); needs shared store for multi-replica (DB is fine)                               |
| JWT access tokens (stateless) | no session read per request                                                       | revocation requires a denylist or short TTL → complexity; secret/refresh handling; worse fit for immediate suspension |
| JWT + refresh tokens          | balance of both                                                                   | materially more moving parts than an MVP needs                                                                        |
| OAuth/OIDC provider           | delegates security                                                                | external dependency, cost, and config before product value exists (OQ-03)                                             |
| Cookie signed by framework    | little code                                                                       | still needs a revocation story; hidden behavior                                                                       |

## Consequences

- ✅ FR-AUTH-03/04 (revocation, expiry) are trivial to implement and test.
- ✅ Stateless app tier preserved (sessions live in the DB, not memory) →
  horizontal scaling (NFR-SCAL-01).
- ⚠️ One indexed session lookup per authenticated request — acceptable at MVP
  scale; add caching only on measured need (ADR-010).
- ⚠️ Auth becomes the most security-critical module → dedicated test suite
  (`docs/testing.md` §5).

## References

`docs/requirements.md` FR-AUTH-01..06, NFR-SEC-02/08 · `docs/api.md` §1–2

**Update 2026-12-29 (build brief Phase 5)**: audit of the implemented
module against this ADR found full parity — server-side DB sessions with
HMAC-digest ids, sliding 14-day idle expiry, double-submit CSRF, scrypt
(the memory-hard KDF of this class; Node `crypto`, no extra dependency),
constant-work login, audited role denials, revocation on suspension and
password change. The one gap found: production could boot with
`COOKIE_SECURE=false` despite api.md §1.1 — closed by boot validation in
`shared/config.ts`. The Auth.js question stays open as **OQ-35**; this ADR
is unchanged.
