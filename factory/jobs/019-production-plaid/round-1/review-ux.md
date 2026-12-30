VERDICT: PASS

**Required changes**

None. Checked by reading the code and diff; nothing was run in a browser.

**Suggestions** (non-blocking)

1. `packages/server/src/banks.ts:577` and `:586`: in production these failures come after a permanent slot is spent, but the message is only, for example, "Couldn't reach Plaid. Try again." or "Couldn't save the bank's data." A retry spends another slot. When `slotsFile` is set, consider adding "A connection slot was used." and, for the failed exchange, "Check my.plaid.com before trying again." The spec keeps these messages "as now", and the confirm step and count still warn before a retry, so this does not block.
2. `packages/web/src/BanksSection.tsx` ("Sign in again", `onSignIn` around line 320): `confirming` is cleared by Sync but not by sign-in. With the warning block open, "Sign in again" hides it, and it comes back when the renewal ends, taking focus to its heading. Call `setConfirming(false)` there too.
3. `packages/server/src/banks.ts:778-799`: a damaged production items or slots file shows only "<name> is damaged: ...", with no next step. A user might delete it, losing the only copy of the access tokens or resetting the slot count. A line in README saying what to do (and not to delete either file) would help.
4. `packages/server/src/banks.ts:31` `SLOT_NOT_RECORDED_MESSAGE` (spec wording): it gives no next step. "Check Plaid's dashboard for the true count." would be one.
