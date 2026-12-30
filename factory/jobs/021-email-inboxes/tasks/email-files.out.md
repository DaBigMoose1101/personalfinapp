# implement email-files

target: packages/server/src/email-files.ts
markers: load-email-inboxes

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to do:

1. I need to implement the `loadEmailInboxes` function in `packages/server/src/email-files.ts`
2. The function reads inboxes from a config file
3. It should:
   - First call `checkPrivateFile(configDir, fileName)`
   - Then call `readDataFile(configDir, emailInboxesFile(fileName))`
   - Handle errors appropriately

Let me first read the target file to see the imports and existing code, then check the helper functions mentioned.

### Tool read_file

```
{"path":"packages/server/src/email-files.ts"}
```

→

```
    1  // The file of connected inboxes in ~/.config/personalfinapp, mode 0600. It holds app passwords.
    2  import { EMAIL_PROVIDERS, type EmailProviderId } from "@finapp/shared/email";
    3  import { z } from "zod";
    4  import { MAX_INBOXES, type MailAccount } from "./mail-source.ts";
    5  import { checkPrivateFile, PlaidSetupError } from "./plaid-files.ts";
    6  import { readDataFile, type DataFile } from "./storage.ts";
    7  
    8  const storedInbox = z.strictObject({
    9    id: z.uuid(),
   10    provider: z.enum(EMAIL_PROVIDERS.map((p) => p.id) as [EmailProviderId, ...EmailProviderId[]]),
   11    address: z.string().min(3).max(254),
   12    password: z.string().min(1).max(200),
   13  });
   14  
   15  const unique = (values: string[]) => new Set(values).size === values.length;
   16  
   17  /** At most 5, with unique ids and unique provider plus lowercase address. */
   18  export function emailInboxesFile(name: string): DataFile<MailAccount[]> {
   19    return {
   20      name,
   21      schema: z
   22        .array(storedInbox)
   23        .max(MAX_INBOXES)
   24        .refine((list) => unique(list.map((i) => i.id)))
   25        .refine((list) => unique(list.map((i) => `${i.provider} ${i.address.toLowerCase()}`))),
   26      empty: () => [],
   27    };
   28  }
   29  
   30  export function emailInboxesFileName(set: "sandbox" | "production"): string {
   31    return `email-inboxes.${set}.json`;
   32  }
   33  
   34  // FACTORY:BEGIN load-email-inboxes
   35  /**
   36   * Reads the inboxes of <configDir>/<fileName>. A missing file: { inboxes: [], setup: null }.
   37   * In order: await checkPrivateFile(configDir, fileName), then readDataFile(configDir,
   38   * emailInboxesFile(fileName)). Writes nothing, creates nothing, never rejects:
   39   * - checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked
   40   *   at): { inboxes: [], setup: that error's message };
   41   * - any failure of the read (damaged, unreadable): { inboxes: [], setup:
   42   *   `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }
   43   *   (a fixed message: nothing from the file or the error).
   44   */
   45  export async function loadEmailInboxes(
   46    configDir: string,
   47    fileName: string,
   48  ): Promise<{ inboxes: MailAccount[]; setup: string | null }> {
   49    throw new Error("not implemented");
   50  }
   51  // FACTORY:END load-email-inboxes
