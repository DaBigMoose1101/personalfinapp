VERDICT: CHANGES

## Required changes

1. `packages/shared/src/forecast.ts:661-662` (`otherSpending`): one transaction whose account is missing takes down the
   dashboard. `data.accounts.find(...)!` hides an `undefined`, and the next line reads `account.type`. A negative
   transaction on an unknown account, inside the window and not in a recurring group, throws
   `TypeError: Cannot read properties of undefined (reading 'type')`. I reproduced this by calling `cashForecast`
   directly with such a transaction.

   Normal data can get into this state. `applyBankUpdate` (`packages/server/src/bank-sync.ts`) documents that
   "Transactions of an account Plaid no longer returns are kept", while that account is removed from the accounts file.
   So closing or unsharing an account with recent spending is enough. `readOverview` now calls `cashForecast`
   without a guard, so from the code `GET /api/overview` would answer 500 "Internal error", and so would anything
   else that replies with an overview. `GET /api/agent/forecast` fails the same way. The rest of the app
   handles unknown accounts ("Unknown account" in the transactions table), and the spec says `cashEffect` counts them.

   Fix: look the account up once, use `account?.type`, and drop the `!`. Add a `cashForecast` test with a negative,
   non-recurring transaction on an account id that isn't in `accounts`, expecting it in `otherCents`. The current tests
   cover an undefined account type only in `cashEffect` itself, so they miss this.

## Suggestions

None.

## Checked, no problem found

- **Route:** `/api/agent/forecast` sits behind the existing agent token check. The dashboard's token and a missing token
  get 401, unknown query keys get 400 without being echoed, POST gets 405, and replies are `no-store`. Tests cover each.
- **Bank text:** every name goes through `cleanMerchant` or `cleanBankText` (long numbers masked, control characters
  removed). In the agent report names appear only inside `untrusted`; the assumptions contain only fixed text and amounts.
- **XSS:** names are rendered only as React text, tested with `<img src=x>`.
- **Record lookups:** `Object.hasOwn` for labels and a `Map` for groups; tested with `constructor` and `__proto__`.
- **Data exposure:** no logging, no file writes, no secrets or real financial data in fixtures, no new dependencies.
- **Agent permissions:** `get_forecast` takes no input, is read-only, and is the only name added to the allowed tools.
