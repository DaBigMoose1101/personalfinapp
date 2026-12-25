target: packages/shared/src/statement.ts
markers: find-header, longest-text-column, guess-columns, duplicate-rows, list-imports

## Current code

```ts
/**
 * The header among the first 20 records: the first one whose cells (trimmed, lower case) hold a
 * name of DATE_NAMES and either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of
 * IN_NAMES. null if none. In it, each column is the cell matching the earliest name of its list
 * (list order is the preference, not column order). If both out and in are there the amount is
 * "split", even when an amount name is there too. headerRow is the record's index; description is
 * the column of DESCRIPTION_NAMES, or -1.
 */
function findHeader(records: CsvRecord[]): CsvColumns | null {
  const limit = Math.min(records.length, 20);
  for (let i = 0; i < limit; i++) {
    const lowerCells = records[i].cells.map((c) => c.trim().toLowerCase());

    // Find date column (earliest name from DATE_NAMES)
    let dateCol = -1;
    for (const name of DATE_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { dateCol = idx; break; }
    }
    if (dateCol === -1) continue;

    // Find amount name column
    let amountNameCol = -1;
    for (const name of AMOUNT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { amountNameCol = idx; break; }
    }

    // Find out column
    let outCol = -1;
    for (const name of OUT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { outCol = idx; break; }
    }

    // Find in column
    let inCol = -1;
    for (const name of IN_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { inCol = idx; break; }
    }

    // Must have date AND (amount name OR both out and in)
    const hasAmountName = amountNameCol !== -1;
    const hasOut = outCol !== -1;
    const hasIn = inCol !== -1;
    if (!hasAmountName && !(hasOut && hasIn)) continue;

    // Find description column
    let descCol = -1;
    for (const name of DESCRIPTION_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { descCol = idx; break; }
    }

    // Determine amount type
    let amount: CsvColumns["amount"];
    if (hasOut && hasIn) {
      amount = { kind: "split", out: outCol, in: inCol };
    } else {
      amount = { kind: "single", column: amountNameCol! };
    }

    return { headerRow: i, date: dateCol, description: descCol, amount };
  }
  return null;
}

/**
 * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
 * `records`; the lowest index on a tie. -1 if no unused column has any text.
 */
function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  // Determine the number of columns from the first record
  if (records.length === 0) return -1;
  const numCols = records[0].cells.length;

  let bestCol = -1;
  let bestTotal = -1;

  for (let col = 0; col < numCols; col++) {
    if (used.has(col)) continue;

    let total = 0;
    for (const record of records) {
      const cell = record.cells[col];
      if (cell !== undefined) {
        total += cell.trim().length;
      }
    }

    if (total > bestTotal) {
      bestTotal = total;
      bestCol = col;
    }
  }

  // -1 if no unused column has any text
  return bestTotal > 0 ? bestCol : -1;
}

/**
 * Columns of a file without a header, from the first record only: date is the first column where
 * parseStatementDate is not null; amount is {kind: "single"} at the first other column where
 * parseStatementAmount is not null; description is longestTextColumn([first record], {date,
 * amount}) (may be -1). headerRow is -1. null without records, a date or an amount.
 */
function guessColumns(records: CsvRecord[]): CsvColumns | null {
  if (records.length === 0) return null;

  const first = records[0];
  const cells = first.cells;

  // Find date column: first column where parseStatementDate is not null
  let dateCol = -1;
  for (let col = 0; col < cells.length; col++) {
    if (parseStatementDate(cells[col]) !== null) {
      dateCol = col;
      break;
    }
  }
  if (dateCol === -1) return null;

  // Find amount column: first OTHER column where parseStatementAmount is not null
  let amountCol = -1;
  for (let col = 0; col < cells.length; col++) {
    if (col === dateCol) continue;
    if (parseStatementAmount(cells[col]) !== null) {
      amountCol = col;
      break;
    }
  }
  if (amountCol === -1) return null;

  // description = longestTextColumn([first record], {date, amount})
  const used = new Set<number>([dateCol, amountCol]);
  const descCol = longestTextColumn([first], used);

  return {
    headerRow: -1,
    date: dateCol,
    description: descCol,
    amount: { kind: "single", column: amountCol },
  };
}

/**
 * One boolean per row: true if an existing transaction has the same date and amountCents. Each
 * existing transaction covers at most one row, earlier rows first.
 */
export function duplicateRows(rows: ImportRow[], existing: Transaction[]): boolean[] {
  const used = new Set<number>();
  return rows.map((row) => {
    for (let i = 0; i < existing.length; i++) {
      if (!used.has(i) && existing[i].date === row.date && existing[i].amountCents === row.amountCents) {
        used.add(i);
        return true;
      }
    }
    return false;
  });
}

/**
 * The imports in the transactions, grouped from ids of the form "import-<uuid>-<n>" (uuid: 8-4-4-4-12
 * hex digits; n: digits). Other ids are ignored. Per import: importId (the uuid), accountId (of its
 * first transaction), count, from and to (earliest and latest date). Sorted by `to`, newest first,
 * then importId ascending, with plain < and >.
 */
export function listImports(transactions: Transaction[]): ImportSummary[] {
  const importRegex = /^import-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-[0-9]+$/;
  const importMap = new Map<string, { accountId: string; count: number; from: string; to: string }>();

  for (const tx of transactions) {
    const match = tx.id.match(importRegex);
    if (match) {
      const importId = match[1];
      const existing = importMap.get(importId);
      if (existing) {
        existing.count++;
        if (tx.date < existing.from) existing.from = tx.date;
        if (tx.date > existing.to) existing.to = tx.date;
      } else {
        importMap.set(importId, {
          accountId: tx.accountId,
          count: 1,
          from: tx.date,
          to: tx.date,
        });
      }
    }
  }

  const result: ImportSummary[] = [];
  for (const [importId, data] of importMap) {
    result.push({ importId, ...data });
  }

  result.sort((a, b) => {
    if (a.to > b.to) return -1;
    if (a.to < b.to) return 1;
    if (a.importId < b.importId) return -1;
    if (a.importId > b.importId) return 1;
    return 0;
  });

  return result;
}
```

## Diagnosis and fixes

`tsc` fails with TS2532/TS18048/TS2345 "possibly undefined" wherever an array element or regex group is used; add `!` (or a safe fallback) at each such place.
Behaviour is already correct; only fix the types.

## Context

Types are at the top of the file.

## Tests

packages/shared/src/statement.test.ts

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
