# implement storage.ts

target: packages/server/src/storage.ts
markers: list-metric-ids, list-metrics, write-metric, delete-metric

## Turn 1 (tool_calls)

### Thinking

Let me understand the task:
1. I need to implement 4 functions in `packages/server/src/storage.ts`:
   - `listMetricIds` - lists metric IDs from a directory
   - `listMetrics` - lists metric specs from a directory
   - `writeMetric` - writes a metric spec to a file
   - `deleteMetric` - deletes a metric spec from a file

2. These functions should follow similar patterns to existing chart-related functions (listChartIds, listCharts, writeChart, deleteChart) but use 'metrics' directory and metricSpecSchema instead.

3. I need to check the existing code to understand the patterns and available helpers.

Let me first read the target file to see the existing implementations and understand the patterns.

### Tool read_file

```
{"path":"packages/server/src/storage.ts"}
```

→

```
    1  // The one way to read and write the data directory. Every file is validated in both directions.
    2  import { randomUUID } from "node:crypto";
    3  import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
    4  import { dirname, join } from "node:path";
    5  import {
    6    accountsSchema,
    7    categoriesSchema,
    8    debtInputsSchema,
    9    type DebtInputs,
   10    labelsSchema,
   11    liabilitiesSchema,
   12    chartSpecSchema,
   13    metricSpecSchema,
   14    type MetricSpec,
   15    budgetsSchema,
   16    goalsSchema,
   17    proposalSchema,
   18    rulesSchema,
   19    transactionSchema,
   20    type Account,
   21    type Category,
   22    type Label,
   23    type Liability,
   24    type Goal,
   25    type Proposal,
   26    type RuleProposal,
   27    type Transaction,
   28    type ChartSpec,
   29  } from "@finapp/shared/schemas";
   30  import type { z } from "zod";
   31  
   32  export type DataSet = "sample" | "sandbox" | "production";
   33  
   34  /** A data file that is damaged or would be. Never carries file contents or values. */
   35  export class DataFileError extends Error {
   36    override name = "DataFileError";
   37  }
   38  
   39  export interface DataFile<T> {
   40    name: string;
   41    schema: z.ZodType<T>;
   42    empty: () => T;
   43  }
   44  
   45  export const ACCOUNTS_FILE: DataFile<Account[]> = {
   46    name: "accounts.json",
   47    schema: accountsSchema,
   48    empty: () => [],
   49  };
   50  
   51  export const LIABILITIES_FILE: DataFile<Liability[]> = {
   52    name: "liabilities.json",
   53    schema: liabilitiesSchema,
   54    empty: () => [],
   55  };
   56  
   57  export const LABELS_FILE: DataFile<Record<string, Label>> = {
   58    name: "labels.json",
   59    schema: labelsSchema,
   60    empty: () => ({}),
   61  };
   62  
   63  export const CATEGORIES_FILE: DataFile<Category[]> = {
   64    name: "categories.json",
   65    schema: categoriesSchema,
   66    empty: () => [],
   67  };
   68  
   69  export const RULES_FILE: DataFile<Record<string, Category>> = {
   70    name: "rules.json",
   71    schema: rulesSchema,
   72    empty: () => ({}),
   73  };
   74  
   75  /** Category to monthly limit in cents. */
   76  export const BUDGETS_FILE: DataFile<Record<string, number>> = {
   77    name: "budgets.json",
   78    schema: budgetsSchema,
   79    empty: () => ({}),
   80  };
   81  
   82  export const GOALS_FILE: DataFile<Record<string, Goal>> = {
   83    name: "goals.json",
   84    schema: goalsSchema,
   85    empty: () => ({}),
   86  };
   87  
   88  /** The extra payment and missing terms the user typed. Apart from LIABILITIES_FILE, which a sync rewrites. */
   89  export const DEBT_INPUTS_FILE: DataFile<DebtInputs> = {
   90    name: "debt-inputs.json",
   91    schema: debtInputsSchema,
   92    empty: () => ({ extraCents: 0, terms: [] }),
   93  };
   94  
   95  /** A proposal id: a UUID in lowercase. */
   96  const PROPOSAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   97  
   98  /** A month, 01 to 12. */
   99  const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
  100  
  101  /**
  102   * The directory of one data set: <dataDir>/<set> (use path.join).
  103   */
  104  export function dataSetDir(dataDir: string, set: DataSet): string {
  105    return join(dataDir, set);
  106  }
  107  
  108  /**
  109   * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
  110   * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
  111   * a string, it is a record key (a merchant name or transaction id, so file contents) and is
  112   * replaced by "*" ("*.category"); array files start with a number. If the path is empty,
  113   * returns "<prefix>: invalid value". Uses nothing else from the error (never its message
  114   * or input).
  115   */
  116  function invalid
```

