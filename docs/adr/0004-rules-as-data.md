# 0004. Scoring rules are data, from published sources only

- Status: accepted
- Date: 2026-09-25

## Context

Verdicts are health guidance. Every threshold has to be traceable to a
published source, and it has to be possible to change thresholds and see
which verdicts change.

## Decision

- **Rules live in versioned `rule_sets` documents**, not in code. The
  evaluator (`src/scoring`) runs whichever set is active, and cached verdicts
  are keyed by the rule-set version.
- **Personal rules are a separate layer** (`src/personalization`). They raise
  a verdict for a member's conditions; allergies are handled in
  `src/allergens`.
- **Thresholds come only from authoritative sources:** WHO SEARO nutrient
  profile (2026), ICMR-NIN dietary guidelines and FSSAI. A condition with no
  per-100 g source gets no rule. That is why gout, PCOS and thyroid were
  removed.
- **A missing fact never reads as fine.** It gives "couldn't check", which is
  at best Caution. With no active rule set, the API refuses to score rather
  than show everything as Safe.

## Consequences

- Changing a threshold is a data change with a version bump. Old verdicts
  expire from the cache by key.
- Sparse data (for example, trans fat on OFF) can't support a rule without
  making most verdicts "couldn't check". Such rules wait for data.
