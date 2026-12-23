target: packages/server/src/sample.ts
markers: pair-entries, checking-entries, payment-entries, card-entries, interest-entries, is-pending

## Functions
```ts
/**
 * Money moving between two of the user's accounts: two entries (made with makeEntry) on the
 * same date with the same payee and category, first -amountCents on `fromId`, then
 * +amountCents on `toId`. `amountCents` is positive.
 */
function pairEntries(
  date: string,
  fromId: string,
  toId: string,
  amountCents: number,
  payee: Payee,
  category: Category,
): Entry[] {
  throw new Error("not implemented");
}

/**
 * The CHECKING income and bills falling on `date` (none on most days). Amounts in cents;
 * money out is negative. Ranges are inclusive and use randomCents.
 * - every 14 days counted from FIRST_PAYDAY, before and after it: +235000, payroll, "income"
 * - April 10: +81200, taxRefund, "income"
 * - 1st: -165000, rent, "housing"
 * - 8th: -(8500..16000), electricity, "utilities"
 * - 10th: -4000, water, "utilities"
 * - 14th: -6500, internet, "utilities"
 * - 18th: -4500, phone, "utilities"
 * - 9th: -12800, carInsurance, "insurance"
 * - every Saturday: -(9000..14500), checkingGrocer, "groceries"
 */
function checkingEntries(date: string, random: Random): Entry[] {
  throw new Error("not implemented");
}

/**
 * The payments from CHECKING to other accounts falling on `date`, each made with pairEntries.
 * - 16th: 40000 to SAVINGS, savingsTransfer, "transfer"
 * - 15th: 140000 to CARD, cardPayment, "card_payment"
 * - 5th: 32500 to AUTO_LOAN, autoPayment, "loan_payment"
 * - 12th: 11000 to STUDENT_LOAN, studentPayment, "loan_payment"
 */
function paymentEntries(date: string): Entry[] {
  throw new Error("not implemented");
}

/**
 * The CARD purchases and refund falling on `date`. Purchases are negative. Ranges are
 * inclusive and use randomCents.
 * - every Wednesday: -(6000..11000), cardGrocer, "groceries"
 * - every Tuesday, Friday and Sunday: -(1200..4500), dining, "dining"
 * - one more dining purchase of the same range when `date` equals `today`, whatever the weekday
 *   (so a Tuesday `today` has two)
 * - every Monday: -(3200..5200), fuel, "transport"
 * - 3rd: -1599, streaming, "subscriptions"
 * - 11th: -1099, music, "subscriptions"
 * - 2nd: -3500, gym, "subscriptions"
 * - 6th, 17th and 24th: -(2500..12000), shopping, "shopping"
 * - the date 45 days before `today`: +3850, shoppingRefund, "shopping"
 * - 13th: -(1200..4800), pharmacy, "health"
 * - 7th and 21st: -(2000..5000), entertainment, "entertainment"
 */
function cardEntries(date: string, today: string, random: Random): Entry[] {
  throw new Error("not implemented");
}

/**
 * The interest falling on `date`, given each account's posted balance just before it.
 * Each amount is Math.round(Math.abs(balance) * annualPercent / 1200).
 * - 20th: CARD at 22.99; 5th: AUTO_LOAN at 6.9; 12th: STUDENT_LOAN at 5.5. Only when the
 *   balance is below 0. Negative amount, interestCharged, "interest".
 * - 28th: SAVINGS at 4. Only when the balance is above 0. Positive amount, interestPaid, "income".
 * No entry when the amount rounds to 0.
 */
function interestEntries(date: string, balances: Record<string, number>): Entry[] {
  throw new Error("not implemented");
}

/**
 * True only for a CARD purchase (accountId CARD, amountCents below 0, category not
 * "interest") dated `today` or the day before.
 */
function isPending(entry: Entry, today: string): boolean {
  throw new Error("not implemented");
}
```

## Context
Interfaces, constants (CHECKING etc., OPENING_BALANCES, PAYEES, SEED, FIRST_PAYDAY, DAY_MS) are at the top of packages/server/src/sample.ts (lines 1-95); read them. Data types are in packages/shared/src/schemas.ts. All date work uses UTC. parseDay, formatDay, randomCents and makeEntry in the same file are written; use them (weekday: new Date(parseDay(date) * DAY_MS).getUTCDay()).

## Tests
packages/server/src/sample.test.ts: the `sample data for %s` block

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