## Turn 2 (tool_calls)

### Thinking

Let me continue reading the file to see the chart-related functions that I need to copy patterns from.

### Tool read_file

```
{"path":"packages/server/src/storage.ts","start_line":400}
```

→

```
  400   * "proposals/<id>.json", whose schema is proposalSchema.nullable() and whose empty() gives null.
  401   * So a file that disappears after the listing gives null and is skipped, and a damaged one
  402   * rejects with DataFileError like other data files. Other errors pass through.
  403   */
  404  export async function listProposals(dir: string): Promise<{ id: string; proposal: Proposal }[]> {
  405    const ids = await listProposalIds(dir);
  406    const results: { id: string; proposal: Proposal }[] = [];
  407  
  408    for (const id of ids) {
  409      const file: DataFile<Proposal | null> = {
  410        name: `proposals/${id}.json`,
  411        schema: proposalSchema.nullable(),
  412        empty: () => null,
  413      };
  414      const proposal = await readDataFile(dir, file);
  415      if (proposal !== null) {
  416        results.push({ id, proposal });
  417      }
  418    }
  419  
  420    return results;
  421  }
  422  
  423  /**
  424   * The waiting rule proposals: the entries of listProposals(dir) whose proposal.kind is "rule", in
  425   * the same order. Errors pass through (so any damaged proposal file rejects).
  426   */
  427  export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  428    const proposals = await listProposals(dir);
  429    return proposals
  430      .filter((p): p is { id: string; proposal: RuleProposal } => p.proposal.kind === "rule")
  431      .map(({ id, proposal }) => ({ id, proposal }));
  432  }
  433  
  434  /**
  435   * Writes <dir>/proposals/<id>.json with writeDataFile (name "proposals/<id>.json", schema
  436   * proposalSchema), which validates, creates directories and writes atomically. If `id` does
  437   * not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before touching the disk.
  438   */
  439  export async function writeProposal(dir: string, id: string, proposal: Proposal): Promise<void> {
  440    if (!PROPOSAL_ID.test(id)) {
  441      throw new RangeError("Bad proposal id");
  442    }
  443  
  444    const file: DataFile<Proposal> = {
  445      name: `proposals/${id}.json`,
  446      schema: proposalSchema,
  447      empty: () => {
  448        throw new Error("unreachable");
  449      },
  450    };
  451    await writeDataFile(dir, file, proposal);
  452  }
  453  
  454  /**
  455   * Removes <dir>/proposals/<id>.json. A missing file is fine; other file system errors pass
  456   * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before
  457   * touching the disk.
  458   */
  459  export async function deleteProposal(dir: string, id: string): Promise<void> {
  460    if (!PROPOSAL_ID.test(id)) {
  461      throw new RangeError("Bad proposal id");
  462    }
  463  
  464    const filePath = join(dir, "proposals", `${id}.json`);
  465    await rm(filePath, { force: true });
  466  }
  467  
  468  /**
  469   * The ids of the saved charts in data set directory `dir`, sorted: every entry of <dir>/charts
  470   * named <id>.json where <id> matches PROPOSAL_ID (a lowercase UUID). Exactly the rules of
  471   * listProposalIds: other names and directories are ignored, files are not opened, a missing
  472   * directory gives [], other file system errors pass through.
  473   */
  474  export async function listChartIds(dir: string): Promise<string[]> {
  475    const chartsDir = join(dir, "charts");
  476    const entries = await readdir(chartsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
  477      if (error.code === "ENOENT") return [];
  478      throw error;
  479    });
  480  
  481    const ids: string[] = [];
  482    for (const entry of entries) {
  483      if (entry.isDirectory()) continue;
  484      const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/);
  485      if (match) {
  486        ids.push(match[1]!);
  487      }
  488    }
  48
```

## Turn 3 (tool_calls)

### Thinking

Now I have the full picture. I can see the patterns for:
- `listChartIds` (lines 474-490) - which I need to copy for `listMetricIds`
- `listCharts` (lines 498-515) - which I need to copy for `listMetrics`
- `writeChart` (lines 522-535) - which I need to copy for `writeMetric`
- `deleteChart` (lines 542-549) - which I need to copy for `deleteMetric`

The key differences:
1. Use "metrics" directory instead of "charts"
2. Use `metricSpecSchema` instead of `chartSpecSchema`
3. Error message says "Bad metric id" instead of "Bad chart id"

Let me also check the test file to make sure I understand what's expected.

### Tool read_file

```
{"path":"packages/server/src/metric-storage.test.ts"}
```

→

