target: packages/shared/src/forecast.ts
markers: day-number, cash-effect, median-cents

## Functions (current code)

```ts
// FACTORY:BEGIN day-number
/**
 * The days from 1970-01-01 to `date`, in UTC: "1970-01-01" is 0, "1970-01-02" is 1. `date` is a
 * real YYYY-MM-DD date (already validated).
 */
export function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));
}
// FACTORY:END day-number

// FACTORY:BEGIN cash-effect
/**
 * What one transaction does to the user's cash, in signed cents. `accountType` is the type of its
 * account (undefined if unknown); `category` is its label or null. Cases, in order:
 * 1. a "loan" account: 0 (loan interest is covered by the loan payment);
 * 2. "transfer" or "card_payment": 0;
 * 3. "loan_payment": amountCents if it is negative and the account is not "credit", else 0;
 * 4. anything else, unlabeled and unknown accounts included: amountCents. A card purchase counts on
 *    its own date.
 * Never returns -0.
 */
export function cashEffect(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): number {
  if (accountType === "loan") return 0;
  if (accountType === "transfer" || accountType === "card_payment") return 0;
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents;
}
// FACTORY:END cash-effect

// FACTORY:BEGIN median-cents
/**
 * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the
 * middle two. Does not change `values` (sort a copy, numerically).
 */
function medianCents(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
// FACTORY:END median-cents
```

## Output and diagnosis

cashEffect tests: "ignores transfers and card payments" expected -500 to be +0; "never returns -0". The code compares accountType (not category) to "transfer" and "card_payment". tsc also reports possibly-undefined errors in day-number and median-cents.

## Fixes

1. cash-effect: "transfer" and "card_payment" are values of `category`. Never return -0 (amountCents may be -0; `amountCents || 0`).
2. day-number, median-cents: fix "possibly undefined" with `!`.

## Context

tsconfig has strict and noUncheckedIndexedAccess: an array element or record entry is possibly undefined; use `!` where it surely exists.
Types and constants are at the top of packages/shared/src/forecast.ts. Do NOT read any file (the files overflow your context); everything needed is here, so write the functions directly.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants.
