VERDICT: CHANGES

## Required changes

1. `packages/mcp/src/server.ts:235-244` (`COMMON`, used by all four descriptions). "Negative is money out" is false for much of what the tools return, and these descriptions are what the agent relies on to explain the numbers to the user.
   - `out` in every `totals` and month, and the `goesTo` amounts, are positive for money spent. A negative value there means refunds exceeded spending, so the stated rule reverses it: a `goesTo` group of `-$40.00` reads as $40 spent when $40 came back.
   - In `get_accounts`, a negative balance is a debt or overdraft, not money out, and `totals.owed` is positive for a debt.

   Fix: keep the spec's statement but scope it, and reword per tool. For example: transaction `amount` and `net` are negative for money out; `out` and `goesTo` amounts are spending shown as positive numbers, negative only when refunds exceed spending; for accounts, a negative balance on a credit or loan account is money owed, and `owed` is positive when there is debt.

## Suggestions

- `README.md:40-44`: `claude mcp add` defaults to local scope, so the tools appear only in agents started from the folder where the command was run. The spec expects any terminal to work. Say so, or add `--scope user`. Quoting `"<project>/packages/mcp/src/main.ts"` would also cover paths with spaces.
- `README.md:39`: mention running `npm run sample-data` first in this section. With no data, the tools return zeros and empty lists under a "Sample data" notice, and nothing tells the user what to do.
- `packages/shared/src/reports.ts` (`ReportInputError`): "No account has that id" could add "Use get_accounts to list ids." This needs a spec and test change.
