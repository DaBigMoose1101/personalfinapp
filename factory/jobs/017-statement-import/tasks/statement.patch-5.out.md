# patch statement.patch-5

target: packages/shared/src/statement.ts
markers: iso-date, leading-date, csv-rows, full-dates, guess-statement-end

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix 5 functions in `packages/shared/src/statement.ts` based on the provided diagnosis and fix instructions.

Let me go through each marker:

1. **iso-date**: The issue is "possibly undefined" on `daysInMonth[month]`. I need to use `daysInMonth[month]!`.

2. **leading-date**: The issue is "possibly undefined" on `MONTH_NAMES[i].slice`. I need to use `MONTH_NAMES[i]!.slice(0, 3)`.

3. **csv-rows**: The split column logic needs to be fixed. According to the fix:
   - Take `const p = outCounts ? outParsed! : inParsed!;`
   - Then `amountCents = p.explicit === "in" ? Math.abs(p.cents) : p.explicit === "out" ? -Math.abs(p.cents) : outCounts ? -Math.abs(p.cents) : Math.abs(p.cents);`

4. **full-dates**: The regex has an extra outer capturing group `(`...`)` that shifts all group indices. I need to make it non-capturing: `(?:`.

5. **guess-statement-end**: The issue is "possibly undefined" on `dates[i]` and `dates[i + 1]`. I need to use `dates[i]!` and `dates[i + 1]!`.

Let me write the corrected functions one by one.

For **iso-date**:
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

  if (day < 1 || day > daysInMonth[month]!) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
```

For **leading-date**:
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
        monthStr === MONTH_NAMES[i]!.slice(0, 3) ||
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
```

