# patch statement.patch-1

target: packages/shared/src/statement.ts
markers: parse-statement-amount, iso-date, parse-statement-date, parse-csv

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be fixed:

1. **parse-statement-amount**: The regex `^(\d{1,3}(?:,\d{3})*)(?:\.(\d{1,2}))?$` doesn't accept plain digits of any length. It needs to be `^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$`.

2. **iso-date**: This function looks fine. No changes needed based on the diagnosis.

3. **parse-statement-date**: 
   - "3/5/026" must be null: year should be `\d{4}|\d{2}` (not `\d{2,4}`)
   - "2026-03-05 later" must be null: after the date only end, or space/T followed by `\d{1,2}:` - regex should be `^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:.*)?$`

4. **parse-csv**: 
   - `currentCell` not reset after line break - need to set `currentCell = ""`
   - Line breaks inside quotes must advance `lineNumber`
   - Final record push based on `lineRaw` not being only whitespace, not based on cell contents

Let me look at the current code more carefully:

For **parse-statement-amount**:
- Current regex: `/^(\d{1,3}(?:,\d{3})*)(?:\.(\d{1,2}))?$/`
- New regex: `/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/`

For **parse-statement-date**:
- Current regex for M/D/YYYY: `/^(\d{1,2})([/-])(\d{1,2})\2(\d{2,4})$/`
- New: `/^(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})$/`
- Current regex for YYYY-MM-DD: `/^(\d{4})-(\d{2})-(\d{2})(?:\s|T|$)/`
- New: `/^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:.*)?$/`

For **parse-csv**:
- Need to reset `currentCell = ""` after line break
- Need to advance `lineNumber` when inside quotes and encountering line breaks
- Need to push final record when `lineRaw` is not only whitespace

Let me write the corrected functions:

For **parse-statement-amount**:
```typescript
export function parseStatementAmount(text: string): ParsedAmount | null {
  const s = text.trim();
  if (s.length === 0) return null;

  // Extract optional trailing CR/DR (case insensitive, with optional spaces before)
  let explicit: "in" | "out" | null = null;
  const upper = s.toUpperCase();
  if (upper.endsWith("CR") || upper.endsWith("DR")) {
    explicit = upper.endsWith("CR") ? "in" : "out";
    const before = s.slice(0, -2);
    const trimmedBefore = before.trimEnd();
    if (trimmedBefore.length === 0) return null;
    const betweenPart = before.slice(trimmedBefore.length);
    if (!/^\s*$/.test(betweenPart)) return null;
  }

  let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;

  // Count $ signs - must be 0 or 1
  const dollarCount = (amountPart.match(/\$/g) || []).length;
  if (dollarCount > 1) return null;
  amountPart = amountPart.replace(/\$/, "");

  // Check for signs - at most one sign type allowed
  let negative = false;
  let signUsed = false;

  // Leading sign: +, -, − (U+2212)
  if (amountPart.length > 0 && (amountPart[0] === "+" || amountPart[0] === "-" || amountPart.charCodeAt(0) === 0x2212)) {
    if (amountPart[0] !== "+") {
      negative = true;
    }
    signUsed = true;
    amountPart = amountPart.slice(1);
    if (amountPart.length === 0) return null;
  }

  // Parentheses around the number
  if (amountPart[0] === "(") {
    if (signUsed) return null;
    if (amountPart[amountPart.length - 1] !== ")") return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(1, -1);
    if (amountPart.length === 0) return null;
  }

  // Trailing sign: -, − (U+2212) - not +
  if (amountPart.length > 0 && (amountPart[amountPart.length - 1] === "-" || amountPart.charCodeAt(amountPart.length - 1) === 0x2212)) {
    if (signUsed) return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(0, -1);
    if (amountPart.length === 0) return null;
  }

  // Parse the number: digits with comma groups of exactly 3, optionally "." and 1-2 digits
  const numMatch = amountPart.match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/);
  if (!numMatch) return null;

  const wholeStr = numMatch[1]!.replace(/,/g, "");
  const fracStr = numMatch[2] || "";
  const whole = Number(wholeStr);
  const frac = Number(fracStr.padEnd(2, "0"));
  const cents = whole * 100 + frac;

  // Check MAX_AMOUNT_CENTS
  if (cents > MAX_AMOUNT_CENTS) return null;

  // Apply sign, zero is never -0
  const resultCents = negative ? (cents === 0 ? 0 : -cents) : cents;

  return { cents: resultCents, explicit };
}
```

