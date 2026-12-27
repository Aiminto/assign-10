# ADR-007: Media Stored in Object Storage, Served from a Separate Origin

- **Status**: Accepted 2026-12-26 (OQ-04 resolved; provider chosen in Phase 2)
- **Date**: 2026-12-26
- **Gate**: G2 → Phase 2
- **Related**: OQ-04, `docs/api.md` §3.5

## Context

Product images are the only binary content in MVP. Options: local disk,
app-served files, or object storage + CDN.

## Decision

- Images upload via **short-lived signed URLs** issued by the API, straight
  to **S3-compatible object storage**; the DB stores metadata only.
- Serving happens from the storage origin/CDN — **never through the API
  process** (separate origin also isolates cookies from static content).
- Validation: MIME allow-list (`jpeg`, `png`, `webp`), ≤5 MB, ≤5 images per
  product, server-side type sniffing; HTML/JS uploads rejected (415/413).
- Images are private-by-default with controlled read access for `active`
  products' media (exact bucket policy at implementation).

## Alternatives considered

| Option                      | Pros                                                   | Cons                                                                        |
| --------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------- |
| **Object storage (chosen)** | scales, durable, cheap, off-origin, multi-replica safe | external account/config (OQ-04); signed-URL flow to implement               |
| Local disk volume           | zero setup                                             | breaks with >1 replica; backup/restore coupling; weak isolation             |
| Serve via API               | simplest                                               | static traffic hits the app tier; cookie/origin mixing; poor cacheability   |
| CDN-only upload             | fast                                                   | CDN upload endpoints are vendor-specific; same as object storage underneath |

## Consequences

- ✅ App tier stays stateless and small; images never bloat the DB.
- ✅ Security surface limited by type/size validation + separate origin.
- ⚠️ Requires an object-storage provider decision (OQ-04) before Phase 2.
- ⚠️ Local dev uses a local storage driver implementing the same interface.

## References

`docs/architecture.md` §5 · `docs/requirements.md` NFR-SEC-04 ·
`docs/roadmap.md` Phase 2
