# implement server-metrics.ts-3

target: packages/server/src/metrics.ts
markers: add-metric

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, types, constants, and imports.

### Tool read_file

```
{"path":"packages/server/src/metrics.ts"}
```

→

```
    1  // Every change to metrics and their suggestions, and the two readers. The changes run through the
    2  // one queue (enqueue); expected failures throw ChangeError with nothing written.
    3  import { randomUUID } from "node:crypto";
    4  import type { AddMetricInput, ProposeMetricInput } from "@finapp/shared/agent-inputs";
    5  import { CATEGORIES } from "@finapp/shared/categories";
    6  import { cleanMerchant } from "@finapp/shared/labels";
    7  import { formatMetricValue, MAX_METRICS, metricResult, type MetricResult } from "@finapp/shared/metrics";
    8  import type { Overview } from "@finapp/shared/overview";
    9  import type { DataSet } from "@finapp/shared/reports";
   10  import type { MetricSpec } from "@finapp/shared/schemas";
   11  import { ChangeError, NO_CATEGORY, NO_MATCH, NO_PROPOSAL } from "./labeling.ts";
   12  import { readDataSet } from "./overview.ts";
   13  import { enqueue } from "./queue.ts";
   14  import {
   15    CATEGORIES_FILE,
   16    deleteMetric,
   17    deleteProposal,
   18    listMetricIds,
   19    listMetrics,
   20    listProposals,
   21    readDataFile,
   22    writeMetric,
   23    writeProposal,
   24  } from "./storage.ts";
   25  
   26  const WAITING = "waiting for the user's approval";
   27  export const METRIC_EXISTS = "That metric already exists.";
   28  export const NAME_TAKEN = "You already have a metric with that name.";
   29  export const TOO_MANY_METRICS = `There are already ${MAX_METRICS} metrics, counting suggestions, which is the most allowed.`;
   30  export const NO_METRIC = "That metric no longer exists.";
   31  
   32  export type MetricReportValue = { value: string | null; percent: string | null };
   33  export type MetricReportRow = MetricReportValue & { group: string | null; untrusted?: { merchant: string | null } };
   34  export type MetricReportEntry = {
   35    operation: MetricSpec["operation"];
   36    of: MetricSpec["of"];
   37    ratioTo: "in" | "out" | null;
   38    groupBy: MetricSpec["groupBy"];
   39    months: number;
   40    fullMonths: boolean;
   41    category: string | null;
   42    covers: MetricResult["months"];
   43    comparedWith: MetricResult["previousMonths"];
   44    rows: MetricReportRow[];
   45    rest: (MetricReportValue & { groups: number }) | null;
   46    untrusted: { name: string; merchant: string | null };
   47  };
   48  /** What get_metrics returns. */
   49  export type MetricsReport = { metrics: MetricReportEntry[]; waiting: MetricReportEntry[] };
   50  
   51  // FACTORY:BEGIN same-metric-spec
   52  /**
   53   * Whether two definitions are identical: the same name, operation, of, ratioTo, groupBy, months,
   54   * fullMonths, category and merchant (a missing optional field equals an undefined one). Key order
   55   * does not matter.
   56   */
   57  export function sameMetricSpec(a: MetricSpec, b: MetricSpec): boolean {
   58    return (
   59      a.name === b.name &&
   60      a.operation === b.operation &&
   61      a.of === b.of &&
   62      a.ratioTo === b.ratioTo &&
   63      a.groupBy === b.groupBy &&
   64      a.months === b.months &&
   65      a.fullMonths === b.fullMonths &&
   66      a.category === b.category &&
   67      a.merchant === b.merchant
   68    );
   69  }
   70  // FACTORY:END same-metric-spec
   71  
   72  // FACTORY:BEGIN sort-metrics
   73  /**
   74   * A new array sorted by spec.name, then id, both ascending with plain < (not localeCompare).
   75   * Does not change its input.
   76   */
   77  export function sortMetrics<T extends { id: string; spec: MetricSpec }>(items: readonly T[]): T[] {
   78    const copy = [...items];
   79    copy.sort((a, b) => {
   80      if (a.spec.name < b.spec.name) return -1;
   81      if (a.spec.name > b.spec.name) return 1;
   82      if (a.id < b.id) return -1;
   83      if (a.id > b.id) return 1;
   84      return 0;
   85    });
   86    return copy;
   87  }
   88  // FACTORY:END sort-metrics
   89  
```

### Tool read_file

```
{"path":"packages/server/src/metrics.test.ts"}
```

