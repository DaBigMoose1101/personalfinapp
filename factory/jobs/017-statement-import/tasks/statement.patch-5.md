target: packages/shared/src/statement.ts
markers: iso-date, leading-date, csv-rows, full-dates, guess-statement-end

## Current code

```ts
/**
 * "YYYY-MM-DD" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years
 * included; else null.
 */
function isoDate(year: number, month: number, day: number): string | null {
  if (year < 1000 || year > 9999) return null;
  if (month < 1 || month > 12) return null;

  const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  // Leap year check
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  if (isLeap) daysInMonth[2] = 29;

  if (day < 1 || day > daysInMonth[month]) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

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
  const mDMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(\s|$)/);
  if (mDMatch) {
    const month = Number(mDMatch[1]!);
    const day = Number(mDMatch[2]!);
    let year: number | null = null;
    if (mDMatch[3]) {
      year = Number(mDMatch[3]!);
      if (year < 100) year += 2000;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const rest = trimmed.slice(mDMatch[0]!.length);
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
    const monthStr = monthMatch[1]!.toLowerCase();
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

    const day = Number(monthMatch[2]!);
    let year: number | null = null;
    if (monthMatch[3]) {
      year = Number(monthMatch[3]!);
    }
    if (day < 1 || day > 31) return null;

    const rest = trimmed.slice(monthMatch[0]!.length);
    return { month, day, year, rest };
  }

  return null;
}

/**
 * The rows of the records after mapping.headerRow (all of them for -1). Per record: date =
 * parseStatementDate of the date cell; a missing cell is "". For a single column, amount =
 * parseStatementAmount of it. For a split, parse both cells; a cell counts if it parses to nonzero
 * cents; exactly one of the two must count, and it is the amount. Sign: if amount.explicit is set,
 * it decides ("in" positive, "out" negative, using the absolute value). Else, single column: the
 * written sign if positiveIs is "in", reversed if "out". Else, split: the out column gives a
 * negative absolute value, the in column a positive one.
 * A record is skipped, and its `line` listed in skippedLines, when: no valid date, no amount, a
 * zero amount, or both split cells nonzero. description = cleanDescription of the description cell
 * ("" when the column is -1 or missing). Rows keep file order.
 */
export function csvRows(records: CsvRecord[], mapping: CsvMapping): ReadResult {
  const rows: ImportRow[] = [];
  const skippedLines: number[] = [];

  const recordsAfter = mapping.headerRow === -1 ? records : records.slice(mapping.headerRow + 1);

  for (const record of recordsAfter) {
    // Get date cell (empty string when missing)
    const dateCell = record.cells[mapping.date] ?? "";
    const date = parseStatementDate(dateCell);
    if (date === null) {
      skippedLines.push(record.line);
      continue;
    }

    // Get amount
    let amountCents: number | null = null;
    let hasAmount = false;

    if (mapping.amount.kind === "single") {
      const cell = record.cells[mapping.amount.column] ?? "";
      const parsed = parseStatementAmount(cell);
      if (parsed === null) {
        skippedLines.push(record.line);
        continue;
      }
      hasAmount = true;
      amountCents = parsed.cents;

      // Apply sign logic
      if (parsed.explicit !== null) {
        // explicit decides: "in" positive, "out" negative, using absolute value
        amountCents = parsed.explicit === "in" ? Math.abs(parsed.cents) : -Math.abs(parsed.cents);
      } else if (mapping.amount.positiveIs === "out") {
        // Reverse the written sign
        amountCents = -parsed.cents;
      }
      // else positiveIs "in": use written sign (already set)
    } else {
      // Split
      const outCell = record.cells[mapping.amount.out] ?? "";
      const inCell = record.cells[mapping.amount.in] ?? "";
      const outParsed = parseStatementAmount(outCell);
      const inParsed = parseStatementAmount(inCell);

      const outCounts = outParsed !== null && outParsed.cents !== 0;
      const inCounts = inParsed !== null && inParsed.cents !== 0;

      if (!outCounts && !inCounts) {
        skippedLines.push(record.line);
        continue;
      }
      if (outCounts && inCounts) {
        skippedLines.push(record.line);
        continue;
      }

      hasAmount = true;

      if (outCounts) {
        // Out column: negative absolute value
        amountCents = -Math.abs(outParsed!.cents);
      } else {
        // In column: positive absolute value
        amountCents = inParsed!.cents;
        if (amountCents === 0) amountCents = 0;
      }
    }

    // Check for zero amount
    if (!hasAmount || amountCents === 0) {
      skippedLines.push(record.line);
      continue;
    }

    // Get description
    let description = "";
    if (mapping.description !== -1) {
      const descCell = record.cells[mapping.description];
      if (descCell !== undefined) {
        description = cleanDescription(descCell);
      }
    }

    rows.push({ date, description, amountCents });
  }

  return { rows, skippedLines };
}

/**
 * Every date with a year in `text`, in order, with its start and end (exclusive) index. Forms:
 * M/D/YYYY, M/D/YY (20YY), YYYY-MM-DD, and "Jan 5, 2026" (month names as in leadingDate; the
 * comma is optional). A form inside a longer run of digits doesn't count. Impossible dates are
 * left out.
 */
function fullDates(text: string): FullDate[] {
  const results: FullDate[] = [];

  // Build month name alternatives for regex (special order for September)
  const monthAlts: string[] = [];
  for (const m of MONTH_NAMES) {
    const short = m.substring(0, 3);
    if (m === 'september') {
      monthAlts.push('sept', short, m);
    } else {
      monthAlts.push(short, m);
    }
  }
  const monthPattern = monthAlts.join('|');

  // Combined pattern for all date formats
  const dateRegex = new RegExp(
    `(?<![\\da-z])` +
    `(` +
    `(?:(\\d{1,2})/(\\d{1,2})/(\\d{4}|\\d{2}))` + // M/D/YYYY or M/D/YY
    `|(?:(\\d{4})-(\\d{2})-(\\d{2}))` + // YYYY-MM-DD
    `|(${monthPattern})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})` + // Month name format
    `)` +
    `(?![\\d/])`,
    'gi'
  );

  let match: RegExpExecArray | null;
  while ((match = dateRegex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    let year: number, month: number, day: number;

    if (match[3] !== undefined) {
      // M/D/YYYY or M/D/YY format
      month = parseInt(match[1]!, 10);
      day = parseInt(match[2]!, 10);
      let yearStr = match[3]!;
      year = parseInt(yearStr, 10);
      if (yearStr.length === 2) year += 2000;
    } else if (match[4] !== undefined) {
      // YYYY-MM-DD format
      year = parseInt(match[4]!, 10);
      month = parseInt(match[5]!, 10);
      day = parseInt(match[6]!, 10);
    } else {
      // Month name format
      const monthStr = match[7]!.toLowerCase();
      let monthIdx = MONTH_NAMES.findIndex(m => m === monthStr || m.slice(0, 3) === monthStr || (monthStr === "sept" && m === "september")) + 1;
      if (monthIdx === 0) continue;
      month = monthIdx;
      day = parseInt(match[8]!, 10);
      year = parseInt(match[9]!, 10);
    }

    const dateStr = isoDate(year, month, day);
    if (dateStr) {
      results.push({ date: dateStr, start, end });
    }
  }

  return results;
}

/**
 * The statement's last day, or null. First: the second date of the first range found, line by line:
 * two neighbouring fullDates on one line with only "-", "\u2013", "\u2014", "to" or "through"
 * (with any spaces, any case) between them. Else the latest full date anywhere that is no later
 * than `today` (YYYY-MM-DD) plus 60 days (compute in UTC). Else null.
 */
export function guessStatementEnd(lines: string[], today: string): string | null {
  // First: find two neighboring fullDates on one line with separator between them
  const separatorRegex = /^\s*(-|\u2013|\u2014|to|through)\s*$/i;

  for (const line of lines) {
    const dates = fullDates(line);
    for (let i = 0; i < dates.length - 1; i++) {
      const first = dates[i];
      const second = dates[i + 1];
      // Check if the text between them is only a separator
      const between = line.slice(first.end, second.start);
      if (separatorRegex.test(between)) {
        return second.date;
      }
    }
  }

  // Else: latest full date anywhere no later than today + 60 days (UTC)
  const todayDate = new Date(today + "T00:00:00Z");
  const cutoff = new Date(todayDate.getTime() + 60 * 24 * 60 * 60 * 1000);

  let latest: string | null = null;
  for (const line of lines) {
    const dates = fullDates(line);
    for (const d of dates) {
      if (d.date <= cutoff.toISOString().slice(0, 10)) {
        if (latest === null || d.date > latest) {
          latest = d.date;
        }
      }
    }
  }

  return latest;
}
```

