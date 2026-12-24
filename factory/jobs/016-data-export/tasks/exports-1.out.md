# implement exports-1

target: packages/server/src/exports.ts
markers: read-export-source, build-export

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to implement:

1. `readExportSource` - Reads data from a directory based on the data set type
2. `buildExport` - Builds an export (CSV or XLSX) from the export source

Let me look at the target file to understand the existing structure and imports.

### Tool read_file

```
{"path":"packages/server/src/exports.ts"}
```

→

```
    1  // Exporting one data set: the bytes of the file, and writing it to the exports folder.
    2  import { join } from "node:path";
    3  import type { ExportInput } from "@finapp/shared/agent-inputs";
    4  import {
    5    exportFileName,
    6    exportTable,
    7    toCsv,
    8    type ExportDataSet,
    9    type ExportFormat,
   10    type ExportSource,
   11  } from "@finapp/shared/export";
   12  import { ChangeError } from "./labeling.ts";
   13  import { readDataSet, readDebtPayoff } from "./overview.ts";
   14  import { enqueue } from "./queue.ts";
   15  import { ACCOUNTS_FILE, BUDGETS_FILE, GOALS_FILE, RULES_FILE, readDataFile, writeFileAtomic } from "./storage.ts";
   16  import { toXlsx } from "./xlsx.ts";
   17  
   18  /** The folder, inside a data set's directory, that exports are written to. */
   19  const EXPORTS_DIR = "exports";
   20  
   21  const CONTENT_TYPES: Record<ExportFormat, string> = {
   22    csv: "text/csv; charset=utf-8",
   23    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
   24  };
   25  
   26  const TOO_MANY_ROWS = "That is too many rows for Excel. Export it as CSV instead.";
   27  
   28  export type BuiltExport = { fileName: string; contentType: string; body: Buffer; rows: number };
   29  export type SavedExport = { dataSet: ExportDataSet; format: ExportFormat; file: string; rows: number };
   30  
   31  // FACTORY:BEGIN read-export-source
   32  /**
   33   * The ExportSource for one data set, reading only the files that data set needs, so a damaged
   34   * file it doesn't use doesn't matter. Start from empty values
   35   * { data: { accounts: [], transactions: [], labels: {} }, debts: [], budgets: {}, goals: {},
   36   * rules: {} } and fill in:
   37   * - "transactions", "cash-flow", "spending": data = await readDataSet(dir);
   38   * - "accounts": data.accounts = await readDataFile(dir, ACCOUNTS_FILE);
   39   * - "debts": data = await readDataSet(dir), debts = (await readDebtPayoff(dir, data)).debts;
   40   * - "budgets" / "goals" / "rules": that record = await readDataFile(dir, BUDGETS_FILE /
   41   *   GOALS_FILE / RULES_FILE).
   42   * Writes and creates nothing. Storage errors (DataFileError) pass through.
   43   */
   44  async function readExportSource(dir: string, dataSet: ExportDataSet): Promise<ExportSource> {
   45    throw new Error("not implemented");
   46  }
   47  // FACTORY:END read-export-source
   48  
   49  // FACTORY:BEGIN build-export
   50  /**
   51   * The export of one data set of the directory `dir`, in memory; writes and creates nothing.
   52   * table = exportTable(await readExportSource(dir, input.dataSet), input.dataSet). body is
   53   * Buffer.from(toCsv(table), "utf8") for "csv", or toXlsx(table, input.dataSet) for "xlsx".
   54   * fileName = exportFileName(input.dataSet, input.format), contentType =
   55   * CONTENT_TYPES[input.format], rows = table.rows.length.
   56   * If toXlsx throws a RangeError with the message "Too many rows for Excel", throw
   57   * ChangeError(400, TOO_MANY_ROWS) instead; every other error passes through.
   58   */
   59  export async function buildExport(dir: string, input: ExportInput): Promise<BuiltExport> {
   60    throw new Error("not implemented");
   61  }
   62  // FACTORY:END build-export
   63  
   64  // FACTORY:BEGIN save-export
   65  /**
   66   * Runs inside enqueue (the whole thing): builds the export with buildExport and writes it with
   67   * writeFileAtomic to join(dir, EXPORTS_DIR, fileName), replacing an earlier one. Resolves to
   68   * { dataSet, format, file: "exports/<fileName>" (relative, with "/"), rows } and nothing else:
   69   * never a full path or file contents. If building fails nothing is written and an earlier file
   70   * stays. Errors pass through.
   71   */
   72  export function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {
   73    throw new Error("not implemented");
   74  }
   75  // FAC
```

