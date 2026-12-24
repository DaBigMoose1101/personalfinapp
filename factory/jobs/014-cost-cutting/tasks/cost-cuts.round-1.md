target: packages/shared/src/cost-cuts.ts
markers: unlabeled-average

## Functions
```ts
// FACTORY:BEGIN unlabeled-average
/**
 * Average unlabeled spending a month over `months` ("YYYY-MM"). Sums
 * flowOf(account type, amountCents, null).outCents over the transactions of data.transactions
 * whose month (first 7 characters of date) is in `months` and that have no label. A transaction
 * has a label only if Object.hasOwn(data.labels, tx.id), so an unlabeled id such as "constructor"
 * counts as unlabeled. The account type is that of the account whose id is tx.accountId, undefined
 * if none. Returns Math.round(sum / months.length); 0 if that is negative (refunds) or `months` is
 * empty. Never -0. Changes none of its input.
 */
export function unlabeledAverage(data: DataSet, months: string[]): number {
  if (months.length === 0) return 0;

  const monthSet = new Set(months);
  const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));

  let sum = 0;
  for (const tx of data.transactions) {
    // Check if month is in months
    if (!monthSet.has(tx.date.slice(0, 7))) continue;

    // Check if unlabeled
    if (Object.hasOwn(data.labels, tx.id)) continue;

    // Get account type
    const accountType = accountTypes.get(tx.accountId);

    // Sum outCents
    const flow = flowOf(accountType, tx.amountCents, null);
    sum += flow.outCents;
  }

  const avg = Math.round(sum / months.length);
  return avg < 0 ? 0 : avg;
}
// FACTORY:END unlabeled-average
```

## Output
```
FAIL unlabeledAverage > is never negative, and 0 without months
one unlabeled +1 cent transaction on a "credit" account, 3 months: Object.is(result, 0) is false (result is -0)
```

## Diagnosis
Math.round(-1 / 3) is -0, and `-0 < 0` is false, so -0 is returned.

## Fixes
1. Replace the return line with `return avg > 0 ? avg : 0;`.

## Context
flowOf is imported from ./cash-flow.ts.

## Tests
packages/shared/src/cost-cuts.test.ts, describe("unlabeledAverage")

## Constraints
Change only the return line. Only existing imports, no new functions.