## Diagnosis and fixes

1. iso-date: tsc "possibly undefined" on daysInMonth[month]: use daysInMonth[month]!.
2. leading-date: tsc "possibly undefined" on MONTH_NAMES[i].slice: use MONTH_NAMES[i]!.slice(0, 3).
3. csv-rows: split columns. A final CR or DR (explicit) must override the column: "4.00 CR" in the out column is +400. Without explicit: out column gives -Math.abs, in column gives +Math.abs (a "-7.00" in the in column is +700). So take `const p = outCounts ? outParsed! : inParsed!;` then amountCents = p.explicit === "in" ? Math.abs(p.cents) : p.explicit === "out" ? -Math.abs(p.cents) : outCounts ? -Math.abs(p.cents) : Math.abs(p.cents).
4. full-dates: the regex has an extra outer capturing group `(`...`)` so every group index is off by one ("Cannot read properties of undefined (reading 'toLowerCase')"). Make that outer group non-capturing: `(?:`.
5. guess-statement-end: tsc "possibly undefined": use dates[i]! and dates[i + 1]!.

## Context

MONTH_NAMES, isoDate, parseStatementAmount, parseStatementDate, cleanDescription are in the file.

## Tests

packages/shared/src/statement.test.ts: csvRows, guessStatementEnd.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
