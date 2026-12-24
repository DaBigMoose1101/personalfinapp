target: packages/shared/src/forecast.ts
markers: recurring-dates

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
  if (scheduled[0] <= asOf) {
    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
    // Filter to dates > asOf
    return adjusted.filter(d => d > asOf);
  }

  // First scheduled date is after asOf, just filter
  return scheduled.filter(d => d > asOf);
}
// FACTORY:END recurring-dates
```

## Output and diagnosis

The behavior is right (all tests pass). Only the type check fails: tsconfig has noUncheckedIndexedAccess, so `arr[i]`, `record[key]` and destructured array elements have type `T | undefined`. TS errors are on these lines:

recurring-dates: `if (scheduled[0] <= asOf) {`

## Fixes

1. Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used (for example `dates[i]!`, `data.labels[tx.id]!.category`, `const lastYear = parts[0]!;`). Change nothing else.

## Context

Do NOT read any file (they overflow your context); write the functions directly.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants.