For **parse-statement-date**:
```typescript
export function parseStatementDate(text: string): string | null {
  const s = text.trim();
  if (s.length === 0) return null;

  // Try YYYY-MM-DD format (with optional time suffix)
  const ymdMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:.*)?$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]!);
    const month = Number(ymdMatch[2]!);
    const day = Number(ymdMatch[3]!);
    return isoDate(year, month, day);
  }

  // Try M/D/YYYY, M/D/YY, M-D-YYYY, M-D-YY (separators must match)
  const sepMatch = s.match(/^(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})$/);
  if (sepMatch) {
    const month = Number(sepMatch[1]!);
    const day = Number(sepMatch[3]!);
    let year = Number(sepMatch[4]!);
    if (year < 100) year += 2000; // 2-digit year: 20YY
    return isoDate(year, month, day);
  }

  return null;
}
```

For **parse-csv**:
The fix instructions say:
- `currentCell` is not reset after a line break, so it leaks into the next record; set `currentCell = ""` there.
- Line breaks inside quotes must also advance `lineNumber` (CRLF counts once; a lone CR or LF counts once); the next record's line is `lineNumber` after the record's ending break.
- A file that is just `"` must give `[{ line: 1, cells: [""] }]`: push the final record when `lineRaw` is not only whitespace, not based on cell contents.

Let me trace through what happens with just `"`:
- We start with `inQuotes = false`, `currentCell = ""`, `lineRaw = ""`
- We see `"`, which triggers `inQuotes = true`
- We reach end of text
- In the final record handling: `currentCells.length > 0` is false, `currentCell.length > 0` is false
- So we don't push anything
- But we should push because `lineRaw` is

### Tool write_function

```
{"marker":"parse-statement-amount","code":"/**\n * Reads one amount written by a bank, or null if the text is anything else. No float arithmetic\n * (build cents from the digit strings: whole * 100 + fraction padded to two digits). The text is\n * trimmed. Then, all of it must be:\n * - optionally, at the end, \"CR\" (explicit \"in\") or \"DR\" (explicit \"out\"), any letter case,\n *   with or without spaces before it; otherwise explicit is null;\n * - at most one sign: a leading \"+\", \"-\" or \"\\u2212\" (minus sign); or a trailing \"-\" or \"\\u2212\"; or\n *   parentheses around the number. All but \"+\" make cents negative;\n * - at most one \"$\", before or after a leading sign or \"(\" (\"$-5\", \"-$5\", \"($5)\", \"$(5)\");\n * - the number: digits, either plain or with comma groups of exactly three (\"1,234,567\"), then\n *   optionally \".\" and 1 or 2 digits. \".5\", \"1,23\", \"1.234\" and inner spaces are null.\n * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is allowed). Zero is\n * cents 0, never -0. An empty text is null. Never throws.\n */\nexport function parseStatementAmount(text: string): ParsedAmount | null {\n  const s = text.trim();\n  if (s.length === 0) return null;\n\n  // Extract optional trailing CR/DR (case insensitive, with optional spaces before)\n  let explicit: \"in\" | \"out\" | null = null;\n  const upper = s.toUpperCase();\n  if (upper.endsWith(\"CR\") || upper.endsWith(\"DR\")) {\n    explicit = upper.endsWith(\"CR\") ? \"in\" : \"out\";\n    const before = s.slice(0, -2);\n    const trimmedBefore = before.trimEnd();\n    if (trimmedBefore.length === 0) return null;\n    const betweenPart = before.slice(trimmedBefore.length);\n    if (!/^\\s*$/.test(betweenPart)) return null;\n  }\n\n  let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;\n\n  // Count $ signs - must be 0 or 1\n  const dollarCount = (amountPart.match(/\\$/g) || []).length;\n  if (dollarCount > 1) return null;\n  amountPart = amountPart.replace(/\\$/, \"\");\n\n  // Check for signs - at most one sign type allowed\n  let negative = false;\n  let signUsed = false;\n\n  // Leading sign: +, -, − (U+2212)\n  if (amountPart.length > 0 && (amountPart[0] === \"+\" || amountPart[0] === \"-\" || amountPart.charCodeAt(0) === 0x2212)) {\n    if (amountPart[0] !== \"+\") {\n      negative = true;\n    }\n    signUsed = true;\n    amountPart = amountPart.slice(1);\n    if (amountPart.length === 0) return null;\n  }\n\n  // Parentheses around the number\n  if (amountPart[0] === \"(\") {\n    if (signUsed) return null;\n    if (amountPart[amountPart.length - 1] !== \")\") return null;\n    negative = true;\n    signUsed = true;\n    amountPart = amountPart.slice(1, -1);\n    if (amountPart.length === 0) return null;\n  }\n\n  // Trailing sign: -, − (U+2212) - not +\n  if (amountPart.length > 0 && (amountPart[amountPart.length - 1] === \"-\" || amountPart.charCodeAt(amountPart.length - 1) === 0x2212)) {\n    if (signUsed) return null;\n    negative = true;\n    signUsed = true;\n    amountPart = amountPart.slice(0, -1);\n    if (amountPart.length === 0) return null;\n  }\n\n  // Parse the number: digits, either plain or with comma groups of exactly 3, optionally \".\" and 1-2 digits\n  const numMatch = amountPart.match(/^(\\d+|\\d{1,3}(?:,\\d{3})+)(?:\\.(\\d{1,2}))?$/);\n  if (!numMatch) return null;\n\n  const wholeStr = numMatch[1]!.replace(/,/g, \"\");\n  const fracStr = numMatch[2] || \"\";\n  const whole = Number(wholeStr);\n  const frac = Number(fracStr.padEnd(2, \"0\"));\n  const cents = whole * 100 + frac;\n\n  // Check MAX_AMOUNT_CENTS\n  if (cents > MAX_AMOUNT_CENTS) return null;\n\n  // Apply sign, zero is never -0\n  const resultCents = negative ? (cents === 0 ? 0 : -cents) : cents;\n\n  return { cents: resultCents, explicit };\n}"}
```

