# implement labeling.round-4

target: packages/server/src/labeling.ts
markers: label-transactions, propose-rule, set-user-label, add-category

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief carefully:

1. **labelTransactions**: The doc comment says "First: if any item's category is neither in CATEGORIES nor in the stored CATEGORIES_FILE, throws ChangeError 400 NO_CATEGORY and writes nothing." The previous body didn't have this category validation. I need to add validation before processing.

2. **proposeRule**: The doc comment says "In this order: - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;". The previous body didn't have this check first. I need to add category validation before the matching check.

3. **setUserLabel**: The doc comment says "A category neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY, nothing written." The previous body didn't have this validation. I need to add it.

4. **addCategory**: This is a new function that needs to be implemented. It normalizes the name, checks if it already exists (case-insensitive), checks if we've hit MAX_CUSTOM_CATEGORIES, and writes the new list.

Let me read the file to understand the imports, types, and helpers available.

### Tool read_file

```
{"path":"packages/server/src/labeling.ts"}
```

→

```
    1  // Every change to labels, rules and proposals. All of them run through one queue.
    2  import { randomUUID } from "node:crypto";
    3  import type { LabelTransactionsInput, ProposeRuleInput, SetLabelInput } from "@finapp/shared/agent-inputs";
    4  import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "@finapp/shared/categories";
    5  import { effectiveLabels, ruleEffect } from "@finapp/shared/labels";
    6  import type { Category, Label } from "@finapp/shared/schemas";
    7  import { readLabelSources } from "./overview.ts";
    8  import {
    9    CATEGORIES_FILE,
   10    deleteRuleProposal,
   11    LABELS_FILE,
   12    listRuleProposals,
   13    readDataFile,
   14    RULES_FILE,
   15    writeDataFile,
   16    writeRuleProposal,
   17  } from "./storage.ts";
   18  
   19  const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   20  const RULE_EXISTS = "That rule already exists.";
   21  const NO_TRANSACTION = "That transaction no longer exists.";
   22  const NO_PROPOSAL = "That suggestion is no longer waiting.";
   23  const NO_RULE = "That rule no longer exists.";
   24  const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
   25  const BAD_NAME = "A category needs 1 to 40 characters with a letter or number, and can't reuse a built-in name.";
   26  const CATEGORY_EXISTS = "You already have that category.";
   27  const TOO_MANY = "You already have 50 categories, which is the most allowed.";
   28  const WAITING = "waiting for the user's approval";
   29  
   30  /** An expected failure. Nothing has been written when it is thrown. */
   31  export class ChangeError extends Error {
   32    override name = "ChangeError";
   33    readonly status: 400 | 404;
   34  
   35  // FACTORY:BEGIN change-error
   36  /** An Error with `message`, and the HTTP status to answer with. */
   37  constructor(status: 400 | 404, message: string) {
   38    super(message);
   39    this.status = status;
   40  }
   41  // FACTORY:END change-error
   42  }
   43  
   44  /** Settles when the last queued change has finished; never rejects. */
   45  let queue: Promise<unknown> = Promise.resolve();
   46  
   47  // FACTORY:BEGIN enqueue
   48  /**
   49   * Runs `task` after every task queued before it has settled, one at a time, and resolves or
   50   * rejects exactly as `task` does. A rejected task does not stop later ones: set `queue` to a
   51   * promise that never rejects (for example result.catch(() => {})).
   52   */
   53  function enqueue<T>(task: () => Promise<T>): Promise<T> {
   54    const result = queue.then(task);
   55    queue = result.catch(() => {});
   56    return result;
   57  }
   58  // FACTORY:END enqueue
   59  
   60  // FACTORY:BEGIN label-transactions
   61  /**
   62   * Stores the agent's labels, inside enqueue. First: if any item's category is neither in
   63   * CATEGORIES nor in the stored CATEGORIES_FILE, throws ChangeError 400 NO_CATEGORY and writes
   64   * nothing. Then reads readLabelSources(dir). For each item of
   65   * input.labels, in order: an id no transaction has goes to unknownIds; an id whose effective
   66   * label (effectiveLabels) has setBy "user" (the user's own label or a rule) goes to
   67   * keptUserChoice; every other is stored as { category, setBy: "agent" } and counted in
   68   * `labeled`, even if unchanged. If labeled is 0, writes nothing; else writes LABELS_FILE once,
   69   * keeping all other stored labels (build it with Object.fromEntries; use Object.hasOwn for
   70   * lookups). Both lists are in input order. The input was already validated.
   71   */
   72  export function labelTransactions(
   73    dir: string,
   74    input: LabelTransactionsInput,
   75  ): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }> {
   76    throw new Error("not implemented");
   77  }
   78  // FACTORY:END label-transactions
   79  
   80
```

