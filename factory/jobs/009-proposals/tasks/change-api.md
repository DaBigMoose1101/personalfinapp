target: packages/server/src/change-api.ts
markers: apply-plan-change

## Functions

```ts
// FACTORY:BEGIN apply-plan-change
/**
 * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
 * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
 *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
 *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
 *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
 *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
 *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
 *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
 *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
 * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
 * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
 * caught here; applyChange handles them.
 */
async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}
// FACTORY:END apply-plan-change
```

## Context

- applyChange, below in the same file, shows the pattern for each route. invalidReply(error) is declared just below the stub.
- The seven functions are imported from ./plans.ts; the input schemas are imported from @finapp/shared/agent-inputs.

## Tests

packages/server/src/plans-http.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