For **csv-rows**:
```ts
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
        amountC

### Tool write_function

```
{"marker":"iso-date","code":"/**\n * \"YYYY-MM-DD\" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years\n * included; else null.\n */\nfunction isoDate(year: number, month: number, day: number): string | null {\n  if (year < 1000 || year > 9999) return null;\n  if (month < 1 || month > 12) return null;\n\n  const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];\n  // Leap year check\n  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);\n  if (isLeap) daysInMonth[2] = 29;\n\n  if (day < 1 || day > daysInMonth[month]!) return null;\n\n  return `${String(year).padStart(4, \"0\")}-${String(month).padStart(2, \"0\")}-${String(day).padStart(2, \"0\")}`;\n}\n"}
```

→

```
OK: wrote 17 lines between the iso-date markers; still to write: leading-date, csv-rows, full-dates, guess-statement-end
```

### Tool write_function

```
{"marker":"leading-date","code":"/**\n * The date a statement line starts with (leading whitespace allowed), and the rest of the line\n * after it, or null. Forms: \"M/D\", \"M/D/YY\" (year 20YY), \"M/D/YYYY\", and a month name followed by\n * a day, \"Jan 5\", optionally with \", 2026\" (\"Jan 5, 2026\"). Month names: any of MONTH_NAMES in\n * full, its first three letters, or \"sept\", any letter case, optionally followed by \".\". The date\n * must be followed by whitespace or the end of the line. month must be 1 to 12 and day 1 to 31\n * (whether the day exists in the month is not checked here). year is null when not written.\n */\nfunction leadingDate(line: string): LeadingDate | null {\n  const trimmed = line.trimStart();\n\n  // Try M/D pattern: M/D, M/D/YY (20YY), or M/D/YYYY\n  const mDMatch = trimmed.match(/^(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?(\\s|$)/);\n  if (mDMatch) {\n    const month = Number(mDMatch[1]!);\n    const day = Number(mDMatch[2]!);\n    let year: number | null = null;\n    if (mDMatch[3]) {\n      year = Number(mDMatch[3]!);\n      if (year < 100) year += 2000;\n    }\n    if (month < 1 || month > 12 || day < 1 || day > 31) return null;\n    const rest = trimmed.slice(mDMatch[0]!.length);\n    return { month, day, year, rest };\n  }\n\n  // Try month name pattern: \"Jan 5\", \"Jan 5, 2026\", \"January 5\", etc.\n  // Month names: full name, first 3 letters, or \"sept\", any case, optionally followed by \".\"\n  const monthNameAlternatives = MONTH_NAMES.map(m => m); // full names\n  const firstThree = MONTH_NAMES.map(m => m.slice(0, 3)); // first three letters\n  const allMonthNames = [...new Set([...monthNameAlternatives, ...firstThree, \"sept\"])];\n  allMonthNames.sort((a, b) => b.length - a.length);\n\n  const monthNamePattern = allMonthNames.join(\"|\");\n  const monthMatch = trimmed.match(new RegExp(`^(${monthNamePattern})\\\\.?\\\\s+(\\\\d{1,2})(?:,\\\\s*(\\\\d{4}))?(\\\\s|$)`, \"i\"));\n\n  if (monthMatch) {\n    const monthStr = monthMatch[1]!.toLowerCase();\n    let month = 0;\n    for (let i = 0; i < MONTH_NAMES.length; i++) {\n      if (\n        monthStr === MONTH_NAMES[i] ||\n        monthStr === MONTH_NAMES[i]!.slice(0, 3) ||\n        (monthStr === \"sept\" && i === 8)\n      ) {\n        month = i + 1;\n        break;\n      }\n    }\n    if (month === 0) return null;\n\n    const day = Number(monthMatch[2]!);\n    let year: number | null = null;\n    if (monthMatch[3]) {\n      year = Number(monthMatch[3]!);\n    }\n    if (day < 1 || day > 31) return null;\n\n    const rest = trimmed.slice(monthMatch[0]!.length);\n    return { month, day, year, rest };\n  }\n\n  return null;\n}\n"}
```

→

```
OK: wrote 64 lines between the leading-date markers; still to write: csv-rows, full-dates, guess-statement-end
```

### Tool write_function

```
{"marker":"csv-rows","code":"/**\n * The rows of the records after mapping.headerRow (all of them for -1). Per record: date =\n * parseStatementDate of the date cell; a missing cell is \"\". For a single column, amount =\n * parseStatementAmount of it. For a split, parse both cells; a cell counts if it parses to nonzero\n * cents; exactly one of the two must count, and it is the amount. Sign: if amount.explicit is set,\n * it decides (\"in\" positive, \"out\" negative, using the absolute value). Else, single column: the\n * written sign if positiveIs is \"in\", reversed if \"out\". Else, split: the out column gives a\n * negative absolute value, the in column a positive one.\n * A record is skipped, and its `line` listed in skippedLines, when: no valid date, no amount, a\n * zero amount, or both split cells nonzero. description = cleanDescription of the description cell\n * (\"\" when the column is -1 or missing). Rows keep file order.\n */\nexport function csvRows(records: CsvRecord[], mapping: CsvMapping): ReadResult {\n  const rows: ImportRow[] = [];\n  const skippedLines: number[] = [];\n\n  const recordsAfter = mapping.headerRow === -1 ? records : records.slice(mapping.headerRow + 1);\n\n  for (const record of recordsAfter) {\n    // Get date cell (empty string when missing)\n    const dateCell = record.cells[mapping.date] ?? \"\";\n    const date = parseStatementDate(dateCell);\n    if (date === null) {\n      skippedLines.push(record.line);\n      continue;\n    }\n\n    // Get amount\n    let amountCents: number | null = null;\n    let hasAmount = false;\n\n    if (mapping.amount.kind === \"single\") {\n      const cell = record.cells[mapping.amount.column] ?? \"\";\n      const parsed = parseStatementAmount(cell);\n      if (parsed === null) {\n        skippedLines.push(record.line);\n        continue;\n      }\n      hasAmount = true;\n      amountCents = parsed.cents;\n\n      // Apply sign logic\n      if (parsed.explicit !== null) {\n        // explicit decides: \"in\" positive, \"out\" negative, using absolute value\n        amountCents = parsed.explicit === \"in\" ? Math.abs(parsed.cents) : -Math.abs(parsed.cents);\n      } else if (mapping.amount.positiveIs === \"out\") {\n        // Reverse the written sign\n        amountCents = -parsed.cents;\n      }\n      // else positiveIs \"in\": use written sign (already set)\n    } else {\n      // Split\n      const outCell = record.cells[mapping.amount.out] ?? \"\";\n      const inCell = record.cells[mapping.amount.in] ?? \"\";\n      const outParsed = parseStatementAmount(outCell);\n      const inParsed = parseStatementAmount(inCell);\n\n      const outCounts = outParsed !== null && outParsed.cents !== 0;\n      const inCounts = inParsed !== null && inParsed.cents !== 0;\n\n      if (!outCounts && !inCounts) {\n        skippedLines.push(record.line);\n        continue;\n      }\n      if (outCounts && inCounts) {\n        skippedLines.push(record.line);\n        continue;\n      }\n\n      hasAmount = true;\n\n      // Fix: explicit must override column logic\n      const p = outCounts ? outParsed! : inParsed!;\n      if (p.explicit === \"in\") {\n        amountCents = Math.abs(p.cents);\n      } else if (p.explicit === \"out\") {\n        amountCents = -Math.abs(p.cents);\n      } else if (outCounts) {\n        amountCents = -Math.abs(p.cents);\n      } else {\n        amountCents = Math.abs(p.cents);\n      }\n    }\n\n    // Check for zero amount\n    if (!hasAmount || amountCents === 0) {\n      skippedLines.push(record.line);\n      continue;\n    }\n\n    // Get description\n    let description = \"\";\n    if (mapping.description !== -1) {\n      const descCell = record.cells[mapping.description];\n      if (descCell !== undefined) {\n        description = cleanDescription(descCell);\n      }\n    }\n\n    rows.push({ date, description, amountCents });\n  }\n\n  return { rows, skippedLines };\n}\n"}
```

→

```
OK: wrote 104 lines between the csv-rows markers; still to write: full-dates, guess-statement-end
```

### Tool write_function

```
{"marker":"full-dates","code":"/**\n * Every date with a year in `text`, in order, with its start and end (exclusive) index. Forms:\n * M/D/YYYY, M/D/YY (20YY), YYYY-MM-DD, and \"Jan 5, 2026\" (month names as in leadingDate; the\n * comma is optional). A form inside a longer run of digits doesn't count. Impossible dates are\n * left out.\n */\nfunction fullDates(text: string): FullDate[] {\n  const results: FullDate[] = [];\n\n  // Build month name alternatives for regex (special order for September)\n  const monthAlts: string[] = [];\n  for (const m of MONTH_NAMES) {\n    const short = m.substring(0, 3);\n    if (m === 'september') {\n      monthAlts.push('sept', short, m);\n    } else {\n      monthAlts.push(short, m);\n    }\n  }\n  const monthPattern = monthAlts.join('|');\n\n  // Combined pattern for all date formats (non-capturing outer group)\n  const dateRegex = new RegExp(\n    `(?<![\\\\da-z])` +\n    `(?:` +\n    `(?:(\\\\d{1,2})/(\\\\d{1,2})/(\\\\d{4}|\\\\d{2}))` + // M/D/YYYY or M/D/YY\n    `|(?:(\\\\d{4})-(\\\\d{2})-(\\\\d{2}))` + // YYYY-MM-DD\n    `|(${monthPattern})\\\\.?\\\\s+(\\\\d{1,2}),?\\\\s+(\\\\d{4})` + // Month name format\n    `)` +\n    `(?![\\\\d/])`,\n    'gi'\n  );\n\n  let match: RegExpExecArray | null;\n  while ((match = dateRegex.exec(text)) !== null) {\n    const start = match.index;\n    const end = start + match[0].length;\n\n    let year: number, month: number, day: number;\n\n    if (match[3] !== undefined) {\n      // M/D/YYYY or M/D/YY format\n      month = parseInt(match[1]!, 10);\n      day = parseInt(match[2]!, 10);\n      let yearStr = match[3]!;\n      year = parseInt(yearStr, 10);\n      if (yearStr.length === 2) year += 2000;\n    } else if (match[4] !== undefined) {\n      // YYYY-MM-DD format\n      year = parseInt(match[4]!, 10);\n      month = parseInt(match[5]!, 10);\n      day = parseInt(match[6]!, 10);\n    } else {\n      // Month name format\n      const monthStr = match[7]!.toLowerCase();\n      let monthIdx = MONTH_NAMES.findIndex(m => m === monthStr || m.slice(0, 3) === monthStr || (monthStr === \"sept\" && m === \"september\")) + 1;\n      if (monthIdx === 0) continue;\n      month = monthIdx;\n      day = parseInt(match[8]!, 10);\n      year = parseInt(match[9]!, 10);\n    }\n\n    const dateStr = isoDate(year, month, day);\n    if (dateStr) {\n      results.push({ date: dateStr, start, end });\n    }\n  }\n\n  return results;\n}\n"}
```

→

```
OK: wrote 70 lines between the full-dates markers; still to write: guess-statement-end
```

### Tool write_function

```
{"marker":"guess-statement-end","code":"/**\n * The statement's last day, or null. First: the second date of the first range found, line by line:\n * two neighbouring fullDates on one line with only \"-\", \"\\u2013\", \"\\u2014\", \"to\" or \"through\"\n * (with any spaces, any case) between them. Else the latest full date anywhere that is no later\n * than `today` (YYYY-MM-DD) plus 60 days (compute in UTC). Else null.\n */\nexport function guessStatementEnd(lines: string[], today: string): string | null {\n  // First: find two neighboring fullDates on one line with separator between them\n  const separatorRegex = /^\\s*(-|\\u2013|\\u2014|to|through)\\s*$/i;\n\n  for (const line of lines) {\n    const dates = fullDates(line);\n    for (let i = 0; i < dates.length - 1; i++) {\n      const first = dates[i]!;\n      const second = dates[i + 1]!;\n      // Check if the text between them is only a separator\n      const between = line.slice(first.end, second.start);\n      if (separatorRegex.test(between)) {\n        return second.date;\n      }\n    }\n  }\n\n  // Else: latest full date anywhere no later than today + 60 days (UTC)\n  const todayDate = new Date(today + \"T00:00:00Z\");\n  const cutoff = new Date(todayDate.getTime() + 60 * 24 * 60 * 60 * 1000);\n\n  let latest: string | null = null;\n  for (const line of lines) {\n    const dates = fullDates(line);\n    for (const d of dates) {\n      if (d.date <= cutoff.toISOString().slice(0, 10)) {\n        if (latest === null || d.date > latest) {\n          latest = d.date;\n        }\n      }\n    }\n  }\n\n  return latest;\n}\n"}
```

→

```
OK: wrote 41 lines between the guess-statement-end markers; all functions written
```

## Stopped: every marker written