```
    1  // Spec 015: metric files, with the rules of the chart functions.
    2  import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { tmpdir } from "node:os";
    4  import { join } from "node:path";
    5  import type { MetricSpec } from "@finapp/shared/schemas";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { writeSampleData } from "./sample.ts";
    8  import { DataFileError, deleteMetric, listMetricIds, listMetrics, writeMetric } from "./storage.ts";
    9  
   10  const A = "11111111-1111-4111-8111-111111111111";
   11  const B = "22222222-2222-4222-8222-222222222222";
   12  const spec: MetricSpec = { name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true };
   13  
   14  let dir: string;
   15  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "finapp-metric-files-")); });
   16  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
   17  
   18  const put = async (name: string, text: string) => {
   19    await mkdir(join(dir, "metrics"), { recursive: true });
   20    await writeFile(join(dir, "metrics", name), text);
   21  };
   22  
   23  describe("metric files", () => {
   24    it("writes, lists in id order and deletes", async () => {
   25      expect(await listMetricIds(dir)).toEqual([]);
   26      expect(await listMetrics(dir)).toEqual([]);
   27      await writeMetric(dir, B, { ...spec, name: "B" });
   28      await writeMetric(dir, A, spec);
   29      expect(await listMetricIds(dir)).toEqual([A, B]);
   30      expect(await listMetrics(dir)).toEqual([{ id: A, spec }, { id: B, spec: { ...spec, name: "B" } }]);
   31      await deleteMetric(dir, A);
   32      await deleteMetric(dir, A);
   33      expect(await listMetricIds(dir)).toEqual([B]);
   34    });
   35  
   36    it("ignores other names and directories", async () => {
   37      await put("notes.json", "x");
   38      await put(`${A.toUpperCase()}.json.tmp`, "x");
   39      await put(`${A}.json.bak`, "x");
   40      await mkdir(join(dir, "metrics", `${B}.json`));
   41      expect(await listMetricIds(dir)).toEqual([]);
   42      await put(`${A}.json`, JSON.stringify(spec));
   43      expect(await listMetrics(dir)).toEqual([{ id: A, spec }]);
   44    });
   45  
   46    it("refuses ids that are not UUIDs before touching the disk", async () => {
   47      await writeFile(join(dir, "rules.json"), "{}");
   48      for (const id of ["../rules", "a", A.toUpperCase() + "x", `${A}/../../rules`]) {
   49        await expect(writeMetric(dir, id, spec)).rejects.toThrow(new RangeError("Bad metric id"));
   50        await expect(deleteMetric(dir, id)).rejects.toThrow(new RangeError("Bad metric id"));
   51      }
   52      expect(await readdir(dir)).toEqual(["rules.json"]);
   53      expect(await readFile(join(dir, "rules.json"), "utf8")).toBe("{}");
   54    });
   55  
   56    it("names a damaged file without its contents, and refuses to write a bad definition", async () => {
   57      for (const text of ["SECRETMARKER", JSON.stringify({ ...spec, formula: "SECRETMARKER" })]) {
   58        await put(`${A}.json`, text);
   59        const error = await listMetrics(dir).then(() => null, (e: unknown) => e as Error);
   60        expect(error).toBeInstanceOf(DataFileError);
   61        expect(error!.message).toContain(`metrics/${A}.json is damaged`);
   62        expect(error!.message).not.toContain("SECRETMARKER");
   63      }
   64      await expect(writeMetric(dir, B, { ...spec, months: 99 })).rejects.toBeInstanceOf(DataFileError);
   65      expect(await readdir(join(dir, "metrics"))).toEqual([`${A}.json`]);
   66    });
   67  
   68    it("is cleared by the sample data, damaged files included, and nothing else", async () => {
   69      await mkdir(join(dir, "sample", "metrics"), { recursive: true });
   70      await mkdir(join(dir, "sandbox", "metrics"), { recursive: true });
 
```

## Turn 4 (tool_calls)

### Thinking

Now I understand the requirements well. Let me implement the four functions based on the patterns from the chart functions:

1. `listMetricIds` - copy from `listChartIds`, use "metrics" directory
2. `listMetrics` - copy from `listCharts`, use "metrics" directory and `metricSpecSchema`
3. `writeMetric` - copy from `writeChart`, use "metrics" directory and `metricSpecSchema`, error message "Bad metric id"
4. `deleteMetric` - copy from `deleteChart`, use "metrics" directory, error message "Bad metric id"

Let me write each function.

### Tool write_function