```

### Tool read_file

```
{"path":"packages/server/src/plaid-files.ts","start_line":125,"end_line":145}
```

→

```
  125   * - it does not exist (code "ENOENT"): resolves;
  126   * - (mode & 0o077) !== 0: rejects with PlaidSetupError("Other users can read
  127   *   ~/.config/personalfinapp/<name>. Run chmod 600 on it, then restart the app.") (one line);
  128   * - any other stat failure: rejects with PlaidSetupError("Couldn't read ~/.config/personalfinapp/<name>.").
  129   * <name> is the argument. No cause is attached. Otherwise resolves.
  130   */
  131  export async function checkPrivateFile(configDir: string, name: string): Promise<void> {
  132    const path = join(configDir, name);
  133    let mode: number;
  134    try {
  135      mode = (await stat(path)).mode;
  136    } catch (err: unknown) {
  137      if (
  138        err != null &&
  139        typeof err === "object" &&
  140        "code" in err &&
  141        (err as { code: string }).code === "ENOENT"
  142      ) {
  143        return;
  144      }
  145      throw new PlaidSetupError(`Couldn't read ~/.config/personalfinapp/${name}.`);
[lines 125-145 of 152]
```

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

Now let me look at the test file to understand what behavior is expected:

### Tool read_file

```
{"path":"packages/server/src/email-files.test.ts"}
```

→

```
    1  import { chmod, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
    2  import { tmpdir } from "node:os";
    3  import { join } from "node:path";
    4  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    5  import { loadEmailInboxes } from "./email-files.ts";
    6  
    7  const NAME = "email-inboxes.sandbox.json";
    8  const DAMAGED = `~/.config/personalfinapp/${NAME} is damaged or unreadable. Fix or delete it, then restart the app.`;
    9  const inbox = (n: number, address = `a${n}@example.com`) => ({
   10    id: `00000000-0000-4000-8000-00000000000${n}`, provider: "gmail", address, password: `MARK-PASSWORD-${n}`,
   11  });
   12  let dir: string;
   13  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "finapp-email-files-")); });
   14  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
   15  const write = (content: unknown, mode = 0o600) =>
   16    writeFile(join(dir, NAME), typeof content === "string" ? content : JSON.stringify(content), { mode });
   17  
   18  describe("loadEmailInboxes", () => {
   19    it("is empty without a file, and creates nothing", async () => {
   20      await expect(loadEmailInboxes(join(dir, "none"), NAME)).resolves.toEqual({ inboxes: [], setup: null });
   21      expect(await readdir(dir)).toEqual([]);
   22    });
   23    it("reads a private file", async () => {
   24      await write([inbox(1), inbox(2)]);
   25      await expect(loadEmailInboxes(dir, NAME)).resolves.toEqual({ inboxes: [inbox(1), inbox(2)], setup: null });
   26    });
   27    it("uses nothing from a file others can read", async () => {
   28      await write([inbox(1)]);
   29      await chmod(join(dir, NAME), 0o640);
   30      const result = await loadEmailInboxes(dir, NAME);
   31      expect(result.inboxes).toEqual([]);
   32      expect(result.setup).toContain("chmod 600");
   33      expect(result.setup).not.toContain("MARK");
   34    });
   35    it.each([
   36      ["not JSON", "[{MARK-PASSWORD"],
   37      ["an unknown key", [{ ...inbox(1), host: "evil.example" }]],
   38      ["another provider", [{ ...inbox(1), provider: "outlook" }]],
   39      ["six inboxes", [1, 2, 3, 4, 5, 6].map((n) => inbox(n))],
   40      ["a repeated id", [inbox(1), { ...inbox(1), address: "b@example.com" }]],
   41      ["a repeated address", [inbox(1, "Me@Example.com"), inbox(2, "me@example.com")]],
   42    ])("reports %s as damaged, with a fixed message", async (_name, content) => {
   43      await write(content);
   44      await expect(loadEmailInboxes(dir, NAME)).resolves.toEqual({ inboxes: [], setup: DAMAGED });
   45    });
   46  });
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the requirements. Let me implement the `loadEmailInboxes` function:

1. First, call `await checkPrivateFile(configDir, fileName)` - if it throws `PlaidSetupError`, catch it and return `{ inboxes: [], setup: error.message }`
2. Then, call `readDataFile(configDir, emailInboxesFile(fileName))` - if it throws any error, catch it and return `{ inboxes: [], setup: DAMAGED_MESSAGE }` where the message is `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.`
3. If both succeed, return `{ inboxes: result, setup: null }`

Wait, looking at the doc comment more carefully:
- "A missing file: { inboxes: [], setup: null }."
- "checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked at): { inboxes: [], setup: that error's message }"
- "any failure of the read (damaged, unreadable): { inboxes: [], setup: `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }"

So the logic is:
1. Try `checkPrivateFile(configDir, fileName)`
   - If it throws `PlaidSetupError`, return `{ inboxes: [], setup: error.message }`
   - Otherwise continue