→

```
    1  // Spec 015, AC4 to AC6: changes to metrics, the overview lists and the agent's report.
    2  import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { tmpdir } from "node:os";
    4  import { join } from "node:path";
    5  import { monthlyCashFlow } from "@finapp/shared/cash-flow";
    6  import { metricResult } from "@finapp/shared/metrics";
    7  import type { MetricSpec, Transaction } from "@finapp/shared/schemas";
    8  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    9  import { ChangeError, NO_CATEGORY, NO_MATCH, NO_PROPOSAL } from "./labeling.ts";
   10  import {
   11    addMetric, approveMetric, metricReportEntry, metricsReport, proposeMetric, readMetrics, rejectMetric, removeMetric,
   12    sameMetricSpec, sortMetrics,
   13  } from "./metrics.ts";
   14  import { readDataSet, readOverview } from "./overview.ts";
   15  import { generateSampleData } from "./sample.ts";
   16  import {
   17    ACCOUNTS_FILE, CATEGORIES_FILE, LABELS_FILE, listMetrics, listProposals, writeDataFile, writeMetric, writeProposal,
   18    writeTransactions,
   19  } from "./storage.ts";
   20  
   21  const WAITING = "waiting for the user's approval";
   22  const EXISTS = "That metric already exists.";
   23  const TAKEN = "You already have a metric with that name.";
   24  const TOO_MANY = "There are already 20 metrics, counting suggestions, which is the most allowed.";
   25  const GONE = "That metric no longer exists.";
   26  const UNKNOWN = "99999999-9999-4999-8999-999999999999";
   27  const A = "11111111-1111-4111-8111-111111111111";
   28  const B = "22222222-2222-4222-8222-222222222222";
   29  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   30  
   31  const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
   32    name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: false, ...fields,
   33  });
   34  
   35  let dir: string;
   36  const tx = (id: string, date: string, amountCents: number, merchant: string | null = "Bistro"): Transaction => ({
   37    id, accountId: "a1", date, amountCents, description: id, merchant, pending: false, pendingTransactionId: null,
   38  });
   39  
   40  beforeEach(async () => {
   41    dir = await mkdtemp(join(tmpdir(), "finapp-metrics-"));
   42    await writeDataFile(dir, ACCOUNTS_FILE, [
   43      { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   44    ]);
   45    await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
   46    await writeTransactions(dir, "2026-02", [tx("t1", "2026-02-01", -2000), tx("t2", "2026-02-02", -500, null)]);
   47    await writeDataFile(dir, LABELS_FILE, { t1: { category: "dining", setBy: "user" } });
   48  });
   49  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
   50  
   51  async function snapshot() {
   52    const entries = await readdir(dir, { recursive: true, withFileTypes: true });
   53    const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
   54    return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
   55  }
   56  
   57  async function refusal(run: () => Promise<unknown>, status: number, message: string) {
   58    const before = await snapshot();
   59    const error = await run().then(() => null, (e: unknown) => e);
   60    expect(error).toBeInstanceOf(ChangeError);
   61    expect(error).toMatchObject({ status, message });
   62    expect(await snapshot()).toEqual(before);
   63  }
   64  
   65  const saved = async () => (await listMetrics(dir)).map((m) => m.spec);
   66  const waiting = async () => (await listProposals(dir)).map((p) => p.proposal);
   67  const fill = async (count: number) => {
   68    for (let i = 0; i < count; i++) await addMetric(dir, spec({ name: `m${i}` }));
   69  };
   70  
   71  describ
```

## Turn 2 (tool_calls)

### Thinking

Let me understand the `addMetric` function based on the stub and the tests:

