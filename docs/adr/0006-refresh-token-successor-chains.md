# 0006. Refresh tokens rotate, and record their successor

- Status: accepted
- Date: 2026-12-17

## Context

Access tokens last 15 minutes, and refresh tokens 180 days. Each refresh
replaces the refresh token, and reusing an old one signals theft. But phones
retry: a refresh whose reply was lost is sent again with the same token. The
earlier "reused within 60 s is fine" rule handed out a second live session in
that case.

## Decision

- **Successor chains.** A rotated token records its successor
  (`replaced_by`), and the successor is saved before the link is written.
- **A retry continues the same chain.** When a recently rotated token comes
  back, the server follows the chain to its end. If the end is a token nobody
  has used yet (its response was lost), that token is marked `superseded`,
  linked to a fresh one, and the caller gets the fresh pair. Only hashes are
  stored, so the lost token can't be sent again. The chain still has one live
  token. Reuse after the grace window, or of a token whose successor was used,
  signs the account out everywhere (`reuse_detected`).
- **Logout** follows the chain and revokes its live end.
- **Concurrent retries** change the chain's end with a conditional update.
  The loser discards its new token and looks again, up to 5 times.

## Consequences

- One live session per sign-in, even with retries and races.
- Inside the grace window, someone holding a stolen, just-rotated token can
  reach the same session as its owner. That window is accepted, in exchange
  for not logging people out on flaky networks.
- Tokens issued before this change have no `replaced_by` and keep the old
  60-second rule.
