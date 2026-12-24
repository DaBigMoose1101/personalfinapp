VERDICT: PASS

Round 1 had no required security changes. This round I read all of the rework (`0a1745f..b125178`), and re-read the
credential, client, bank manager, startup and route code. `bank-sync.ts` and `plaid-map.ts` are unchanged since round 1 and
were not re-read. The Plaid, bank, main, MCP, format and dashboard bank tests pass (310).

## Required changes

None.

## Suggestions

Round 1's suggestion 4 (the MCP `NOTICE` comment) is done. The other three are deferred in `build.md`, which is reasonable
for sandbox data. The production job should pick them up:

1. `packages/server/src/banks.ts` (`finishLink`): call `/item/remove` if the token is received but can't be saved.
2. `README.md`, "To start over": revoke access at Plaid, not only delete the local file.
3. `packages/server/src/plaid-files.ts` (`PLAID_ITEMS_FILE`): check the file's mode when reading, as for `.env`.

## Checked in the rework

- **`useBanks`:** one `apply` and one `send` replace the repeated code. The token goes only to `requestBanks`, with the same
  fixed paths. A 401 still calls `onLocked`; replies for an old token are dropped through the abort signal. A 401 older than
  an already applied reply is now ignored, which is harmless because the server checks every request.
- **Messages:** action and check errors are kept apart and still shown only as React text.
- **`formatDateTime`:** pure formatting, shown as text.
- No new dependency, log line, secret or financial data. The Content-Security-Policy is unchanged.
