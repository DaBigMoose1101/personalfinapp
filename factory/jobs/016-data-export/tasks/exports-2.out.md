# implement exports-2

target: packages/server/src/exports.ts
markers: save-export

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to do:

1. Target file: `packages/server/src/exports.ts`
2. Marker: `save-export`
3. I need to implement the `saveExport` function

From the doc comment:
- Runs inside `enqueue` (the whole thing)
- Builds the export with `buildExport` 
- Writes it with `writeFileAtomic` to `join(dir, EXPORTS_DIR, fileName)`
- Replaces an earlier one
- Resolves to `{ dataSet, format, file: "exports/<fileName>" (relative, with "/"), rows }` and nothing else
- Never a full path or file contents
- If building fails nothing is written and an earlier file stays
- Errors pass through

From the context:
- `readDataSet(dir: string): Promise<{ accounts; transactions; labels }>`
- `readDebtPayoff(dir: string, data: { accounts; transactions }): Promise<{ debts: Debt[]; /* more */ }>`
- `readDataFile<T>(dir: string, file: DataFile<T>): Promise<T>` - ACCOUNTS_FILE, BUDGETS_FILE, GOALS_FILE, RULES_FILE
- `writeFileAtomic(path: string, content: string | Buffer): Promise<void>` - creates parent folders
- `enqueue<T>(task: () => Promise<T>): Promise<T>`
- `new ChangeError(status: 400 | 404, message: string)`
- `exportTable(source: ExportSource, dataSet: ExportDataSet): Table` - Table = { columns; rows }
- `toCsv(table: Table): string`
- `toXlsx(table: Table, sheetName: string): Buffer`
- `exportFileName(dataSet, format): string`
- `type ExportInput = { dataSet: ExportDataSet; format: ExportFormat }`


- I need to check what's already in the exports.ts file to understand the available helpers and types.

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
   45    const source: ExportSource = {
   46      data: { accounts: [], transactions: [], labels: {} },
   47      debts: [],
   48      budgets: {},
   49      goals: {},
   50      rules: {},
   51    };
   52  
   53    if (dataSet === "accounts") {
   54      source.data.accounts = await readDataFile(dir, ACCOUNTS_FILE);
   55    } else if (dataSet === "debts") {
   56      const data = await readDataSet(dir);
   57      source.data = data;
   58      source.debts = (await readDebtPayoff(dir, data)).debts;
   59    } else if (dataSet === "budgets") {
   60      source.budgets = await readDataFile(dir, BUDGETS_FILE);
   61    } else if (dataSet === "goals") {
   62      source.goals = await readDataFile(dir, GOALS_FILE);
   63    } else if (dataSet === "rules") {
   64      source.rules = await readDataFile(dir, RULES_FILE);
   65    } else {
   66      // "transactions", "cash-flow", "spending"
   67      source.data = await readDataSet(dir);
   68    }
   69  
   70    return source;
   71  }
   72  // FACTORY:END read-export-source
   73  
   74  // FACTORY:BEGIN build-export
   75  /**
   76   * The export of one data set of the directory `dir`, in memory; writes and creates nothing.
   77   * table = exportTable(await readExportSource(dir, input.dataSet), input.dataSet). body is
   78   * Buffer.from(toCsv(table), "utf8") for "csv", or toXlsx(table, input.dataSet) for "xlsx".
   79   * fileName = exportFileName(input.dataSet, input.format), contentType =
   80   * CONTENT_TYPES[input.format], rows = table.rows.length.
   81   * If toXlsx throws a RangeError with the message "Too many rows for Excel", t
```

## Turn 2 (tool_calls)

### Thinking

Now I have the full context. Let me implement `saveExport`:

From the doc comment:
- Runs inside `enqueue` (the whole thing)
- Builds the export with `buildExport` and writes it with `writeFileAtomic` to `join(dir, EXPORTS_DIR, fileName)`
- Replaces an earlier one
- Resolves to `{ dataSet, format, file: "exports/<fileName>" (relative, with "/"), rows }` and nothing else
- Never a full path or full file contents
- If building fails nothing is written and an earlier file stays
- Errors pass through

From the types:
- `SavedExport = { dataSet: ExportDataSet; format: ExportFormat; file: string; rows: number }`
- `BuiltExport = { fileName: string; contentType: string; body: Buffer; rows: number }`

So the implementation should:
1. Use `enqueue` to wrap the whole thing
2. Inside enqueue: call `buildExport(dir, input)` to get `BuiltExport`
3. Write the file using `writeFileAtomic(join(dir, EXPORTS_DIR, fileName), body)`
4. Return `{ dataSet: input.dataSet, format: input.format, file: `exports/${fileName}`, rows }`

Let me write this:

```ts
export function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {
  return enqueue(async () => {
    const { fileName, body, rows } = await buildExport(dir, input);
    await writeFileAtomic(join(dir, EXPORTS_DIR, fileName), body);
    return { dataSet: input.dataSet, format: input.format, file: `exports/${fileName}`, rows };
  });
}
```

This:
- Wraps everything in `enqueue`
- Builds the export (if this fails, the error passes through and nothing is written)
- Writes the file atomically
- Returns the SavedExport with the relative path `exports/<fileName>`

### Tool write_function

```
{"marker":"save-export","code":"// FACTORY:BEGIN save-export\n/**\n * Runs inside enqueue (the whole thing): builds the export with buildExport and writes it with\n * writeFileAtomic to join(dir, EXPORTS_DIR, fileName), replacing an earlier one. Resolves to\n * { dataSet, format, file: \"exports/<fileName>\" (relative, with \"/\"), rows } and nothing else:\n * never a full path or file contents. If building fails nothing is written and an earlier file\n * stays. Errors pass through.\n */\nexport function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {\n  return enqueue(async () => {\n    const { fileName, body, rows } = await buildExport(dir, input);\n    await writeFileAtomic(join(dir, EXPORTS_DIR, fileName), body);\n    return { dataSet: input.dataSet, format: input.format, file: `exports/${fileName}`, rows };\n  });\n}\n// FACTORY:END save-export"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I'm writing. Let me fix that.

### Tool write_function

```
{"marker":"save-export","code":"/**\n * Runs inside enqueue (the whole thing): builds the export with buildExport and writes it with\n * writeFileAtomic to join(dir, EXPORTS_DIR, fileName), replacing an earlier one. Resolves to\n * { dataSet, format, file: \"exports/<fileName>\" (relative, with \"/\"), rows } and nothing else:\n * never a full path or file contents. If building fails nothing is written and an earlier file\n * stays. Errors pass through.\n */\nexport function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {\n  return enqueue(async () => {\n    const { fileName, body, rows } = await buildExport(dir, input);\n    await writeFileAtomic(join(dir, EXPORTS_DIR, fileName), body);\n    return { dataSet: input.dataSet, format: input.format, file: `exports/${fileName}`, rows };\n  });\n}"}
```

→

```
OK: wrote 14 lines between the save-export markers; all functions written
```

## Stopped: every marker written