## Turn 2 (tool_calls)

### Thinking

Good, I can see the file structure. Now let me also look at the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/server/src/labeling.test.ts"}
```

→

```
    1  import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    2  import { tmpdir } from "node:os";
    3  import { join } from "node:path";
    4  import { accountsReport, moneyFlowReport, transactionsReport } from "@finapp/shared/reports";
    5  import { moneyFlowInput, transactionsInput } from "@finapp/shared/agent-inputs";
    6  import type { Transaction } from "@finapp/shared/schemas";
    7  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    8  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
    9  import { readDataSet, readLabelSources, readOverview } from "./overview.ts";
   10  import {
   11    ACCOUNTS_FILE, CATEGORIES_FILE, LABELS_FILE, listRuleProposals, readDataFile, RULES_FILE, writeDataFile, writeRuleProposal,
   12    writeTransactions,
   13  } from "./storage.ts";
   14  
   15  const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   16  const NO_PROPOSAL = "That suggestion is no longer waiting.";
   17  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
   18  
   19  let dir: string;
   20  const tx = (id: string, merchant: string | null, date = "2026-02-01"): Transaction => ({
   21    id, accountId: "a1", date, amountCents: -100, description: id, merchant, pending: false, pendingTransactionId: null,
   22  });
   23  const TXS = [tx("mine", "Shop"), tx("agent", "Shop"), tx("bare", "Shop"), tx("cafe", "Cafe"), tx("constructor", null)];
   24  
   25  beforeEach(async () => {
   26    dir = await mkdtemp(join(tmpdir(), "finapp-labeling-"));
   27    await writeDataFile(dir, ACCOUNTS_FILE, [
   28      { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   29    ]);
   30    await writeTransactions(dir, "2026-02", TXS);
   31    await writeDataFile(dir, LABELS_FILE, {
   32      mine: { category: "dining", setBy: "user" },
   33      agent: { category: "travel", setBy: "agent" },
   34    });
   35  });
   36  afterEach(async () => {
   37    await rm(dir, { recursive: true, force: true });
   38  });
   39  
   40  const labels = () => readDataFile(dir, LABELS_FILE);
   41  const rules = () => readDataFile(dir, RULES_FILE);
   42  const text = (name: string) => readFile(join(dir, name), "utf8");
   43  const categories = async () =>
   44    Object.fromEntries((await readOverview(dir)).transactions.map((t) => [t.id, t.category]));
   45  
   46  async function refusal(promise: Promise<unknown>, status: number, message: string) {
   47    const error = await promise.then(() => null, (e: unknown) => e);
   48    expect(error).toBeInstanceOf(ChangeError);
   49    expect(error).toMatchObject({ status, message });
   50  }
   51  
   52  describe("readLabelSources", () => {
   53    it("returns the raw files, and readDataSet the effective labels", async () => {
   54      await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
   55      const sources = await readLabelSources(dir);
   56      expect(sources.rules).toEqual({ Shop: "shopping" });
   57      expect(sources.labels).toEqual(await labels());
   58      expect(sources.accounts).toHaveLength(1);
   59      expect(sources.transactions).toHaveLength(5);
   60      const data = await readDataSet(dir);
   61      expect(Object.keys(data).sort()).toEqual(["accounts", "labels", "transactions"]);
   62      expect(data.labels).toEqual({
   63        mine: { category: "dining", setBy: "user" },
   64        agent: { category: "shopping", setBy: "user" },
   65        bare: { category: "shopping", setBy: "user" },
   66      });
   67    });
   68  
   69    it("rejects a damaged rules file", async () => {
   70      await writeFile(join(dir, "rules.json"), "no");
   71      await expect(readDataSet(dir)).rejects.toThrow("rules.json is damaged: not valid JSON");
   72    });
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Let me implement each function:

1. **labelTransactions**: Need to add category validation at the start. Check if any item's category is neither in CATEGORIES nor in CATEGORIES_FILE. If so, throw ChangeError 400 NO_CATEGORY.

2. **proposeRule**: Need to add category validation first (before NO_MATCH check). Check if category is in CATEGORIES or CATEGORIES_FILE.

3. **setUserLabel**: Need to add category validation. Check if category is in CATEGORIES or CATEGORIES_FILE.

4. **addCategory**: Need to implement from scratch. Normalize the name, check if it already exists (case-insensitive), check if we've hit MAX_CUSTOM_CATEGORIES, then write.

Let me write all four functions:

For labelTransactions:
- First validate categories
- Then do the rest as before

For proposeRule:
- First validate category (new)
- Then ruleEffect matching check
- Then rule exists check
- Then check for existing proposal
- Then write new proposal and delete others

For setUserLabel:
- Check tx exists
- Validate category (new)
- Write label

For addCategory:
- Normalize name, if null throw BAD_NAME
- Read existing categories, check case-insensitive for duplicate
- Check if length >= MAX_CUSTOM_CATEGORIES
- Write new list with normalized name appended

Let me write these functions:

### Tool write_function

```
{"marker":"label-transactions","code":"export function labelTransactions(\n  dir: string,\n  input: LabelTransactionsInput,\n): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }> {\n  return enqueue(async () => {\n    // First: validate all categories\n    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);\n    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];\n\n    for (const item of input.labels) {\n      if (!allCategories.includes(item.category)) {\n        throw new ChangeError(400, NO_CATEGORY);\n      }\n    }\n\n    const sources = await readLabelSources(dir);\n    const effective = effectiveLabels(sources);\n    const txIds = new Set(sources.transactions.map((tx) => tx.id));\n\n    const unknownIds: string[] = [];\n    const keptUserChoice: string[] = [];\n    let labeled = 0;\n    const updates: [string, Label][] = [];\n\n    for (const item of input.labels) {\n      const { transactionId, category } = item;\n\n      if (!txIds.has(transactionId)) {\n        unknownIds.push(transactionId);\n      } else if (Object.hasOwn(effective, transactionId) && effective[transactionId]!.setBy === \"user\") {\n        keptUserChoice.push(transactionId);\n      } else {\n        labeled++;\n        updates.push([transactionId, { category, setBy: \"agent\" }]);\n      }\n    }\n\n    if (labeled === 0) {\n      return { labeled: 0, keptUserChoice, unknownIds };\n    }\n\n    const newLabels: Record<string, Label> = Object.fromEntries([\n      ...Object.entries(sources.labels),\n      ...updates,\n    ]);\n\n    await writeDataFile(dir, LABELS_FILE, newLabels);\n\n    return { labeled, keptUserChoice, unknownIds };\n  });\n}"}
```

→

```
OK: wrote 62 lines between the label-transactions markers; still to write: propose-rule, set-user-label, add-category
```

### Tool write_function

```
{"marker":"propose-rule","code":"export function proposeRule(\n  dir: string,\n  input: ProposeRuleInput,\n): Promise<{\n  status: \"waiting for the user's approval\";\n  proposalId: string;\n  matchingTransactions: number;\n  changingTransactions: number;\n}> {\n  return enqueue(async () => {\n    // First: validate category\n    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);\n    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];\n    if (!allCategories.includes(input.category)) {\n      throw new ChangeError(400, NO_CATEGORY);\n    }\n\n    const sources = await readLabelSources(dir);\n    const { matching, changing } = ruleEffect(sources, input.merchant, input.category);\n\n    if (matching === 0) {\n      throw new ChangeError(400, NO_MATCH);\n    }\n\n    if (Object.hasOwn(sources.rules, input.merchant) && sources.rules[input.merchant] === input.category) {\n      throw new ChangeError(400, RULE_EXISTS);\n    }\n\n    const proposals = await listRuleProposals(dir);\n    const existing = proposals.find(\n      (p) => p.proposal.merchant === input.merchant && p.proposal.category === input.category\n    );\n\n    if (existing) {\n      return {\n        status: WAITING,\n        proposalId: existing.id,\n        matchingTransactions: matching,\n        changingTransactions: changing,\n      };\n    }\n\n    const proposalId = randomUUID();\n    await writeRuleProposal(dir, proposalId, { kind: \"rule\", merchant: input.merchant, category: input.category });\n\n    for (const p of proposals) {\n      if (p.proposal.merchant === input.merchant) {\n        await deleteRuleProposal(dir, p.id);\n      }\n    }\n\n    return {\n      status: WAITING,\n      proposalId,\n      matchingTransactions: matching,\n      changingTransactions: changing,\n    };\n  });\n}"}
```

→

```
OK: wrote 72 lines between the propose-rule markers; still to write: set-user-label, add-category
```

### Tool write_function

```
{"marker":"set-user-label","code":"export function setUserLabel(dir: string, input: SetLabelInput): Promise<void> {\n  return enqueue(async () => {\n    const sources = await readLabelSources(dir);\n    const txIds = new Set(sources.transactions.map((tx) => tx.id));\n\n    if (!txIds.has(input.transactionId)) {\n      throw new ChangeError(404, NO_TRANSACTION);\n    }\n\n    // Validate category\n    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);\n    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];\n    if (!allCategories.includes(input.category)) {\n      throw new ChangeError(400, NO_CATEGORY);\n    }\n\n    const existingLabels = await readDataFile(dir, LABELS_FILE);\n    const newLabels: Record<string, Label> = Object.fromEntries(\n      Object.entries(existingLabels)\n    );\n    newLabels[input.transactionId] = { category: input.category, setBy: \"user\" };\n\n    await writeDataFile(dir, LABELS_FILE, newLabels);\n  });\n}"}
```

→

```
OK: wrote 31 lines between the set-user-label markers; still to write: add-category
```

### Tool write_function

```
{"marker":"add-category","code":"export function addCategory(dir: string, raw: string): Promise<void> {\n  return enqueue(async () => {\n    const normalized = normalizeCategoryName(raw);\n    if (normalized === null) {\n      throw new ChangeError(400, BAD_NAME);\n    }\n\n    const existingCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);\n\n    // Check for case-insensitive duplicate\n    if (existingCategories.some((c) => c.toLowerCase() === normalized.toLowerCase())) {\n      throw new ChangeError(400, CATEGORY_EXISTS);\n    }\n\n    // Check if we've hit the limit\n    if (existingCategories.length >= MAX_CUSTOM_CATEGORIES) {\n      throw new ChangeError(400, TOO_MANY);\n    }\n\n    // Write the list with the new category appended\n    await writeDataFile(dir, CATEGORIES_FILE, [...existingCategories, normalized]);\n  });\n}"}
```

→

```
OK: wrote 29 lines between the add-category markers; all functions written
```

## Stopped: every marker written
