# 0003. Product data is versioned; one live version per barcode

- Status: accepted
- Date: 2026-09-28 (database-enforced 2026-12-17)

## Context

Product data comes from OFF, our seed and people's photos, and any of them
can be wrong. A shaky photo read must not replace good data. Scores, scans
and cached verdicts must also point at the exact data they were based on.

## Decision

Each read of a product is a `product_versions` document with a status:
`pending`, `live`, `superseded` or `rejected`. Only one version per barcode
is live, and verdicts are scored against it.

- **A new read starts pending.** It goes live automatically if nothing is
  live, if it fills in a "no result", or if its confidence is at least 0.9
  (`shouldAutoPromote`). Photos that look like different packs always go to
  review.
- **Otherwise it waits for an admin**, who approves or rejects it under
  `/admin/review-queue`.
- **Promotion is a transaction.** It supersedes the old live version and makes
  the new one live, with conditional updates. The partial unique index
  `one_live_per_barcode` makes two live versions impossible, even under a
  race. The loser of a race decides again against the new live version.

## Consequences

- History is kept: scans and scoring records point at the version they used.
- Concurrent promotions are safe, but production needs a replica set for
  transactions (Atlas has one). Without one, a fallback undoes the supersede
  by hand. The fallback is never used when `NODE_ENV=production`.
- Someone has to work through the review queue, or pending reads never go
  live.
