target: packages/shared/src/statement.ts
markers: full-dates, guess-statement-end

## Functions

```ts
/**
 * Every date with a year in `text`, in order, with its start and end (exclusive) index. Forms:
 * M/D/YYYY, M/D/YY (20YY), YYYY-MM-DD, and "Jan 5, 2026" (month names as in leadingDate; the
 * comma is optional). A form inside a longer run of digits doesn't count. Impossible dates are
 * left out.
 */
function fullDates(text: string): FullDate[] {
  throw new Error("not implemented");
}

/**
 * The statement's last day, or null. First: the second date of the first range found, line by line:
 * two neighbouring fullDates on one line with only "-", "\u2013", "\u2014", "to" or "through"
 * (with any spaces, any case) between them. Else the latest full date anywhere that is no later
 * than `today` (YYYY-MM-DD) plus 60 days (compute in UTC). Else null.
 */
export function guessStatementEnd(lines: string[], today: string): string | null {
  throw new Error("not implemented");
}
```

## Context

In the same file:
```ts
export type FullDate = { date: string; start: number; end: number };
const MONTH_NAMES = ["january", ..., "december"]; // accepted: full name, first three letters, or "sept", any case, optional "."
function isoDate(year: number, month: number, day: number): string | null; // null for impossible dates
```

## Tests

packages/shared/src/statement.test.ts: describe block guessStatementEnd.

## Constraints

Use only what the target file already imports and declares, plus the functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`). Inputs never changed.
Everything you need is in this brief: DO NOT read or search any file. Think briefly and call write_function at once.
