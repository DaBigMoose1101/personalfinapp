VERDICT: CHANGES

No leak, injection, authorization or agent-access problem was found. The one required change is a
wrong result in a function `build.md` marks security-sensitive, which its tests don't catch.

## Required changes

1. **`packages/server/src/banks.ts:238` (`recordSlot`): one connection is counted as two slots when
   the write fails.** Line 234 already sets `this.slots = [...base, slot]`. If `writeDataFile` then
   rejects, the `catch` appends the same slot again. This breaks the function's own contract
   ("exactly once"), and the next successful write saves the false entry for good in a file that is
   only ever appended to.
   Reproduced with a fake client and a config directory that can be read but not written: one
   connection gave `used: 2`; after making it writable, a second gave `used: 3` and three stored entries.
   The tests miss it because `block()` puts a directory at the file's path, so the *read* fails first.
   **Fix:** add the slot exactly once, for example by computing `next` from `this.slots` before the
   `try`, replacing it when the read succeeds, and assigning `this.slots` in one place. Add a test
   where the read succeeds and the write fails (for example `chmod 0500` on the config directory),
   checking `used` is 1, and that a later successful write stores two entries, not three.

## Suggestions

1. `banks.ts:569`: if the exchange for a **new** bank times out or its reply is lost, Plaid may have
   issued an access token that the app never stored. The user sees only "Couldn't reach Plaid. Try
   again." This follows the spec, but the README could say to check `my.plaid.com` after a failed connection.
2. `plaid-client.ts` (`createPlaidClient`): `baseUrl` still defaults to the sandbox. `createAppBanks`
   always passes it, so nothing is wrong today. Making it required would let the type checker
   catch a caller that would send the production secret to the sandbox address.

## What was checked

- **Qwen's server functions, line by line:** `readPlaidKeys`, `checkPrivateFile`, `plaidEnvironment`,
  `createAppBanks`, `removeItem`, `state`, `slotUse`, `recordSlot`, `removeFromPlaid`,
  `dropDuplicate`, `watchLink`, `finishLink`, `createBanks`, `bankConnectionsReport`, `parseDataSet`,
  `dataSetOf`. The dashboard functions were read too. All are sound except item 1.
- **Keys and tokens:** each secret goes only to its own address, with no fallback; redirects are
  refused; errors carry no token, body or cause. New files get mode 0600. An exposed or damaged
  items or slots file blocks every request and write.
- **Agent rule:** the tool, route and handler are gone. The remaining names are only in tests of
  their absence. The agent's reply has no id, link or slots, and its token gets 401 on `/api/banks`.
- **Dashboard:** bank text is only rendered as React text; the link is checked to be on `plaid.com` over https.
- **Dependencies:** no `package.json` or lockfile change; `npm audit --omit=dev` reports 0 vulnerabilities.
- **Tests:** ran nine related test files (387 tests, all pass), not the full suite. No real Plaid
  address was contacted and production mode was not started with the real `HOME`.
