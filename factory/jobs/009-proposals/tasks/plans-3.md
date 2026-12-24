target: packages/server/src/plans.ts
markers: plans-report

## Functions

```ts
// FACTORY:BEGIN plans-report
/**
 * The plans for the agent. Read-only (no enqueue). data = readDataSet(dir); month =
 * monthlyCashFlow(data.accounts, data.transactions, data.labels)[0]?.month ?? null; the lists come
 * from readPlans(dir, data, month), which has them sorted. Exactly the keys of PlansReport:
 * budgets { category, monthlyLimit, spent, left } with left = limit - spent (negative when over);
 * goals { targetAmount, targetDate, untrusted: { name } }; waiting.budgets { category,
 * monthlyLimit } and waiting.goals like goals, from the proposals. No ids. Amounts are
 * formatCents text. Storage errors pass through.
 */
export async function plansReport(dir: string): Promise<PlansReport> {
  throw new Error("not implemented");
}
// FACTORY:END plans-report
```

## Context

- readDataSet and readPlans: packages/server/src/overview.ts (readPlans returns { budgets, goals, budgetProposals, goalProposals }, sorted, with spentCents).
- monthlyCashFlow returns months newest first. formatCents: packages/shared/src/money.ts. PlansReport is declared above.

## Tests

packages/server/src/plans.test.ts (describe "plansReport")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