## Turn 2 (tool_calls)

### Thinking

Now I have the full context. Let me implement the two functions:

1. `readExportSource` - reads data based on the data set type
2. `buildExport` - builds an export

Let me analyze the requirements:

For `readExportSource`:
- Start from empty values: `{ data: { accounts: [], transactions: [], labels: {} }, debts: [], budgets: {}, goals: {}, rules: {} }`
- For "transactions", "cash-flow", "spending": `data = await readDataSet(dir)`
- For "accounts": `data.accounts = await readDataFile(dir, ACCOUNTS_FILE)`
- For "debts": `data = await readDataSet(dir)`, `debts = (await readDebtPayoff(dir, data)).debts`
- For "budgets" / "goals" / "rules": `that record = await readDataFile(dir, BUDGETS_FILE / GOALS_FILE / RULES_FILE)`

For `buildExport`:
- `table = exportTable(await readExportSource(dir, input.dataSet), input.dataSet)`
- `body` is `Buffer.from(toCsv(table), "utf8")` for "csv", or `toXlsx(table, input.dataSet)` for "xlsx"
- `fileName = exportFileName(input.dataSet, input.format)`
- `contentType = CONTENT_TYPES[input.format]`
- `rows = table.rows.length`
- If `toXlsx` throws a `RangeError` with message "Too many rows for Excel", throw `ChangeError(400, TOO_MANY_ROWS)` instead

Let me implement these:

### Tool write_function

```
{"marker":"read-export-source","code":"async function readExportSource(dir: string, dataSet: ExportDataSet): Promise<ExportSource> {\n  const source: ExportSource = {\n    data: { accounts: [], transactions: [], labels: {} },\n    debts: [],\n    budgets: {},\n    goals: {},\n    rules: {},\n  };\n\n  if (dataSet === \"accounts\") {\n    source.data.accounts = await readDataFile(dir, ACCOUNTS_FILE);\n  } else if (dataSet === \"debts\") {\n    const data = await readDataSet(dir);\n    source.data = data;\n    source.debts = (await readDebtPayoff(dir, data)).debts;\n  } else if (dataSet === \"budgets\") {\n    source.budgets = await readDataFile(dir, BUDGETS_FILE);\n  } else if (dataSet === \"goals\") {\n    source.goals = await readDataFile(dir, GOALS_FILE);\n  } else if (dataSet === \"rules\") {\n    source.rules = await readDataFile(dir, RULES_FILE);\n  } else {\n    // \"transactions\", \"cash-flow\", \"spending\"\n    source.data = await readDataSet(dir);\n  }\n\n  return source;\n}"}
```

→

```
OK: wrote 40 lines between the read-export-source markers; still to write: build-export
```

### Tool write_function

```
{"marker":"build-export","code":"export async function buildExport(dir: string, input: ExportInput): Promise<BuiltExport> {\n  const source = await readExportSource(dir, input.dataSet);\n  const table = exportTable(source, input.dataSet);\n\n  let body: Buffer;\n  if (input.format === \"csv\") {\n    body = Buffer.from(toCsv(table), \"utf8\");\n  } else {\n    try {\n      body = toXlsx(table, input.dataSet);\n    } catch (err) {\n      if (err instanceof RangeError && err.message === \"Too many rows for Excel\") {\n        throw new ChangeError(400, TOO_MANY_ROWS);\n      }\n      throw err;\n    }\n  }\n\n  const fileName = exportFileName(input.dataSet, input.format);\n  const contentType = CONTENT_TYPES[input.format];\n  const rows = table.rows.length;\n\n  return { fileName, contentType, body, rows };\n}"}
```

→

```
OK: wrote 33 lines between the build-export markers; all functions written
```

## Stopped: every marker written
