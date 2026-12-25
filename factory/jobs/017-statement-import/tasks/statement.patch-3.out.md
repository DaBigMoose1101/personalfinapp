# patch statement.patch-3

target: packages/shared/src/statement.ts
markers: leading-date, trailing-money, heading-direction, statement-rows

## Turn 1 (tool_calls)

### Thinking

Let me analyze the task:

1. I need to fix 4 functions in `packages/shared/src/statement.ts`:
   - `leading-date`
   - `trailing-money`
   - `heading-direction`
   - `statement-rows`

2. The diagnosis provides specific fixes:
   - **leading-date**: The year pattern should be `(\d{4}|\d{2})` not `\d{2,4}`
   - **trailing-money**: CR/DR merging issue - the regex needs to account for space between amount and CR/DR
   - **heading-direction**: Should check for `\d\.\d{2}` not just any digit `\d`, and use word boundaries for headings
   - **statement-rows**: Need to add `!` for array indexing and regex groups

3. General TypeScript constraints:
   - No `any`, `@ts-ignore`, or casts
   - Use `!` where array element or regex group is used
   - Keep signatures and doc comments unchanged
   - No new functions, classes, or imports

Let me write each function:

### 1. leading-date
The fix is simple: change `\d{2,4}` to `(\d{4}|\d{2})` in the regex.

Also need to add `!` for array access and regex groups.

### 2. trailing-money
The fix is to change the regex to `/\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i` and test the token with it.

Also need to add `!` for array access.

### 3. heading-direction
The fix is:
- Change `/\d/.test(line)` to `/\d\.\d{2}/.test(line)`
- Use word boundaries: `new RegExp(`\\b${heading}\\b`, "i")`

Also need to add `!` for array access.

### 4. statement-rows
Need to add `!` for array access like `amounts[0]`, `amounts.length - 1`, etc.

Let me write the corrected functions:

```ts
// leading-date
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
```

Wait, I need to be careful. The regex groups are captured, so `mDMatch[1]` etc. are `string | undefined`. I need to use `!` after accessing them.

Actually, looking more carefully at the regex:
- `mDMatch[1]` is the month (captured group 1)
- `mDMatch[2]` is the day (captured group 2)
- `mDMatch[3]` is the year (captured group 3, optional)
- `mDMatch[4]` is the whitespace or end (captured group 4)

Since we're inside an `if (mDMatch)` block, we know the match succeeded, so groups 1 and 2 are guaranteed to exist. Group 3 is optional (the year part is optional in the regex), so we need to check `if (mDMatch[3])` before accessing it.

Let me revise:

```ts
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

  // ... rest stays the same but with ! for array access
}
```

For the month name pattern, the regex is:
`^(${monthNamePattern})\\.?\\s+(\\d{1,2})(?:,\\s*(\\d{4}))?(\\s|$)`

Groups:
1. Month name
2. Day
3. Year (optional)
4. Whitespace or end

So:
```ts
if (monthMatch) {
  const monthStr = monthMatch[1]!.toLowerCase();
  // ...
  const day = Number(monthMatch[2]!);
  let year: number | null = null;
  if (monthMatch[3]) {
    year = Number(monthMatch[3]!);
  }
  // ...
  const rest = trimmed.slice(monthMatch[0]!.length);
}
```

Now for trailing-money:

The issue is that when we merge CR/DR with the previous token, we get "4.00 CR" (with a space), and the regex `/\.\d{2}[\)\u2212\-CRDR]*$/` doesn't match because of the space.

The fix is to use `/\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i` to test the token.

Let me write this:

