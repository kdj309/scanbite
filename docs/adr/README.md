# Architecture decisions

Short records of decisions that shape the system: what was decided, why, and
what it costs. Add one when a choice would surprise someone reading the code,
or when it was made between real alternatives. Number them in order, and
never rewrite an old one: if a decision changes, add a new record and mark the
old one superseded.

| #                                                | Decision                                                                  | Date       |
| ------------------------------------------------ | ------------------------------------------------------------------------- | ---------- |
| [0001](0001-product-lookup-order.md)             | Look products up in our database, then Open Food Facts, then label photos | 2026-09-30 |
| [0002](0002-api-and-worker-from-one-codebase.md) | One codebase, two processes: API and BullMQ worker                        | 2026-09-28 |
| [0003](0003-one-live-version-per-barcode.md)     | Product data is versioned; one live version per barcode                   | 2026-09-28 |
| [0004](0004-rules-as-data.md)                    | Scoring rules are data, from published sources only                       | 2026-09-25 |
| [0005](0005-anonymous-first-accounts.md)         | Anonymous account on first open; Google / Apple link to it                | 2026-10-06 |
| [0006](0006-refresh-token-successor-chains.md)   | Refresh tokens rotate, and record their successor                         | 2026-12-17 |
| [0007](0007-checkpointed-jobs.md)                | Jobs save progress; a sweep recovers lost ones                            | 2026-12-17 |
| [0008](0008-redis-optional-on-request-path.md)   | A Redis outage must not take requests down                                | 2026-12-17 |

Template:

```markdown
# NNNN. Title

- Status: accepted | superseded by NNNN
- Date: YYYY-MM-DD

## Context

## Decision

## Consequences
```