2. Try `readDataFile(configDir, emailInboxesFile(fileName))`
   - If it throws any error, return `{ inboxes: [], setup: DAMAGED_MESSAGE }`
   - Otherwise return `{ inboxes: result, setup: null }`

Wait, but what about a missing file? The doc says "A missing file: { inboxes: [], setup: null }."

Looking at `checkPrivateFile`, it resolves (doesn't throw) when the file doesn't exist (code "ENOENT"). So if the file is missing, `checkPrivateFile` won't throw, and then `readDataFile` will also resolve to `file.empty()` (which is `[]` for the inboxes file). So the result would be `{ inboxes: [], setup: null }`, which matches.


The implementation needs to catch `PlaidSetupError` from `checkPrivateFile` and return the error message, then catch any other errors from `readDataFile` and return the fixed damaged message. I need to verify the exact error message format for the damaged file case. The doc comment specifies `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.`, but I should check the test file to see what's actually expected. Looking at the test setup, `DAMAGED` is defined as `~/.config/personalfinapp/${NAME} is damaged or unreadable. Fix or delete it, then restart the app.` where `NAME` is `"email-inboxes.sandbox.json"`. The test expects the result to match `{ inboxes: [], setup: DAMAGED }`, so I need to construct this error message with the actual filename passed to the function.

### Tool write_function

```
{"marker":"load-email-inboxes","code":"// FACTORY:BEGIN load-email-inboxes\n/**\n * Reads the inboxes of <configDir>/<fileName>. A missing file: { inboxes: [], setup: null }.\n * In order: await checkPrivateFile(configDir, fileName), then readDataFile(configDir,\n * emailInboxesFile(fileName)). Writes nothing, creates nothing, never rejects:\n * - checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked\n *   at): { inboxes: [], setup: that error's message };\n * - any failure of the read (damaged, unreadable): { inboxes: [], setup:\n *   `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }\n *   (a fixed message: nothing from the file or the error).\n */\nexport async function loadEmailInboxes(\n  configDir: string,\n  fileName: string,\n): Promise<{ inboxes: MailAccount[]; setup: string | null }> {\n  try {\n    await checkPrivateFile(configDir, fileName);\n  } catch (error: unknown) {\n    if (error instanceof PlaidSetupError) {\n      return { inboxes: [], setup: error.message };\n    }\n    throw error;\n  }\n\n  try {\n    const inboxes = await readDataFile(configDir, emailInboxesFile(fileName));\n    return { inboxes, setup: null };\n  } catch {\n    return {\n      inboxes: [],\n      setup: `~/.config/personalfinapp/${fileName} is damaged or unreadable. Fix or delete it, then restart the app.`,\n    };\n  }\n}\n// FACTORY:END load-email-inboxes"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"load-email-inboxes","code":"/**\n * Reads the inboxes of <configDir>/<fileName>. A missing file: { inboxes: [], setup: null }.\n * In order: await checkPrivateFile(configDir, fileName), then readDataFile(configDir,\n * emailInboxesFile(fileName)). Writes nothing, creates nothing, never rejects:\n * - checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked\n *   at): { inboxes: [], setup: that error's message };\n * - any failure of the read (damaged, unreadable): { inboxes: [], setup:\n *   `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }\n *   (a fixed message: nothing from the file or the error).\n */\nexport async function loadEmailInboxes(\n  configDir: string,\n  fileName: string,\n): Promise<{ inboxes: MailAccount[]; setup: string | null }> {\n  try {\n    await checkPrivateFile(configDir, fileName);\n  } catch (error: unknown) {\n    if (error instanceof PlaidSetupError) {\n      return { inboxes: [], setup: error.message };\n    }\n    throw error;\n  }\n\n  try {\n    const inboxes = await readDataFile(configDir, emailInboxesFile(fileName));\n    return { inboxes, setup: null };\n  } catch {\n    return {\n      inboxes: [],\n      setup: `~/.config/personalfinapp/${fileName} is damaged or unreadable. Fix or delete it, then restart the app.`,\n    };\n  }\n}"}
```

→

```
OK: wrote 33 lines between the load-email-inboxes markers; all functions written
```

## Stopped: every marker written
