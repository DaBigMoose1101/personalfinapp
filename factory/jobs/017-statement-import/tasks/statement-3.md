target: packages/shared/src/statement.ts
markers: leading-date, trailing-money, heading-direction, resolve-year, statement-direction, statement-rows

## Functions

```ts
/**
 * The date a statement line starts with (leading whitespace allowed), and the rest of the line
 * after it, or null. Forms: "M/D", "M/D/YY" (year 20YY), "M/D/YYYY", and a month name followed by
 * a day, "Jan 5", optionally with ", 2026" ("Jan 5, 2026"). Month names: any of MONTH_NAMES in
 * full, its first three letters, or "sept", any letter case, optionally followed by ".". The date
 * must be followed by whitespace or the end of the line. month must be 1 to 12 and day 1 to 31
 * (whether the day exists in the month is not checked here). year is null when not written.
 */
function leadingDate(line: string): LeadingDate | null {
  throw new Error("not implemented");
}

/**
 * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
 * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
 * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
 * (any case) belongs to the money token before it. Take money tokens from the end while they
 * last. amounts are in line order; text is the remaining tokens joined with one space.
 */
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  throw new Error("not implemented");
}

/**
 * The direction a section heading announces, or null to leave the section unchanged. null for a
 * line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere). Else,
 * matching whole words or phrases without regard to case: any of IN_HEADINGS means "in", any of
 * OUT_HEADINGS means "out"; both or neither give null.
 */
function headingDirection(line: string): Direction | null {
  throw new Error("not implemented");
}

/**
 * The date with the given month and day in the latest year that makes it on or before `endDate`
 * (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
 */
function resolveYear(month: number, day: number, endDate: string): string | null {
  throw new Error("not implemented");
}

/**
 * Whether a statement row is money in or out. The first that applies:
 * 1. amount.explicit;
 * 2. amount.cents < 0 (written with a minus or parentheses): "out" for "checking" and "savings",
 *    "in" for "credit" and "loan";
 * 3. balance and previousBalance are both not null and balance - previousBalance equals plus or
 *    minus Math.abs(amount.cents): for "checking" and "savings" a rise is "in" and a fall "out";
 *    for "credit" and "loan" the balance is what is owed, so a rise is "out" and a fall "in";
 * 4. section, if not null;
 * 5. "out".
 */
function statementDirection(amount: ParsedAmount, type: Account["type"], balance: number | null, previousBalance: number | null, section: Direction | null): Direction {
  throw new Error("not implemented");
}

/**
 * The transactions in the text lines of a statement. Line numbers are 1-based.
 * For each line: if leadingDate(line) is null, only update the section: headingDirection(line),
 * if not null, becomes the current section. Otherwise it is a transaction line:
 * - after the date an optional second date (leadingDate of the rest) is dropped;
 * - {text, amounts} = trailingMoney(what remains). The first amount is the amount; if there are
 *   several, the last one is the running balance (its cents), else the balance is null;
 * - the date: isoDate(year, month, day) when the year is written, else resolveYear(month, day,
 *   endDate);
 * - the line gives no row, and is listed in skippedLines, if the date is null, there is no amount,
 *   the amount is zero, or text is "";
 * - else direction = statementDirection(amount, type, balance, the balance of the previous row
 *   (null if it had none or there is no previous row), section), and the row is {date,
 *   description: cleanDescription(text), amountCents: the absolute amount, negative for "out"}.
 * Text on following lines is ignored. Rows keep line order.
 */
export function statementRows(lines: string[], type: Account["type"], endDate: string): ReadResult {
  throw new Error("not implemented");
}
```

## Context

Types and constants are at the top of packages/shared/src/statement.ts (lines 1-50); read them there.
parseStatementAmount, isoDate and cleanDescription are already in the file.

## Tests

packages/shared/src/statement.test.ts: describe block statementRows.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. Pure code: no Node APIs, no zod. Money is integer cents, never -0 (write `x === 0 ? 0 : -x`). Compare strings with < and >, not localeCompare. In a regex, write the minus sign as \u2212. Statement lines may separate fields with tabs or spaces.
