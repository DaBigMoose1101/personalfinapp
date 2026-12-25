target: packages/shared/src/statement.ts
markers: full-dates, guess-statement-end

## Current code

```ts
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
    `(?<!\\d)` +
    `(` +
    `(?:(\\d{1,2})/(\\d{1,2})/(\\d{2,4}))` + // M/D/YYYY or M/D/YY
    `|(?:(\\d{4})-(\\d{1,2})-(\\d{1,2}))` + // YYYY-MM-DD
    `|(${monthPattern})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})` + // Month name format
    `)` +
    `(?![\\d/])`,
    'i'
  );

  let match: RegExpExecArray | null;
  while ((match = dateRegex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    let year: number, month: number, day: number;

    if (match[3] !== undefined) {
      // M/D/YYYY or M/D/YY format
      month = parseInt(match[1], 10);
      day = parseInt(match[2], 10);
      let yearStr = match[3];
      year = parseInt(yearStr, 10);
      if (yearStr.length === 2) year += 2000;
    } else if (match[4] !== undefined) {
      // YYYY-MM-DD format
      year = parseInt(match[4], 10);
      month = parseInt(match[5], 10);
      day = parseInt(match[6], 10);
    } else {
      // Month name format
      const monthStr = match[7].toLowerCase();
      let monthIdx = -1;
      for (let i = 0; i < MONTH_NAMES.length; i++) {
        if (MONTH_NAMES[i].startsWith(monthStr) || monthStr === 'sept') {
          monthIdx = i + 1;
          break;
        }
      }
      if (monthIdx === -1) continue;
      month = monthIdx;
      day = parseInt(match[8], 10);
      year = parseInt(match[9], 10);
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
  const separatorRegex = /\s*[-\u2013\u2014to]\s*/i;

  for (const line of lines) {
    const dates = fullDates(line);
    for (let i = 0; i < dates.length - 1; i++) {
      const first = dates[i];
      const second = dates[i + 1];
      // Check if the text between them is only a separator
      const between = line.slice(first.end, second.start);
      if (separatorRegex.test(between) && between.replace(separatorRegex, '').trim() === '') {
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

`tsc` fails with TS2532/TS18048/TS2345 "possibly undefined" wherever an array element or regex group is used; add `!` (or a safe fallback) at each such place.
1. full-dates: `dateRegex.exec` is called in a while loop on a regex without the "g" flag, so it loops forever and runs out of memory. Use flags "gi".
2. The year in M/D/Y must be (\d{4}|\d{2}). YYYY-MM-DD uses exactly 2 digits for month and day. A month name must not follow a letter: use (?<![\da-z]) as the look-behind. Map a month name with MONTH_NAMES.findIndex(m => m === s || m.slice(0, 3) === s || (s === "sept" && m === "september")) + 1.
3. guess-statement-end: the separator class [-\u2013\u2014to] is wrong. The text between the two dates must match /^\s*(-|\u2013|\u2014|to|through)\s*$/i.

## Context

FullDate = { date, start, end }. MONTH_NAMES (lower case full names) and isoDate are in the file.

## Tests

packages/shared/src/statement.test.ts: guessStatementEnd.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
