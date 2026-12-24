VERDICT: CHANGES

**Required changes**

1. `packages/shared/src/forecast.ts:661-662` (`otherSpending`): a negative, non-recurring transaction in the window whose account is not in `data.accounts` throws `Cannot read properties of undefined (reading 'type')` (`find(...)!`). Reproduced with one checking transaction and one transaction on a missing account. Real data can reach this: `server/src/bank-sync.ts:378` keeps the transactions of an account Plaid no longer returns, while the account itself is removed. Because `readOverview` now calls the forecast, the user would get "Couldn't load your finances" for the whole dashboard, "Try again" would not help, and `get_forecast` would fail too. Fix: use `account?.type` (`cashEffect` already accepts `undefined`, and the spec says unknown accounts count as their amount), and add a test with such a transaction.

**Suggestions**

- `packages/web/src/ForecastSection.tsx`: a long, unbroken bank name in either new table widens it and pushes the amounts and dates out of view (the table scrolls sideways). Letting the name cell wrap, as `.chart-card tbody th` does in `styles.css`, would keep them visible.
