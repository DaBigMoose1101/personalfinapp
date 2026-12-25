target: packages/shared/src/statement.ts
markers: leading-date, trailing-money, heading-direction, statement-rows

## Current code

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
  const trimmed = line.trimStart();

  // Try M/D pattern: M/D, M/D/YY (20YY), or M/D/YYYY
  const mDMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(\s|$)/);
  if (mDMatch) {
    const month = Number(mDMatch[1]);
    const day = Number(mDMatch[2]);
    let year: number | null = null;
    if (mDMatch[3]) {
      year = Number(mDMatch[3]);
      if (year < 100) year += 2000;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const rest = trimmed.slice(mDMatch[0].length);
    return { month, day, year, rest };
  }

  // Try month name pattern: "Jan 5", "Jan 5, 2026", "January 5", etc.
  // Month names: full name, first 3 letters, or "sept", any case, optionally followed by "."
  const monthNameAlternatives = MONTH_NAMES.map(m => m); // full names
  const firstThree = MONTH_NAMES.map(m => m.slice(0, 3)); // first three letters
  const allMonthNames = [...new Set([...monthNameAlternatives, ...firstThree, "sept"])];
  allMonthNames.sort((a, b) => b.length - a.length);

  const monthNamePattern = allMonthNames.join("|");
  const monthMatch = trimmed.match(new RegExp(`^(${monthNamePattern})\\.?\\s+(\\d{1,2})(?:,\\s*(\\d{4}))?(\\s|$)`, "i"));

  if (monthMatch) {
    const monthStr = monthMatch[1].toLowerCase();
    let month = 0;
    for (let i = 0; i < MONTH_NAMES.length; i++) {
      if (
        monthStr === MONTH_NAMES[i] ||
        monthStr === MONTH_NAMES[i].slice(0, 3) ||
        (monthStr === "sept" && i === 8)
      ) {
        month = i + 1;
        break;
      }
    }
    if (month === 0) return null;

    const day = Number(monthMatch[2]);
    let year: number | null = null;
    if (monthMatch[3]) {
      year = Number(monthMatch[3]);
    }
    if (day < 1 || day > 31) return null;

    const rest = trimmed.slice(monthMatch[0].length);
    return { month, day, year, rest };
  }

  return null;
}

/**
 * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
 * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
 * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
 * (any case) belongs to the money token before it. Take money tokens from the end while they
 * last. amounts are in line order; text is the remaining tokens joined with one space.
 */
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  // Split the line at whitespace into tokens
  const tokens = line.trim().split(/\s+/);
  const amounts: ParsedAmount[] = [];

  // First, handle CR/DR tokens: a separate token "CR" or "DR" (any case) belongs to the money token before it
  // We need to process from the end, so let's first merge CR/DR into the preceding token
  const processedTokens: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const upper = token.toUpperCase();
    if (upper === "CR" || upper === "DR") {
      // This CR/DR belongs to the previous token
      if (processedTokens.length > 0) {
        processedTokens[processedTokens.length - 1] = processedTokens[processedTokens.length - 1] + " " + token;
      }
      // If no previous token, just skip (CR/DR at start of line doesn't belong to anything)
    } else {
      processedTokens.push(token);
    }
    i++;
  }

  // Now take money tokens from the end while they last
  // A money token is one that parseStatementAmount accepts AND that has exactly two decimals
  // (a "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR")
  while (processedTokens.length > 0) {
    const lastToken = processedTokens[processedTokens.length - 1];
    // Check if it has exactly two decimals: "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"
    const hasTwoDecimals = /\.\d{2}[\)\u2212\-CRDR]*$/.test(lastToken);
    if (!hasTwoDecimals) break;

    const parsed = parseStatementAmount(lastToken);
    if (parsed === null) break;

    amounts.push(parsed);
    processedTokens.pop();
  }

  // amounts are in line order (they were collected from end, so reverse)
  amounts.reverse();

  // text is the remaining tokens joined with one space
  const text = processedTokens.join(" ");

  return { text, amounts };
}

/**
 * The direction a section heading announces, or null to leave the section unchanged. null for a
 * line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere). Else,
 * matching whole words or phrases without regard to case: any of IN_HEADINGS means "in", any of
 * OUT_HEADINGS means "out"; both or neither give null.
 */
function headingDirection(line: string): Direction | null {
  // null for a line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere)
  if (leadingDate(line) !== null) return null;
  if (/\d/.test(line)) return null;

  const lower = line.trim().toLowerCase();

  let hasIn = false;
  let hasOut = false;

  for (const heading of IN_HEADINGS) {
    if (lower.includes(heading.toLowerCase())) {
      hasIn = true;
    }
  }

  for (const heading of OUT_HEADINGS) {
    if (lower.includes(heading.toLowerCase())) {
      hasOut = true;
    }
  }

  if (hasIn && hasOut) return null;
  if (hasIn) return "in";
  if (hasOut) return "out";
  return null;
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
  const rows: ImportRow[] = [];
  const skippedLines: number[] = [];
  let section: Direction | null = null;
  let previousBalance: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const leading = leadingDate(line);

    if (leading === null) {
      const dir = headingDirection(line);
      if (dir !== null) {
        section = dir;
      }
      continue;
    }

    let rest = leading.rest;
    const secondDate = leadingDate(rest);
    if (secondDate !== null) {
      rest = secondDate.rest;
    }

    const { text, amounts } = trailingMoney(rest);

    const date = leading.year !== null
      ? isoDate(leading.year, leading.month, leading.day)
      : resolveYear(leading.month, leading.day, endDate);

    if (date === null || amounts.length === 0 || amounts[0].cents === 0 || text === "") {
      skippedLines.push(i + 1);
      continue;
    }

    const amount = amounts[0];
    const balance = amounts.length > 1 ? amounts[amounts.length - 1].cents : null;
    const direction = statementDirection(amount, type, balance, previousBalance, section);
    const amountCents = direction === "out" ? -Math.abs(amount.cents) : Math.abs(amount.cents);

    rows.push({
      date,
      description: cleanDescription(text),
      amountCents,
    });

    previousBalance = balance !== null ? balance : null;
  }

  return { rows, skippedLines };
}
```

## Diagnosis and fixes

`tsc` fails with TS2532/TS18048/TS2345 "possibly undefined" wherever an array element or regex group is used; add `!` (or a safe fallback) at each such place.
1. leading-date: the year after M/D/ is (\d{4}|\d{2}), not \d{2,4}.
2. trailing-money: a separate "CR"/"DR" is merged as "4.00 CR", which the two-decimals regex rejects because of the space. Use /\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i (test: the line "Store credit 4.00 CR" must give one amount). Test the token with it.
3. heading-direction: return null only for a leading date or /\d\.\d{2}/ (not any digit). Match whole words: build new RegExp(`\\b${heading}\\b`, "i") for each heading, so "Paychecks" is not "checks".

## Context

ParsedAmount = { cents, explicit }. parseStatementAmount, isoDate, resolveYear, statementDirection, cleanDescription are in the file.

## Tests

packages/shared/src/statement.test.ts: statementRows.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
