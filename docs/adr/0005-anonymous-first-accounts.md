# 0005. Anonymous account on first open; Google / Apple link to it

- Status: accepted
- Date: 2026-10-06

## Context

People should be able to scan right away, without signing up. Their family
and scans still need to live on the server, and survive a reinstall once they
choose to back them up. Phone OTP costs money per SMS and needs DLT
registration in India.

## Decision

- **First open:** the app silently creates an anonymous account
  (`POST /auth/anonymous`). Everything is saved under it from the start.
- **Backing up:** "Continue with Google / Apple" links that identity to the
  same account (`POST /auth/google`, `/auth/apple`, using the anonymous
  account's token). Data never moves between accounts. If the Google or Apple
  identity already owns an account (for example after a reinstall), the app
  switches to that account.
- **No passwords, no OTP.** Sign-in tokens carry a single-use nonce.
- **Admins** are whoever signs in with Google as `ADMIN_EMAIL`, with a
  provider-verified email.

## Consequences

- No sign-up screen before the first scan.
- Anonymous accounts pile up and need clean-up (not built yet).
- If an anonymous user's refresh token is lost (app data cleared,
  reinstall), their data can't be reached again. A prompt to link an account
  after adding health details is planned (review item C-3).
