target: packages/shared/src/forecast.ts
markers: recurring-dates, other-spending

## Functions (current code)

```ts
// FACTORY:BEGIN recurring-dates
/**
 * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
 * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
 * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
 * is not after asOf.
 * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
 * ["2026-03-11", "2026-03-15", "2026-03-22"].
 */
export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  if (until <= asOf) return [];

  const scheduled = scheduledDates(item, until);
  if (scheduled.length === 0) return [];

  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  if (scheduled[0]! <= asOf) {
    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
    // Filter to dates > asOf
    return adjusted.filter(d => d > asOf);
  }

  // First scheduled date is after asOf, just filter
  return scheduled.filter(d => d > asOf);
}
// FACTORY:END recurring-dates

// FACTORY:BEGIN other-spending
/**
 * All other spending over the window firstDate..asOf (both included), as a positive number of cents:
 * minus the sum of cashEffect (account type, amountCents, label or null) over the transactions in the
 * window that have a negative amountCents or are on a "credit" account, leaving out every
 * transaction whose id is in `recurringIds`. So card refunds reduce it, and income that doesn't
 * recur is not in it. If the result is below 0 it is 0. Never -0. Labels only through Object.hasOwn.
 */
function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
  let total = 0;
  for (const tx of data.transactions) {
    // Only include transactions in the window firstDate..asOf (both included)
    if (tx.date < firstDate || tx.date > asOf) continue;
    // Only include transactions with negative amountCents or on a "credit" account
    if (tx.amountCents >= 0) {
      const account = data.accounts.find(a => a.id === tx.accountId);
      if (!account || account.type !== "credit") continue;
    }
    // Leave out transactions whose id is in recurringIds
    if (recurringIds.has(tx.id)) continue;
    // Get the label only through Object.hasOwn
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;
    const account = data.accounts.find(a => a.id === tx.accountId)!;
    const accountType = account.type;
    const effect = cashEffect(accountType, tx.amountCents, category);
    total += effect;
  }
  // If the result is below 0 it is 0. Never -0.
  return total < 0 ? -total : 0;
}
// FACTORY:END other-spending
```

## Output and diagnosis

- "counts spending on an account that is no longer listed": TypeError: Cannot read properties of undefined (reading 'type') in otherSpending.
- "moves a late first date": ["2026-03-15", "2026-03-15", "2026-03-22"] has a duplicate.

## Fixes

1. other-spending: an accountId may not be in data.accounts. Look the account up ONCE per transaction, at the top of the loop body, pass `account?.type` to cashEffect, and remove the `!` and the second find. The rule for which transactions count stays the same.
2. recurring-dates: when the first date is moved to the day after asOf, keep only the later scheduled dates that are after that moved date (`scheduled.slice(1).filter(d => d > movedDate)`).

## Context

tsconfig has noUncheckedIndexedAccess (keep the existing `!` on indexed values such as scheduled[0]! and data.labels[tx.id]!).
Do NOT read any file; everything needed is here, so write the functions directly.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants. Change only what the fixes say.