From the doc comment:
1. `checkMetricFilters(dir, input)` - checks category and merchant
2. A saved metric has that name: `ChangeError 400 NAME_TAKEN`
3. `checkMetricLimit(saved names, waiting metric proposal names, input.name)`
4. Write it with `writeMetric` under `randomUUID()`
5. A waiting suggestion with that name stays (i.e., we don't delete it)

From the tests:
- "saves and leaves a suggestion with that name waiting" - after adding, there's still a proposal
- "checks the category, the merchant, the name and the limit, in that order" - order matters
- "may add a name that is only suggested when 20 names exist" - if a name is only in waiting (not saved), it can be added even at limit

So the key difference from `proposeMetric`:
- `addMetric` checks if a saved metric has that name (not sameMetricSpec, just name)
- `addMetric` does NOT delete other waiting proposals with the same name
- `addMetric` writes to metrics/ (not proposals)

Let me look at the test more carefully:
```ts
it("saves and leaves a suggestion with that name waiting", async () => {
  await proposeMetric(dir, spec({ months: 6 }));  // creates a waiting proposal with name "Dining"
  await addMetric(dir, spec());  // adds a metric with name "Dining"
  expect(await saved()).toEqual([spec()]);  // one saved metric
  expect(await waiting()).toHaveLength(1);  // the proposal is still there
});
```

And:
```ts
it("checks the category, the merchant, the name and the limit, in that order", async () => {
  await fill(19);
  await addMetric(dir, spec());  // adds "Dining" as a saved metric
  await refusal(() => addMetric(dir, spec({ category: "Nope", merchant: "Nope" })), 400, NO_CATEGORY);
  await refusal(() => addMetric(dir, spec({ merchant: "Nope" })), 400, NO_MATCH);
  await refusal(() => addMetric(dir, spec({ months: 9 })), 400, TAKEN);  // "Dining" is taken
  await refusal(() => addMetric(dir, spec({ name: "one more" })), 400, TOO_MANY);  // 20 names total
});
```

The validation sequence is clear: category and merchant checks happen first, then name collision detection, then limit enforcement. When a name is already taken by a saved metric, it throws an error. The limit check ensures we don't exceed the maximum allowed metrics.

For the limit check, I need to gather all current metric names from both saved metrics and pending proposals, then verify the new name doesn't push us over the cap. If the name is already in either list, I can skip the limit check entirely. Otherwise, I count the distinct names across both collections and reject if we've hit the maximum.

Once validation passes, I generate a unique ID and persist the metric to storage. The function wraps everything in an enqueue call to handle the operation asynchronously.

### Tool write_function

```
{"marker":"add-metric","code":"// FACTORY:BEGIN add-metric\n/**\n * Saves a metric the user typed, inside enqueue. In this order:\n * - checkMetricFilters(dir, input);\n * - a saved metric has that name: ChangeError 400 NAME_TAKEN;\n * - checkMetricLimit(saved names, waiting metric proposal names, input.name);\n * - write it with writeMetric under randomUUID().\n * A waiting suggestion with that name stays.\n */\nexport function addMetric(dir: string, input: AddMetricInput): Promise<void> {\n  return enqueue(async () => {\n    // 1. Check filters\n    await checkMetricFilters(dir, input);\n\n    // 2. Check if a saved metric has that name\n    const savedMetrics = await listMetrics(dir);\n    if (savedMetrics.some((m) => m.spec.name === input.name)) {\n      throw new ChangeError(400, NAME_TAKEN);\n    }\n\n    // 3. Check limit\n    const proposals = await listProposals(dir);\n    const waitingNames = proposals\n      .filter((p) => p.proposal.kind === \"metric\")\n      .map((p) => p.proposal.metric.name);\n    const savedNames = savedMetrics.map((m) => m.spec.name);\n    checkMetricLimit(savedNames, waitingNames, input.name);\n\n    // 4. Write the metric\n    await writeMetric(dir, randomUUID(), input);\n  });\n}\n// FACTORY:END add-metric"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"add-metric","code":"/**\n * Saves a metric the user typed, inside enqueue. In this order:\n * - checkMetricFilters(dir, input);\n * - a saved metric has that name: ChangeError 400 NAME_TAKEN;\n * - checkMetricLimit(saved names, waiting metric proposal names, input.name);\n * - write it with writeMetric under randomUUID().\n * A waiting suggestion with that name stays.\n */\nexport function addMetric(dir: string, input: AddMetricInput): Promise<void> {\n  return enqueue(async () => {\n    // 1. Check filters\n    await checkMetricFilters(dir, input);\n\n    // 2. Check if a saved metric has that name\n    const savedMetrics = await listMetrics(dir);\n    if (savedMetrics.some((m) => m.spec.name === input.name)) {\n      throw new ChangeError(400, NAME_TAKEN);\n    }\n\n    // 3. Check limit\n    const proposals = await listProposals(dir);\n    const waitingNames = proposals\n      .filter((p) => p.proposal.kind === \"metric\")\n      .map((p) => p.proposal.metric.name);\n    const savedNames = savedMetrics.map((m) => m.spec.name);\n    checkMetricLimit(savedNames, waitingNames, input.name);\n\n    // 4. Write the metric\n    await writeMetric(dir, randomUUID(), input);\n  });\n}"}
```

→

```
OK: wrote 31 lines between the add-metric markers; all functions written
```

## Stopped: every marker written
