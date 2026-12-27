# ADR-011: REST/JSON API with RFC 9457 Error Format

- **Status**: Accepted
- **Date**: 2026-12-26
- **Gate**: G1 (contract frozen at **G4**)
- **Related**: `docs/api.md`, ADR-003

## Context

The API is the contract between the modular monolith and the web client (and
any future client). Choices: REST/JSON, GraphQL, RPC-style, server-rendered
HTML.

## Decision

- **REST over JSON**, resource-oriented, path-versioned under `/api/v1`.
- **Errors**: `application/problem+json` (RFC 9457) with machine-readable
  `code`, optional per-field `errors[]`, and `request_id`
  (`docs/api.md` §2).
- **Lists**: `limit`/`offset` pagination with an exact `total` and an
  explicit `page` object.
- **Idempotency**: `Idempotency-Key` on `POST /orders`.
- **Filtering/sorting**: explicit, allow-listed query params; unknown params
  fail with `400 UNKNOWN_FILTER` (no silent ignoring).
- Contract is documented in `docs/api.md` and frozen at G4; changes after
  freeze are additive within v1.

## Alternatives considered

| Option                    | Pros                                                                          | Cons                                                                               |
| ------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **REST/JSON (chosen)**    | universally understood, cacheable, easy to test/document, fits resource model | multiple round-trips for composed views                                            |
| GraphQL                   | client-shaped queries, one endpoint                                           | authorization/caching/N+1 complexity, overkill for a fixed SPA contract            |
| RPC-style (JSON-RPC/gRPC) | explicit contracts                                                            | browser friction (gRPC) or weak resource semantics (RPC) for a public API          |
| Server-rendered HTML      | no API contract needed                                                        | couples UI to backend; blocks future clients; harder to test per `docs/testing.md` |
| GraphQL + BFF             | flexible                                                                      | two contracts to maintain before any client needs it                               |

## Consequences

- ✅ One predictable contract; trivially testable in integration suites;
  OpenAPI can be generated later from the same definitions.
- ⚠️ Client may over/under-fetch until a measured need justifies a BFF or
  GraphQL — both would be a new ADR.
- ⚠️ `offset` pagination can drift on rapidly changing data; acceptable at MVP
  volume (documented in `docs/api.md` §1.2); keyset pagination is a
  compatible future addition.

## References

`docs/api.md` (entire) · `docs/testing.md` §3 · `docs/roadmap.md` G4
