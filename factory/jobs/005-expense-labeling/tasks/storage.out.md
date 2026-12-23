# implement storage

target: packages/server/src/storage.ts
markers: list-proposal-ids, list-rule-proposals, write-rule-proposal, delete-rule-proposal

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, and helpers available.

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
    7    labelsSchema,
    8    liabilitiesSchema,
    9    ruleProposalSchema,
   10    rulesSchema,
   11    transactionSchema,
   12    type Account,
   13    type Category,
   14    type Label,
   15    type Liability,
   16    type RuleProposal,
   17    type Transaction,
   18  } from "@finapp/shared/schemas";
   19  import type { z } from "zod";
   20  
   21  export type DataSet = "sample" | "sandbox" | "production";
   22  
   23  /** A data file that is damaged or would be. Never carries file contents or values. */
   24  export class DataFileError extends Error {
   25    override name = "DataFileError";
   26  }
   27  
   28  export interface DataFile<T> {
   29    name: string;
   30    schema: z.ZodType<T>;
   31    empty: () => T;
   32  }
   33  
   34  export const ACCOUNTS_FILE: DataFile<Account[]> = {
   35    name: "accounts.json",
   36    schema: accountsSchema,
   37    empty: () => [],
   38  };
   39  
   40  export const LIABILITIES_FILE: DataFile<Liability[]> = {
   41    name: "liabilities.json",
   42    schema: liabilitiesSchema,
   43    empty: () => [],
   44  };
   45  
   46  export const LABELS_FILE: DataFile<Record<string, Label>> = {
   47    name: "labels.json",
   48    schema: labelsSchema,
   49    empty: () => ({}),
   50  };
   51  
   52  export const RULES_FILE: DataFile<Record<string, Category>> = {
   53    name: "rules.json",
   54    schema: rulesSchema,
   55    empty: () => ({}),
   56  };
   57  
   58  /** A proposal id: a UUID in lowercase. */
   59  const PROPOSAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   60  
   61  /** A month, 01 to 12. */
   62  const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
   63  
   64  /**
   65   * The directory of one data set: <dataDir>/<set> (use path.join).
   66   */
   67  export function dataSetDir(dataDir: string, set: DataSet): string {
   68    return join(dataDir, set);
   69  }
   70  
   71  /**
   72   * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
   73   * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
   74   * a string, it is a record key (a merchant name or transaction id, so file contents) and is
   75   * replaced by "*" ("*.category"); array files start with a number. If the path is empty,
   76   * returns "<prefix>: invalid value". Uses nothing else from the error (never its message
   77   * or input).
   78   */
   79  function invalidValueMessage(prefix: string, error: z.ZodError): string {
   80    const pathSegments = [...(error.issues[0]?.path ?? [])];
   81    if (pathSegments.length > 0) {
   82      const first = pathSegments[0];
   83      if (typeof first === "string") {
   84        pathSegments[0] = "*";
   85      }
   86    }
   87    const path = pathSegments.join(".");
   88    if (path === "") {
   89      return `${prefix}: invalid value`;
   90    }
   91    return `${prefix}: invalid value at ${path}`;
   92  }
   93  
   94  /**
   95   * Replaces the file at `path` with `text` (UTF-8) so a reader sees the old or the new file.
   96   * 1. Creates missing parent directories with mode 0o700 (mkdir recursive).
   97   * 2. Creates a uniquely named temporary file `<path>.<randomUUID()>.tmp`, in the same
   98   *    directory, with open(tmp, "wx", 0o600).
   99   * 3. Writes the text, flushes it to disk (handle.sync()), closes the handle.
  100   * 4. Renames the temporary file over `path`.
  101   * If anything after the temporary file's creation fails, closes the handle, removes the
  102   * temporary file and rejects with the original error (a cleanup failure mu
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the file structure. Let me also check the test file to understand what's expected:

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
    6  import { DataFileError, deleteRuleProposal, listProposalIds, listRuleProposals, writeRuleProposal } from "./storage.ts";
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
   27      await writeRuleProposal(dir, B, { ...RULE, merchant: "Two" });
   28      await writeRuleProposal(dir, A, RULE);
   29      expect(await listProposalIds(dir)).toEqual([A, B]);
   30      expect(await listRuleProposals(dir)).toEqual([
   31        { id: A, proposal: RULE },
   32        { id: B, proposal: { ...RULE, merchant: "Two" } },
   33      ]);
   34      await deleteRuleProposal(dir, A);
   35      await deleteRuleProposal(dir, A);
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
   55    it.each(["not json", '{"kind":"rule","merchant":"SECRETMARKER","category":"nope"}'])("rejects a damaged file: %s", async (text) => {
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
   67      await expect(writeRuleProposal(dir, id, RULE)).rejects.toThrow(new RangeError("Bad proposal id"));
   68      await expect(deleteRuleProposal(dir, id)).rejects.toThrow(new RangeError("Bad proposal id"));
   69      expect(await files()).toEqual(["sample", "sample/rules.json"]);
   70    });
   71  });
```

## Turn 3 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement the four functions:

1. **listProposalIds**: List files in `<dir>/proposals/` that match `PROPOSAL_ID.json`, sorted.
2. **listRuleProposals**: For each id from listProposalIds, read the file and return valid proposals.
3. **writeRuleProposal**: Validate id, then write the proposal file.
4. **deleteRuleProposal**: Validate id, then delete the file.

Let me write each function:

### listProposalIds
- Read entries from `<dir>/proposals` with `withFileTypes: true`
- Filter to files (not directories) whose name matches `/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/`
- Extract the id part
- Sort and return

### listRuleProposals
- Get ids from listProposalIds
- For each id, create a DataFile with name `"proposals/<id>.json"`, schema `ruleProposalSchema.nullable()`, and `empty: () => null`
- Read with readDataFile
- If the result is null (file disappeared), skip it
- Otherwise, return `{ id, proposal }`

### writeRuleProposal
- Check if `id` matches `PROPOSAL_ID` regex, throw RangeError if not
- Create a DataFile with name `"proposals/<id>.json"`, schema `ruleProposalSchema`
- Write with writeDataFile

### deleteRuleProposal
- Check if `id` matches `PROPOSAL_ID` regex, throw RangeError if not
- Remove the file using `rm` with `{ force: true }` to handle missing files

Let me write the code:

### Tool write_function

```
{"marker":"list-proposal-ids","code":"export async function listProposalIds(dir: string): Promise<string[]> {\n  const proposalsDir = join(dir, \"proposals\");\n  const entries = await readdir(proposalsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {\n    if (error.code === \"ENOENT\") return [];\n    throw error;\n  });\n\n  const ids: string[] = [];\n  for (const entry of entries) {\n    if (entry.isDirectory()) continue;\n    const match = entry.name.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\.json$/);\n    if (match) {\n      ids.push(match[1]!);\n    }\n  }\n  return ids.sort();\n}"}
```

→

```
OK: wrote 24 lines between the list-proposal-ids markers; still to write: list-rule-proposals, write-rule-proposal, delete-rule-proposal
```

### Tool write_function

```
{"marker":"list-rule-proposals","code":"export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {\n  const ids = await listProposalIds(dir);\n  const results: { id: string; proposal: RuleProposal }[] = [];\n\n  for (const id of ids) {\n    const file: DataFile<RuleProposal | null> = {\n      name: `proposals/${id}.json`,\n      schema: ruleProposalSchema.nullable(),\n      empty: () => null,\n    };\n    const proposal = await readDataFile(dir, file);\n    if (proposal !== null) {\n      results.push({ id, proposal });\n    }\n  }\n\n  return results;\n}"}
```

→

```
OK: wrote 26 lines between the list-rule-proposals markers; still to write: write-rule-proposal, delete-rule-proposal
```

### Tool write_function

```
{"marker":"write-rule-proposal","code":"export async function writeRuleProposal(dir: string, id: string, proposal: RuleProposal): Promise<void> {\n  if (!PROPOSAL_ID.test(id)) {\n    throw new RangeError(\"Bad proposal id\");\n  }\n\n  const file: DataFile<RuleProposal> = {\n    name: `proposals/${id}.json`,\n    schema: ruleProposalSchema,\n    empty: () => {\n      throw new Error(\"unreachable\");\n    },\n  };\n  await writeDataFile(dir, file, proposal);\n}"}
```

→

```
OK: wrote 19 lines between the write-rule-proposal markers; still to write: delete-rule-proposal
```

### Tool write_function

```
{"marker":"delete-rule-proposal","code":"export async function deleteRuleProposal(dir: string, id: string): Promise<void> {\n  if (!PROPOSAL_ID.test(id)) {\n    throw new RangeError(\"Bad proposal id\");\n  }\n\n  const filePath = join(dir, \"proposals\", `${id}.json`);\n  await rm(filePath, { force: true });\n}"}
```

→

```
OK: wrote 13 lines between the delete-rule-proposal markers; all functions written
```

## Stopped: every marker written