```
{"marker":"list-metric-ids","code":"// FACTORY:BEGIN list-metric-ids\n/**\n * The ids of the saved metrics in data set directory `dir`, sorted: every entry of <dir>/metrics\n * named <id>.json where <id> matches PROPOSAL_ID. Exactly the rules of listChartIds: other names\n * and directories are ignored, files are not opened, a missing directory gives [], other file\n * system errors pass through.\n */\nexport async function listMetricIds(dir: string): Promise<string[]> {\n  const metricsDir = join(dir, \"metrics\");\n  const entries = await readdir(metricsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {\n    if (error.code === \"ENOENT\") return [];\n    throw error;\n  });\n\n  const ids: string[] = [];\n  for (const entry of entries) {\n    if (entry.isDirectory()) continue;\n    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\.json$/);\n    if (match) {\n      ids.push(match[1]!);\n    }\n  }\n  return ids.sort();\n}\n// FACTORY:END list-metric-ids"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 5 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"list-metric-ids","code":"/**\n * The ids of the saved metrics in data set directory `dir`, sorted: every entry of <dir>/metrics\n * named <id>.json where <id> matches PROPOSAL_ID. Exactly the rules of listChartIds: other names\n * and directories are ignored, files are not opened, a missing directory gives [], other file\n * system errors pass through.\n */\nexport async function listMetricIds(dir: string): Promise<string[]> {\n  const metricsDir = join(dir, \"metrics\");\n  const entries = await readdir(metricsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {\n    if (error.code === \"ENOENT\") return [];\n    throw error;\n  });\n\n  const ids: string[] = [];\n  for (const entry of entries) {\n    if (entry.isDirectory()) continue;\n    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\.json$/);\n    if (match) {\n      ids.push(match[1]!);\n    }\n  }\n  return ids.sort();\n}"}
```

→

```
OK: wrote 23 lines between the list-metric-ids markers; still to write: list-metrics, write-metric, delete-metric
```

## Turn 6 (tool_calls)

### Thinking

Good, the first function is written. Now let me write the remaining three functions.

### Tool write_function

```
{"marker":"list-metrics","code":"/**\n * The saved metrics, in listMetricIds order. Each metrics/<id>.json is read with readDataFile and\n * a DataFile named \"metrics/<id>.json\" whose schema is metricSpecSchema.nullable() and whose\n * empty() gives null, so a file that disappears after the listing is skipped and a damaged one\n * rejects with DataFileError. Like listCharts.\n */\nexport async function listMetrics(dir: string): Promise<{ id: string; spec: MetricSpec }[]> {\n  const ids = await listMetricIds(dir);\n  const results: { id: string; spec: MetricSpec }[] = [];\n\n  for (const id of ids) {\n    const file: DataFile<MetricSpec | null> = {\n      name: `metrics/${id}.json`,\n      schema: metricSpecSchema.nullable(),\n      empty: () => null,\n    };\n    const spec = await readDataFile(dir, file);\n    if (spec !== null) {\n      results.push({ id, spec });\n    }\n  }\n\n  return results;\n}"}
```

→

```
OK: wrote 24 lines between the list-metrics markers; still to write: write-metric, delete-metric
```

## Turn 7 (tool_calls)

### Thinking

Good, now let me write write-metric.

### Tool write_function

```
{"marker":"write-metric","code":"/**\n * Writes <dir>/metrics/<id>.json with writeDataFile (name \"metrics/<id>.json\", schema\n * metricSpecSchema). If `id` does not match PROPOSAL_ID, rejects with RangeError(\"Bad metric id\")\n * before touching the disk. Like writeChart.\n */\nexport async function writeMetric(dir: string, id: string, spec: MetricSpec): Promise<void> {\n  if (!PROPOSAL_ID.test(id)) {\n    throw new RangeError(\"Bad metric id\");\n  }\n\n  const file: DataFile<MetricSpec> = {\n    name: `metrics/${id}.json`,\n    schema: metricSpecSchema,\n    empty: () => {\n      throw new Error(\"unreachable\");\n    },\n  };\n  await writeDataFile(dir, file, spec);\n}"}
```

→

```
OK: wrote 19 lines between the write-metric markers; still to write: delete-metric
```

## Turn 8 (tool_calls)

### Thinking

Now let me write the last function: delete-metric.

### Tool write_function

```
{"marker":"delete-metric","code":"/**\n * Removes <dir>/metrics/<id>.json. A missing file is fine; other file system errors pass through.\n * If `id` does not match PROPOSAL_ID, rejects with RangeError(\"Bad metric id\") before touching\n * the disk. Like deleteChart.\n */\nexport async function deleteMetric(dir: string, id: string): Promise<void> {\n  if (!PROPOSAL_ID.test(id)) {\n    throw new RangeError(\"Bad metric id\");\n  }\n\n  const filePath = join(dir, \"metrics\", `${id}.json`);\n  await rm(filePath, { force: true });\n}"}
```

→

```
OK: wrote 13 lines between the delete-metric markers; all functions written
```

## Stopped: every marker written