→

```
OK: wrote 88 lines between the parse-statement-amount markers; still to write: iso-date, parse-statement-date, parse-csv
```

### Tool write_function

```
{"marker":"iso-date","code":"/**\n * \"YYYY-MM-DD\" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years\n * included; else null.\n */\nfunction isoDate(year: number, month: number, day: number): string | null {\n  if (year < 1000 || year > 9999) return null;\n  if (month < 1 || month > 12) return null;\n\n  const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];\n  // Leap year check\n  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);\n  if (isLeap) daysInMonth[2] = 29;\n\n  if (day < 1 || day > daysInMonth[month]) return null;\n\n  return `${String(year).padStart(4, \"0\")}-${String(month).padStart(2, \"0\")}-${String(day).padStart(2, \"0\")}`;\n}"}
```

→

```
OK: wrote 17 lines between the iso-date markers; still to write: parse-statement-date, parse-csv
```

### Tool write_function

```
{"marker":"parse-statement-date","code":"/**\n * The trimmed text as YYYY-MM-DD, or null. Accepted, and nothing else:\n * - YYYY-MM-DD, alone or followed by a space or \"T\" and a time (the time starts with 1 or 2\n *   digits and \":\"; whatever follows it is ignored);\n * - M/D/YYYY, M/D/YY (20YY), and both with \"-\" instead of \"/\" (the two separators must match).\n *   M and D are 1 or 2 digits.\n * It must be a real calendar date (use isoDate).\n */\nexport function parseStatementDate(text: string): string | null {\n  const s = text.trim();\n  if (s.length === 0) return null;\n\n  // Try YYYY-MM-DD format (with optional time suffix)\n  const ymdMatch = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:[ T]\\d{1,2}:.*)?$/);\n  if (ymdMatch) {\n    const year = Number(ymdMatch[1]!);\n    const month = Number(ymdMatch[2]!);\n    const day = Number(ymdMatch[3]!);\n    return isoDate(year, month, day);\n  }\n\n  // Try M/D/YYYY, M/D/YY, M-D-YYYY, M-D-YY (separators must match)\n  const sepMatch = s.match(/^(\\d{1,2})([/-])(\\d{1,2})\\2(\\d{4}|\\d{2})$/);\n  if (sepMatch) {\n    const month = Number(sepMatch[1]!);\n    const day = Number(sepMatch[3]!);\n    let year = Number(sepMatch[4]!);\n    if (year < 100) year += 2000; // 2-digit year: 20YY\n    return isoDate(year, month, day);\n  }\n\n  return null;\n}"}
```

→

```
OK: wrote 33 lines between the parse-statement-date markers; still to write: parse-csv
```

### Tool write_function

```
{"marker":"parse-csv","code":"/**\n * The records of a CSV text, each with the 1-based line it starts on. A leading BOM (U+FEFF) is\n * dropped. The delimiter is delimiterOf(text). A cell that starts with a double quote is quoted:\n * it may hold delimiters and line breaks, and \"\" means one quote; characters after the closing\n * quote up to the delimiter are kept as they are. A quote elsewhere in a cell is an ordinary\n * character. CRLF, LF and CR each end a record and each count as one line, also inside quotes\n * (where the cell keeps the characters as written). Blank lines (whose text is only whitespace)\n * are dropped but still counted. An unclosed quote runs to the end of the text. Cells are not\n * trimmed. A final line break adds no record. Never throws.\n */\nexport function parseCsv(text: string): CsvRecord[] {\n  // Strip leading BOM\n  if (text.length > 0 && text.charCodeAt(0) === 0xfeff) {\n    text = text.slice(1);\n  }\n\n  const delimiter = delimiterOf(text);\n  const records: CsvRecord[] = [];\n\n  let i = 0;\n  const len = text.length;\n  let lineNumber = 1;\n  let currentCells: string[] = [];\n  let currentCell = \"\";\n  let inQuotes = false;\n  let recordStartLine = 1;\n  let lineRaw = \"\";\n\n  while (i < len) {\n    const ch = text[i];\n\n    if (inQuotes) {\n      if (ch === '\"') {\n        if (i + 1 < len && text[i + 1] === '\"') {\n          currentCell += '\"';\n          lineRaw += ch;\n          i += 2;\n        } else {\n          inQuotes = false;\n          lineRaw += ch;\n          i++;\n        }\n      } else if (ch === \"\\r\" || ch === \"\\n\") {\n        currentCell += ch;\n        lineRaw += ch;\n        lineNumber++;\n\n        if (ch === \"\\r\" && i + 1 < len && text[i + 1] === \"\\n\") {\n          i += 2;\n        } else {\n          i++;\n        }\n      } else {\n        currentCell += ch;\n        lineRaw += ch;\n        i++;\n      }\n    } else {\n      if (ch === '\"' && currentCell.length === 0) {\n        inQuotes = true;\n        lineRaw += ch;\n        i++;\n      } else if (ch === delimiter) {\n        currentCells.push(currentCell);\n        lineRaw += ch;\n        currentCell = \"\";\n        i++;\n      } else if (ch === \"\\r\" || ch === \"\\n\") {\n        currentCells.push(currentCell);\n        lineRaw += ch;\n\n        if (!/^\\s*$/.test(lineRaw)) {\n          records.push({ line: recordStartLine, cells: [...currentCells] });\n        }\n\n        currentCells = [];\n        currentCell = \"\";\n        lineRaw = \"\";\n        recordStartLine = lineNumber + 1;\n        lineNumber++;\n\n        if (ch === \"\\r\" && i + 1 < len && text[i + 1] === \"\\n\") {\n          i += 2;\n        } else {\n          i++;\n        }\n      } else {\n        currentCell += ch;\n        lineRaw += ch;\n        i++;\n      }\n    }\n  }\n\n  // Final record (no trailing line break)\n  if (lineRaw.length > 0 && !/^\\s*$/.test(lineRaw)) {\n    currentCells.push(currentCell);\n    records.push({ line: recordStartLine, cells: [...currentCells] });\n  }\n\n  return records;\n}"}
```

→

```
OK: wrote 102 lines between the parse-csv markers; all functions written
```

## Stopped: every marker written