```ts
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  const tokens = line.trim().split(/\s+/);
  const amounts: ParsedAmount[] = [];

  // First, handle CR/DR tokens: a separate token "CR" or "DR" (any case) belongs to the money token before it
  const processedTokens: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i]!;
    const upper = token.toUpperCase();
    if (upper === "CR" || upper

### Tool write_function

```
{"marker":"leading-date","code":"/**\n * The date a statement line starts with (leading whitespace allowed), and the rest of the line\n * after it, or null. Forms: \"M/D\", \"M/D/YY\" (year 20YY), \"M/D/YYYY\", and a month name followed by\n * a day, \"Jan 5\", optionally with \", 2026\" (\"Jan 5, 2026\"). Month names: any of MONTH_NAMES in\n * full, its first three letters, or \"sept\", any letter case, optionally followed by \".\". The date\n * must be followed by whitespace or the end of the line. month must be 1 to 12 and day 1 to 31\n * (whether the day exists in the month is not checked here). year is null when not written.\n */\nfunction leadingDate(line: string): LeadingDate | null {\n  const trimmed = line.trimStart();\n\n  // Try M/D pattern: M/D, M/D/YY (20YY), or M/D/YYYY\n  const mDMatch = trimmed.match(/^(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?(\\s|$)/);\n  if (mDMatch) {\n    const month = Number(mDMatch[1]!);\n    const day = Number(mDMatch[2]!);\n    let year: number | null = null;\n    if (mDMatch[3]) {\n      year = Number(mDMatch[3]!);\n      if (year < 100) year += 2000;\n    }\n    if (month < 1 || month > 12 || day < 1 || day > 31) return null;\n    const rest = trimmed.slice(mDMatch[0]!.length);\n    return { month, day, year, rest };\n  }\n\n  // Try month name pattern: \"Jan 5\", \"Jan 5, 2026\", \"January 5\", etc.\n  // Month names: full name, first 3 letters, or \"sept\", any case, optionally followed by \".\"\n  const monthNameAlternatives = MONTH_NAMES.map(m => m); // full names\n  const firstThree = MONTH_NAMES.map(m => m.slice(0, 3)); // first three letters\n  const allMonthNames = [...new Set([...monthNameAlternatives, ...firstThree, \"sept\"])];\n  allMonthNames.sort((a, b) => b.length - a.length);\n\n  const monthNamePattern = allMonthNames.join(\"|\");\n  const monthMatch = trimmed.match(new RegExp(`^(${monthNamePattern})\\\\.?\\\\s+(\\\\d{1,2})(?:,\\\\s*(\\\\d{4}))?(\\\\s|$)`, \"i\"));\n\n  if (monthMatch) {\n    const monthStr = monthMatch[1]!.toLowerCase();\n    let month = 0;\n    for (let i = 0; i < MONTH_NAMES.length; i++) {\n      if (\n        monthStr === MONTH_NAMES[i] ||\n        monthStr === MONTH_NAMES[i].slice(0, 3) ||\n        (monthStr === \"sept\" && i === 8)\n      ) {\n        month = i + 1;\n        break;\n      }\n    }\n    if (month === 0) return null;\n\n    const day = Number(monthMatch[2]!);\n    let year: number | null = null;\n    if (monthMatch[3]) {\n      year = Number(monthMatch[3]!);\n    }\n    if (day < 1 || day > 31) return null;\n\n    const rest = trimmed.slice(monthMatch[0]!.length);\n    return { month, day, year, rest };\n  }\n\n  return null;\n}\n"}
```

→

```
OK: wrote 64 lines between the leading-date markers; still to write: trailing-money, heading-direction, statement-rows
```

### Tool write_function

```
{"marker":"trailing-money","code":"/**\n * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A\n * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a \".\"\n * followed by two digits, then only \")\", \"-\", \"\\u2212\", \"CR\" or \"DR\"). A separate token \"CR\" or \"DR\"\n * (any case) belongs to the money token before it. Take money tokens from the end while they\n * last. amounts are in line order; text is the remaining tokens joined with one space.\n */\nfunction trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {\n  // Split the line at whitespace into tokens\n  const tokens = line.trim().split(/\\s+/);\n  const amounts: ParsedAmount[] = [];\n\n  // First, handle CR/DR tokens: a separate token \"CR\" or \"DR\" (any case) belongs to the money token before it\n  // We need to process from the end, so let's first merge CR/DR into the preceding token\n  const processedTokens: string[] = [];\n  let i = 0;\n  while (i < tokens.length) {\n    const token = tokens[i]!;\n    const upper = token.toUpperCase();\n    if (upper === \"CR\" || upper === \"DR\") {\n      // This CR/DR belongs to the previous token\n      if (processedTokens.length > 0) {\n        processedTokens[processedTokens.length - 1] = processedTokens[processedTokens.length - 1] + \" \" + token;\n      }\n      // If no previous token, just skip (CR/DR at start of line doesn't belong to anything)\n    } else {\n      processedTokens.push(token);\n    }\n    i++;\n  }\n\n  // Now take money tokens from the end while they last\n  // A money token is one that parseStatementAmount accepts AND that has exactly two decimals\n  // (a \".\" followed by two digits, then only \")\", \"-\", \"\\u2212\", \"CR\" or \"DR\")\n  while (processedTokens.length > 0) {\n    const lastToken = processedTokens[processedTokens.length - 1]!;\n    // Check if it has exactly two decimals: \".\" followed by two digits, then only \")\", \"-\", \"\\u2212\", \"CR\" or \"DR\"\n    const hasTwoDecimals = /\\.\\d{2}\\s*[)\\u2212-]?\\s*(CR|DR)?$/i.test(lastToken);\n    if (!hasTwoDecimals) break;\n\n    const parsed = parseStatementAmount(lastToken);\n    if (parsed === null) break;\n\n    amounts.push(parsed);\n    processedTokens.pop();\n  }\n\n  // amounts are in line order (they were collected from end, so reverse)\n  amounts.reverse();\n\n  // text is the remaining tokens joined with one space\n  const text = processedTokens.join(\" \");\n\n  return { text, amounts };\n}\n"}
```

→

```
OK: wrote 55 lines between the trailing-money markers; still to write: heading-direction, statement-rows
```

### Tool write_function

```
{"marker":"heading-direction","code":"/**\n * The direction a section heading announces, or null to leave the section unchanged. null for a\n * line with a leading date (leadingDate) or an amount (a digit, \".\", two digits anywhere). Else,\n * matching whole words or phrases without regard to case: any of IN_HEADINGS means \"in\", any of\n * OUT_HEADINGS means \"out\"; both or neither give null.\n */\nfunction headingDirection(line: string): Direction | null {\n  // null for a line with a leading date (leadingDate) or an amount (a digit, \".\", two digits anywhere)\n  if (leadingDate(line) !== null) return null;\n  if (/\\d\\.\\d{2}/.test(line)) return null;\n\n  const lower = line.trim().toLowerCase();\n\n  let hasIn = false;\n  let hasOut = false;\n\n  for (const heading of IN_HEADINGS) {\n    if (new RegExp(`\\\\b${heading}\\\\b`, \"i\").test(line)) {\n      hasIn = true;\n    }\n  }\n\n  for (const heading of OUT_HEADINGS) {\n    if (new RegExp(`\\\\b${heading}\\\\b`, \"i\").test(line)) {\n      hasOut = true;\n    }\n  }\n\n  if (hasIn && hasOut) return null;\n  if (hasIn) return \"in\";\n  if (hasOut) return \"out\";\n  return null;\n}\n"}
```

→

```
OK: wrote 33 lines between the heading-direction markers; still to write: statement-rows
```

### Tool write_function

```
{"marker":"statement-rows","code":"/**\n * The transactions in the text lines of a statement. Line numbers are 1-based.\n * For each line: if leadingDate(line) is null, only update the section: headingDirection(line),\n * if not null, becomes the current section. Otherwise it is a transaction line:\n * - after the date an optional second date (leadingDate of the rest) is dropped;\n * - {text, amounts} = trailingMoney(what remains). The first amount is the amount; if there are\n *   several, the last one is the running balance (its cents), else the balance is null;\n * - the date: isoDate(year, month, day) when the year is written, else resolveYear(month, day,\n *   endDate);\n * - the line gives no row, and is listed in skippedLines, if the date is null, there is no amount,\n *   the amount is zero, or text is \"\";\n * - else direction = statementDirection(amount, type, balance, the balance of the previous row\n *   (null if it had none or there is no previous row), section), and the row is {date,\n *   description: cleanDescription(text), amountCents: the absolute amount, negative for \"out\"}.\n * Text on following lines is ignored. Rows keep line order.\n */\nexport function statementRows(lines: string[], type: Account[\"type\"], endDate: string): ReadResult {\n  const rows: ImportRow[] = [];\n  const skippedLines: number[] = [];\n  let section: Direction | null = null;\n  let previousBalance: number | null = null;\n\n  for (let i = 0; i < lines.length; i++) {\n    const line = lines[i]!;\n    const leading = leadingDate(line);\n\n    if (leading === null) {\n      const dir = headingDirection(line);\n      if (dir !== null) {\n        section = dir;\n      }\n      continue;\n    }\n\n    let rest = leading.rest;\n    const secondDate = leadingDate(rest);\n    if (secondDate !== null) {\n      rest = secondDate.rest;\n    }\n\n    const { text, amounts } = trailingMoney(rest);\n\n    const date = leading.year !== null\n      ? isoDate(leading.year, leading.month, leading.day)\n      : resolveYear(leading.month, leading.day, endDate);\n\n    if (date === null || amounts.length === 0 || amounts[0]!.cents === 0 || text === \"\") {\n      skippedLines.push(i + 1);\n      continue;\n    }\n\n    const amount = amounts[0]!;\n    const balance = amounts.length > 1 ? amounts[amounts.length - 1]!.cents : null;\n    const direction = statementDirection(amount, type, balance, previousBalance, section);\n    const amountCents = direction === \"out\" ? -Math.abs(amount.cents) : Math.abs(amount.cents);\n\n    rows.push({\n      date,\n      description: cleanDescription(text),\n      amountCents,\n    });\n\n    previousBalance = balance !== null ? balance : null;\n  }\n\n  return { rows, skippedLines };\n}\n"}
```

→

```
OK: wrote 67 lines between the statement-rows markers; all functions written
```

## Stopped: every marker written
