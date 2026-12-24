# implement storage

target: packages/server/src/storage.ts
markers: list-proposals, list-rule-proposals

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, and helper functions.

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
    8    labelsSchema,
    9    liabilitiesSchema,
   10    chartSpecSchema,
   11    budgetsSchema,
   12    goalsSchema,
   13    proposalSchema,
   14    rulesSchema,
   15    transactionSchema,
   16    type Account,
   17    type Category,
   18    type Label,
   19    type Liability,
   20    type Goal,
   21    type Proposal,
   22    type RuleProposal,
   23    type Transaction,
   24    type ChartSpec,
   25  } from "@finapp/shared/schemas";
   26  import type { z } from "zod";
   27  
   28  export type DataSet = "sample" | "sandbox" | "production";
   29  
   30  /** A data file that is damaged or would be. Never carries file contents or values. */
   31  export class DataFileError extends Error {
   32    override name = "DataFileError";
   33  }
   34  
   35  export interface DataFile<T> {
   36    name: string;
   37    schema: z.ZodType<T>;
   38    empty: () => T;
   39  }
   40  
   41  export const ACCOUNTS_FILE: DataFile<Account[]> = {
   42    name: "accounts.json",
   43    schema: accountsSchema,
   44    empty: () => [],
   45  };
   46  
   47  export const LIABILITIES_FILE: DataFile<Liability[]> = {
   48    name: "liabilities.json",
   49    schema: liabilitiesSchema,
   50    empty: () => [],
   51  };
   52  
   53  export const LABELS_FILE: DataFile<Record<string, Label>> = {
   54    name: "labels.json",
   55    schema: labelsSchema,
   56    empty: () => ({}),
   57  };
   58  
   59  export const CATEGORIES_FILE: DataFile<Category[]> = {
   60    name: "categories.json",
   61    schema: categoriesSchema,
   62    empty: () => [],
   63  };
   64  
   65  export const RULES_FILE: DataFile<Record<string, Category>> = {
   66    name: "rules.json",
   67    schema: rulesSchema,
   68    empty: () => ({}),
   69  };
   70  
   71  /** Category to monthly limit in cents. */
   72  export const BUDGETS_FILE: DataFile<Record<string, number>> = {
   73    name: "budgets.json",
   74    schema: budgetsSchema,
   75    empty: () => ({}),
   76  };
   77  
   78  export const GOALS_FILE: DataFile<Record<string, Goal>> = {
   79    name: "goals.json",
   80    schema: goalsSchema,
   81    empty: () => ({}),
   82  };
   83  
   84  /** A proposal id: a UUID in lowercase. */
   85  const PROPOSAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   86  
   87  /** A month, 01 to 12. */
   88  const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
   89  
   90  /**
   91   * The directory of one data set: <dataDir>/<set> (use path.join).
   92   */
   93  export function dataSetDir(dataDir: string, set: DataSet): string {
   94    return join(dataDir, set);
   95  }
   96  
   97  /**
   98   * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
   99   * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
  100   * a string, it is a record key (a merchant name or transaction id, so file contents) and is
  101   * replaced by "*" ("*.category"); array files start with a number. If the path is empty,
  102   * returns "<prefix>: invalid value". Uses nothing else from the error (never its message
  103   * or input).
  104   */
  105  function invalidValueMessage(prefix: string, error: z.ZodError): string {
  106    const pathSegments = [...(error.issues[0]?.path ?? [])];
  107    if (pathSegments.length > 0) {
  108      const first = pathSegments[0];
  109      if (typeof first === "string") {
  110        pathSegments[0] = "*";
  111      }
  112    }
  113    const path = pathSegments.join(".");
  114    if (path === "") {
  115      return `${prefix}: invalid value`;
```

### Tool read_file

```
{"path":"packages/server/src/proposals.test.ts"}
```

→

```
    1  import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
    2  import { tmpdir } from "node:os";
    3  import { join } from "node:path";
    4  import type { RuleProposal } from "@finapp/shared/schemas";
    5  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    6  import { DataFileError, deleteProposal, listProposalIds, listProposals, listRuleProposals, writeProposal } from "./storage.ts";
    7  
    8  const A = "11111111-1111-4111-8111-111111111111";
    9  const B = "abcdefab-2222-4222-8222-222222222222";
   10  const RULE: RuleProposal = { kind: "rule", merchant: "Shop", category: "shopping" };
   11  const BAD_IDS = ["../rules", "..", "", A.toUpperCase().replace("1", "A"), `${A}\n`, `${A}/x`, `../${A}`];
   12  
   13  let base: string;
   14  let dir: string;
   15  beforeEach(async () => {
   16    base = await mkdtemp(join(tmpdir(), "finapp-proposals-"));
   17    dir = join(base, "sample");
   18  });
   19  afterEach(async () => {
   20    await rm(base, { recursive: true, force: true });
   21  });
   22  
   23  const files = async () => (await readdir(base, { recursive: true })).sort();
   24  
   25  describe("rule proposal files", () => {
   26    it("writes, lists by id and deletes", async () => {
   27      await writeProposal(dir, B, { ...RULE, merchant: "Two" });
   28      await writeProposal(dir, A, RULE);
   29      expect(await listProposalIds(dir)).toEqual([A, B]);
   30      expect(await listRuleProposals(dir)).toEqual([
   31        { id: A, proposal: RULE },
   32        { id: B, proposal: { ...RULE, merchant: "Two" } },
   33      ]);
   34      await deleteProposal(dir, A);
   35      await deleteProposal(dir, A);
   36      expect(await listProposalIds(dir)).toEqual([B]);
   37    });
   38  
   39    it("gives [] for a missing directory and creates nothing", async () => {
   40      expect(await listProposalIds(dir)).toEqual([]);
   41      expect(await listRuleProposals(dir)).toEqual([]);
   42      expect(await files()).toEqual([]);
   43    });
   44  
   45    it("ignores other names and directories", async () => {
   46      const folder = join(dir, "proposals");
   47      await mkdir(join(folder, `${B}.json`), { recursive: true });
   48      for (const name of ["notes.json", `${A}.txt`, `${A}.json.tmp`, "ABCDEFAB-2222-4222-8222-222222222222.json"]) {
   49        await writeFile(join(folder, name), "junk");
   50      }
   51      expect(await listProposalIds(dir)).toEqual([]);
   52      expect(await listRuleProposals(dir)).toEqual([]);
   53    });
   54  
   55    it.each(["not json", '{"kind":"rule","merchant":"SECRETMARKER","category":" nope "}'])("rejects a damaged file: %s", async (text) => {
   56      await mkdir(join(dir, "proposals"), { recursive: true });
   57      await writeFile(join(dir, "proposals", `${A}.json`), text);
   58      expect(await listProposalIds(dir)).toEqual([A]);
   59      const error = await listRuleProposals(dir).then(() => null, (e: unknown) => e);
   60      expect(error).toBeInstanceOf(DataFileError);
   61      expect(String(error)).not.toContain("SECRETMARKER");
   62    });
   63  
   64    it.each(BAD_IDS)("refuses the id %j and touches nothing", async (id) => {
   65      await mkdir(dir, { recursive: true });
   66      await writeFile(join(dir, "rules.json"), "{}");
   67      await expect(writeProposal(dir, id, RULE)).rejects.toThrow(new RangeError("Bad proposal id"));
   68      await expect(deleteProposal(dir, id)).rejects.toThrow(new RangeError("Bad proposal id"));
   69      expect(await files()).toEqual(["sample", "sample/rules.json"]);
   70    });
   71  });
   72  
   73  describe("proposals of every kind", () => {
   74    const BUDGET = { kind: "budget", category: "dining", limitCents: 45000 } as const;
   75    const GOAL = { kind: "goal", name: "Trip", targetCents: 100, targetDate: null } as const;
   76    const C = "cccccccc-3333-4333-8333-333333333333";
   77  
   78    it("lis
```

## Turn 2 (tool_calls)

### Thinking

Let me look at the rest of the storage.ts file to see the listCharts function for reference, and also check if there's a writeProposal function I need to understand.

### Tool read_file

```
{"path":"packages/server/src/storage.ts","start_line":400}
```

→

```
  400  /**
  401   * The waiting rule proposals: the entries of listProposals(dir) whose proposal.kind is "rule", in
  402   * the same order. Errors pass through (so any damaged proposal file rejects).
  403   */
  404  export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  405    throw new Error("not implemented");
  406  }
  407  // FACTORY:END list-rule-proposals
  408  
  409  /**
  410   * Writes <dir>/proposals/<id>.json with writeDataFile (name "proposals/<id>.json", schema
  411   * proposalSchema), which validates, creates directories and writes atomically. If `id` does
  412   * not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before touching the disk.
  413   */
  414  export async function writeProposal(dir: string, id: string, proposal: Proposal): Promise<void> {
  415    if (!PROPOSAL_ID.test(id)) {
  416      throw new RangeError("Bad proposal id");
  417    }
  418  
  419    const file: DataFile<Proposal> = {
  420      name: `proposals/${id}.json`,
  421      schema: proposalSchema,
  422      empty: () => {
  423        throw new Error("unreachable");
  424      },
  425    };
  426    await writeDataFile(dir, file, proposal);
  427  }
  428  
  429  /**
  430   * Removes <dir>/proposals/<id>.json. A missing file is fine; other file system errors pass
  431   * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before
  432   * touching the disk.
  433   */
  434  export async function deleteProposal(dir: string, id: string): Promise<void> {
  435    if (!PROPOSAL_ID.test(id)) {
  436      throw new RangeError("Bad proposal id");
  437    }
  438  
  439    const filePath = join(dir, "proposals", `${id}.json`);
  440    await rm(filePath, { force: true });
  441  }
  442  
  443  /**
  444   * The ids of the saved charts in data set directory `dir`, sorted: every entry of <dir>/charts
  445   * named <id>.json where <id> matches PROPOSAL_ID (a lowercase UUID). Exactly the rules of
  446   * listProposalIds: other names and directories are ignored, files are not opened, a missing
  447   * directory gives [], other file system errors pass through.
  448   */
  449  export async function listChartIds(dir: string): Promise<string[]> {
  450    const chartsDir = join(dir, "charts");
  451    const entries = await readdir(chartsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
  452      if (error.code === "ENOENT") return [];
  453      throw error;
  454    });
  455  
  456    const ids: string[] = [];
  457    for (const entry of entries) {
  458      if (entry.isDirectory()) continue;
  459      const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/);
  460      if (match) {
  461        ids.push(match[1]!);
  462      }
  463    }
  464    return ids.sort();
  465  }
  466  
  467  /**
  468   * The saved charts, in listChartIds order. Each charts/<id>.json is read with readDataFile and
  469   * a DataFile named "charts/<id>.json" whose schema is chartSpecSchema.nullable() and whose
  470   * empty() gives null, so a file that disappears after the listing is skipped and a damaged one
  471   * rejects with DataFileError. Like listProposals.
  472   */
  473  export async function listCharts(dir: string): Promise<{ id: string; spec: ChartSpec }[]> {
  474    const ids = await listChartIds(dir);
  475    const results: { id: string; spec: ChartSpec }[] = [];
  476  
  477    for (const id of ids) {
  478      const file: DataFile<ChartSpec | null> = {
  479        name: `charts/${id}.json`,
  480        schema: chartSpecSchema.nullable(),
  481        empty: () => null,
  482      };
  483      const spec = await readDataFile(dir, file);
  484      if (spec !== null) {
  485        results.push({ id, spec });
  486      }
  487    }
  488  
  489    return results;
  490  }
  491  
  492  /**
  493   * Writes <dir>/charts/<id>.json 
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Looking at `listCharts` (lines 473-490), it's the exact same pattern I need for `listProposals`:

1. Get the list of IDs using `listProposalIds(dir)`
2. For each ID, create a DataFile with name `proposals/${id}.json`, schema `proposalSchema.nullable()`, and empty `() => null`
3. Read each file with `readDataFile`
4. If the result is not null, add it to results

For `listRuleProposals`, it simply filters `listProposals(dir)` to only entries where `proposal.kind === "rule"`.

Let me write both functions:

```ts
export async function listProposals(dir: string): Promise<{ id: string; proposal: Proposal }[]> {
  const ids = await listProposalIds(dir);
  const results: { id: string; proposal: Proposal }[] = [];

  for (const id of ids) {
    const file: DataFile<Proposal | null> = {
      name: `proposals/${id}.json`,
      schema: proposalSchema.nullable(),
      empty: () => null,
    };
    const proposal = await readDataFile(dir, file);
    if (proposal !== null) {
      results.push({ id, proposal });
    }
  }

  return results;
}

export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  const proposals = await listProposals(dir);
  return proposals
    .filter((p): p is { id: string; proposal: RuleProposal } => p.proposal.kind === "rule")
    .map(({ id, proposal }) => ({ id, proposal }));
}
```

Wait, I need to check the types. `Proposal` is a union type that includes `RuleProposal` (which has `kind: "rule"`). The `proposalSchema.nullable()` would accept `Proposal | null`. When I filter by `kind === "rule"`, TypeScript should narrow it to `RuleProposal`.

Let me verify the types work correctly. The filter with a type predicate should work. Let me also make sure the map returns the right shape.

Actually, looking more carefully at the test:
```ts
expect(await listRuleProposals(dir)).toEqual([{ id: B, proposal: RULE }]);
```

Where `RULE: RuleProposal = { kind: "rule", merchant: "Shop", category: "shopping" }`.

So `listRuleProposals` should return `Promise<{ id: string; proposal: RuleProposal }[]>`.

My implementation looks correct. Let me write both functions.

### Tool write_function

```
{"marker":"list-proposals","code":"export async function listProposals(dir: string): Promise<{ id: string; proposal: Proposal }[]> {\n  const ids = await listProposalIds(dir);\n  const results: { id: string; proposal: Proposal }[] = [];\n\n  for (const id of ids) {\n    const file: DataFile<Proposal | null> = {\n      name: `proposals/${id}.json`,\n      schema: proposalSchema.nullable(),\n      empty: () => null,\n    };\n    const proposal = await readDataFile(dir, file);\n    if (proposal !== null) {\n      results.push({ id, proposal });\n    }\n  }\n\n  return results;\n}"}
```

→

```
OK: wrote 25 lines between the list-proposals markers; still to write: list-rule-proposals
```

### Tool write_function

```
{"marker":"list-rule-proposals","code":"export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {\n  const proposals = await listProposals(dir);\n  return proposals\n    .filter((p): p is { id: string; proposal: RuleProposal } => p.proposal.kind === \"rule\")\n    .map(({ id, proposal }) => ({ id, proposal }));\n}"}
```

→

```
OK: wrote 10 lines between the list-rule-proposals markers; all functions written
```

## Stopped: every marker written
