target: packages/server/src/change-api.ts
markers: apply-debt-change

## Functions
```ts
// FACTORY:BEGIN apply-debt-change
/**
 * The two debt payoff routes. `data` is the parsed JSON body. Resolves to null for any other
 * path. Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/debts/extra  setExtraPaymentInput  setExtraPayment(dir, result.data)
 *     /api/debts/terms  setDebtTermsInput     setDebtTerms(dir, result.data)
 * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyDebtChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}
// FACTORY:END apply-debt-change
```

## Context
- applyPlanChange above in the same file is the pattern to follow; invalidReply is in the same file
- setExtraPaymentInput, setDebtTermsInput, setExtraPayment, setDebtTerms, readOverview are already imported

## Tests
packages/server/src/debts-http.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
