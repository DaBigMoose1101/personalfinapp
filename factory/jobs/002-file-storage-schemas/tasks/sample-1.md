target: packages/server/src/sample.ts
markers: local-date, create-random, parse-day, format-day, coverage-start, next-due-date, random-cents, make-entry

## Functions
```ts
/**
 * The computer's local calendar date of `now` as YYYY-MM-DD (getFullYear, getMonth,
 * getDate; not UTC, not toISOString).
 */
export function localDate(now: Date): string {
  throw new Error("not implemented");
}

/**
 * The mulberry32 generator. Returns a function giving values in [0, 1); the same seed gives
 * the same sequence. Each call: add 0x6d2b79f5 to the 32-bit state, mix with Math.imul and
 * unsigned shifts, divide the unsigned result by 4294967296.
 */
export function createRandom(seed: number): () => number {
  throw new Error("not implemented");
}

/**
 * The number of whole days from 1970-01-01 to `date`, computed in UTC.
 * `date` must be a real calendar date written exactly YYYY-MM-DD; otherwise ("2026-02-30",
 * "2026-1-1", "", a trailing space or newline) throws
 * RangeError("today must be a date like 2026-12-31").
 */
function parseDay(date: string): number {
  throw new Error("not implemented");
}

/**
 * The inverse of parseDay: day number (days from 1970-01-01, may be negative) to YYYY-MM-DD,
 * in UTC.
 */
function formatDay(day: number): string {
  throw new Error("not implemented");
}

/**
 * The first day of the month 12 months before `today`'s month:
 * "2026-12-22" -> "2025-12-01", "2024-02-29" -> "2023-02-01".
 */
function coverageStart(today: string): string {
  throw new Error("not implemented");
}

/**
 * The first date with day of month `dayOfMonth` (1 to 28) strictly after `today`.
 * ("2026-12-22", 15) -> "2027-01-15"; ("2026-12-11", 12) -> "2026-12-12";
 * ("2026-12-12", 12) -> "2027-01-12".
 */
function nextDueDate(today: string, dayOfMonth: number): string {
  throw new Error("not implemented");
}

/**
 * A whole number from `min` to `max`, both included, using one call of `random`.
 */
function randomCents(random: Random, min: number, max: number): number {
  throw new Error("not implemented");
}

/**
 * Builds an Entry. `description` is the payee's text, a space, then the date's month and day
 * as four digits ("2026-04-12" -> "... 0412"). `merchant` is payee.merchant.
 */
function makeEntry(
  date: string,
  accountId: string,
  amountCents: number,
  payee: Payee,
  category: Category,
): Entry {
  throw new Error("not implemented");
}
```

## Context
Interfaces, constants (CHECKING etc., OPENING_BALANCES, PAYEES, SEED, FIRST_PAYDAY, DAY_MS) are at the top of packages/server/src/sample.ts (lines 1-95); read them. Data types are in packages/shared/src/schemas.ts. All date work uses UTC.

## Tests
packages/server/src/sample.test.ts: localDate, createRandom, input validation, due dates

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
