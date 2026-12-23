# implement labels

target: packages/shared/src/labels.ts
markers: clean-merchant, effective-labels, rule-effect

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to see the existing structure and imports, then read the test file to understand what needs to pass, and finally read any helper files mentioned.

### Tool read_file

```
{"path":"packages/shared/src/labels.ts"}
```

→

```
    1  // Which category each transaction has. Pure functions; only types from schemas.ts, so no zod.
    2  import { cleanBankText } from "./bank-text.ts";
    3  import type { Category, Label, Transaction } from "./schemas.ts";
    4  
    5  /** The stored data that decides categories: `labels` is by transaction id, `rules` by merchant. */
    6  export type LabelSources = {
    7    transactions: Transaction[];
    8    labels: Record<string, Label>;
    9    rules: Record<string, Category>;
   10  };
   11  
   12  // FACTORY:BEGIN clean-merchant
   13  /** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
   14  export function cleanMerchant(merchant: string | null): string | null {
   15    throw new Error("not implemented");
   16  }
   17  // FACTORY:END clean-merchant
   18  
   19  // FACTORY:BEGIN effective-labels
   20  /**
   21   * The winning label of each transaction, keyed by transaction id. For each transaction of
   22   * sources.transactions, the first that exists:
   23   * 1. its own stored label with setBy "user" (that label);
   24   * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and
   25   *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: "user" };
   26   * 3. its own stored label with setBy "agent";
   27   * 4. nothing: the transaction is left out.
   28   * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose
   29   * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so
   30   * ids and merchants like "constructor" are safe) and the result is built with Object.fromEntries.
   31   * Changes none of its inputs.
   32   */
   33  export function effectiveLabels(sources: LabelSources): Record<string, Label> {
   34    throw new Error("not implemented");
   35  }
   36  // FACTORY:END effective-labels
   37  
   38  // FACTORY:BEGIN rule-effect
   39  /**
   40   * What a rule `merchant` -> `category` would do. `matching`: how many transactions have
   41   * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).
   42   * `changing`: how many transactions would have a different effective category (effectiveLabels,
   43   * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the
   44   * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use
   45   * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of
   46   * its inputs.
   47   */
   48  export function ruleEffect(
   49    sources: LabelSources,
   50    merchant: string,
   51    category: Category,
   52  ): { matching: number; changing: number } {
   53    throw new Error("not implemented");
   54  }
   55  // FACTORY:END rule-effect
```

### Tool read_file

```
{"path":"packages/shared/src/labels.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { cleanMerchant, effectiveLabels, ruleEffect, type LabelSources } from "./labels.ts";
    3  import type { Category, Label, Transaction } from "./schemas.ts";
    4  
    5  function tx(id: string, merchant: string | null): Transaction {
    6    return {
    7      id, accountId: "a", date: "2026-01-01", amountCents: -100, description: "D", merchant, pending: false,
    8      pendingTransactionId: null,
    9    };
   10  }
   11  const user = (category: Category): Label => ({ category, setBy: "user" });
   12  const agent = (category: Category): Label => ({ category, setBy: "agent" });
   13  
   14  function sources(
   15    transactions: Transaction[],
   16    labels: [string, Label][] = [],
   17    rules: [string, Category][] = [],
   18  ): LabelSources {
   19    return { transactions, labels: Object.fromEntries(labels), rules: Object.fromEntries(rules) };
   20  }
   21  
   22  describe("cleanMerchant", () => {
   23    it("cleans bank text and gives null for nothing", () => {
   24      expect(cleanMerchant(null)).toBeNull();
   25      expect(cleanMerchant("   ")).toBeNull();
   26      expect(cleanMerchant("Shop")).toBe("Shop");
   27      expect(cleanMerchant("Shop 1234567890123456")).toBe("Shop [number]");
   28    });
   29  });
   30  
   31  describe("effectiveLabels", () => {
   32    it("prefers the user, then a rule, then the agent, then nothing", () => {
   33      const s = sources(
   34        [tx("mine", "Shop"), tx("ruled", "Shop"), tx("agentRuled", "Shop"), tx("agentOnly", "Cafe"), tx("none", "Cafe")],
   35        [["mine", user("dining")], ["agentRuled", agent("travel")], ["agentOnly", agent("health")]],
   36        [["Shop", "shopping"]],
   37      );
   38      expect(effectiveLabels(s)).toEqual({
   39        mine: user("dining"),
   40        ruled: user("shopping"),
   41        agentRuled: user("shopping"),
   42        agentOnly: agent("health"),
   43      });
   44    });
   45  
   46    it("matches the whole cleaned merchant, with letter case", () => {
   47      const s = sources(
   48        [tx("a", "Shop 1234567890123456"), tx("b", "shop [number]"), tx("c", "Shop [number] Two"), tx("d", "  Shop [number] ")],
   49        [],
   50        [["Shop [number]", "fees"]],
   51      );
   52      expect(Object.keys(effectiveLabels(s)).sort()).toEqual(["a", "d"]);
   53    });
   54  
   55    it("matches no rule without a merchant", () => {
   56      const s = sources([tx("a", null), tx("b", "  ")], [["a", agent("fees")]], [["null", "dining"], ["", "travel"]]);
   57      expect(effectiveLabels(s)).toEqual({ a: agent("fees") });
   58    });
   59  
   60    it("is safe with ids and merchants named constructor", () => {
   61      expect(effectiveLabels(sources([tx("constructor", "constructor")]))).toEqual({});
   62      const s = sources([tx("constructor", "constructor"), tx("toString", "toString")], [], [["constructor", "dining"]]);
   63      expect(Object.entries(effectiveLabels(s))).toEqual([["constructor", user("dining")]]);
   64    });
   65  
   66    it("leaves out labels of missing transactions and changes no input", () => {
   67      const s = sources([tx("a", "Shop")], [["gone", user("fees")], ["a", agent("travel")]], [["Shop", "dining"]]);
   68      const before = structuredClone(s);
   69      expect(effectiveLabels(s)).toEqual({ a: user("dining") });
   70      expect(s).toEqual(before);
   71    });
   72  });
   73  
   74  describe("ruleEffect", () => {
   75    const s = sources(
   76      [tx("mine", "Shop"), tx("agentSame", "Shop"), tx("agentOther", "Shop"), tx("bare", "Shop"), tx("x", "shop"), tx("n", null)],
   77      [["mine", user("dining")], ["agentSame", agent("shopping")], ["agentOther", agent("travel")]],
   78    );
   79  
   80    it("counts matches and the ones that would change", () => {
   81      const before = structuredClone(s);
   82      expect(ruleEffect(s, "Shop", "sh
```

### Tool read_file

```
{"path":"packages/shared/src/bank-text.ts"}
```

→

```
    1  // Makes bank text safe to hand to an agent. No zod.
    2  
    3  /**
    4   * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
    5   * 1. Replace each control, format, surrogate, line separator or paragraph separator character
    6   *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
    7   * 2. Collapse each run of whitespace to one space, and trim.
    8   * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
    9   *    spaces or hyphens) with "[number]".
   10   * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
   11   *    Count and cut by code point (Array.from), never splitting a surrogate pair.
   12   * There is no fallback: if a step fails (only for input far beyond any bank text), the error
   13   * is thrown. Never catch it and return the input, which would be unmasked.
   14   */
   15  export function cleanBankText(text: string): string {
   16    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
   17    let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
   18  
   19    // Step 2: Collapse each run of whitespace to one space, and trim.
   20    result = result.replace(/\s+/g, " ").trim();
   21  
   22    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
   23    result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");
   24  
   25    // Step 4: Truncate to 120 code points if longer, adding "...".
   26    if (Array.from(result).length > 120) {
   27      result = Array.from(result).slice(0, 117).join("") + "...";
   28    }
   29  
   30    return result;
   31  }
```

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts"}
```

→

```
    1  // The shapes of the data files. Kept out of index.ts so the web bundle doesn't need zod.
    2  //
    3  // Signs: an outflow is negative and an inflow positive, on every account. A card purchase is
    4  // negative on the card; a card payment is negative on checking and positive on the card.
    5  // balanceCents follows the same rule, so money owed is negative, and posted transactions add
    6  // up to the change in balance.
    7  import { z } from "zod";
    8  import { CATEGORIES } from "./categories.ts";
    9  
   10  export { CATEGORIES };
   11  
   12  export const categorySchema = z.enum(CATEGORIES);
   13  export type Category = z.infer<typeof categorySchema>;
   14  
   15  const id = z.string().min(1);
   16  /** A safe integer number of cents. */
   17  const cents = z.int();
   18  /** A real calendar date, YYYY-MM-DD. */
   19  const date = z.iso.date();
   20  
   21  export const accountSchema = z.strictObject({
   22    id,
   23    name: z.string().min(1),
   24    institution: z.string().min(1),
   25    type: z.enum(["checking", "savings", "credit", "loan"]),
   26    balanceCents: cents,
   27    creditLimitCents: cents.min(0).nullable(),
   28  });
   29  export type Account = z.infer<typeof accountSchema>;
   30  
   31  export const liabilitySchema = z.strictObject({
   32    accountId: id,
   33    /** 22.99 means 22.99%. */
   34    aprPercent: z.number().min(0).nullable(),
   35    minimumPaymentCents: cents.min(0).nullable(),
   36    nextPaymentDueDate: date.nullable(),
   37  });
   38  export type Liability = z.infer<typeof liabilitySchema>;
   39  
   40  export const transactionSchema = z.strictObject({
   41    id,
   42    accountId: id,
   43    date,
   44    amountCents: cents,
   45    /** Raw bank text. */
   46    description: z.string(),
   47    merchant: z.string().min(1).nullable(),
   48    pending: z.boolean(),
   49    /** The pending record this one replaced. */
   50    pendingTransactionId: id.nullable(),
   51  });
   52  export type Transaction = z.infer<typeof transactionSchema>;
   53  
   54  export const labelSchema = z.strictObject({
   55    category: categorySchema,
   56    setBy: z.enum(["user", "agent"]),
   57  });
   58  export type Label = z.infer<typeof labelSchema>;
   59  
   60  export const accountsSchema = z
   61    .array(accountSchema)
   62    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   63  
   64  export const liabilitiesSchema = z
   65    .array(liabilitySchema)
   66    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   67  
   68  /** Transaction id to label. */
   69  export const labelsSchema = z.record(id, labelSchema);
   70  
   71  /** Merchant to category. */
   72  export const rulesSchema = z.record(z.string().min(1), categorySchema);
   73  
   74  /** An agent's suggested merchant rule, waiting in proposals/<uuid>.json for the user. */
   75  export const ruleProposalSchema = z.strictObject({
   76    kind: z.literal("rule"),
   77    merchant: z.string().min(1),
   78    category: categorySchema,
   79  });
   80  export type RuleProposal = z.infer<typeof ruleProposalSchema>;
```

## Turn 2 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement each function:

1. **cleanMerchant**: Takes a merchant string or null, cleans it with `cleanBankText`, and returns null if the result is empty after trimming.

2. **effectiveLabels**: For each transaction, determines the winning label by checking in order: user label, rule label, agent label. Uses `Object.hasOwn` for safe lookups and builds result with `Object.fromEntries`.

3. **ruleEffect**: Counts how many transactions match the given merchant (after cleaning) and how many would change their effective category if the rule were added/updated.

Let me write each function:

### Tool write_function

```
{"marker":"clean-merchant","code":"// FACTORY:BEGIN clean-merchant\n/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */\nexport function cleanMerchant(merchant: string | null): string | null {\n  if (merchant === null) return null;\n  const cleaned = cleanBankText(merchant);\n  return cleaned === \"\" ? null : cleaned;\n}\n// FACTORY:END clean-merchant"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"effective-labels","code":"// FACTORY:BEGIN effective-labels\n/**\n * The winning label of each transaction, keyed by transaction id. For each transaction of\n * sources.transactions, the first that exists:\n * 1. its own stored label with setBy \"user\" (that label);\n * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and\n *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: \"user\" };\n * 3. its own stored label with setBy \"agent\";\n * 4. nothing: the transaction is left out.\n * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose\n * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so\n * ids and merchants like \"constructor\" are safe) and the result is built with Object.fromEntries.\n * Changes none of its inputs.\n */\nexport function effectiveLabels(sources: LabelSources): Record<string, Label> {\n  const transactionIds = new Set(sources.transactions.map((t) => t.id));\n  const entries: [string, Label][] = [];\n\n  for (const tx of sources.transactions) {\n    let label: Label | undefined;\n\n    // 1. User label\n    if (Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === \"user\") {\n      label = sources.labels[tx.id];\n    }\n    // 2. Rule label\n    else {\n      const ruleKey = cleanMerchant(tx.merchant);\n      if (ruleKey !== null && Object.hasOwn(sources.rules, ruleKey)) {\n        label = { category: sources.rules[ruleKey], setBy: \"user\" };\n      }\n    }\n    // 3. Agent label\n    if (label === undefined && Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === \"agent\") {\n      label = sources.labels[tx.id];\n    }\n\n    if (label !== undefined) {\n      entries.push([tx.id, label]);\n    }\n  }\n\n  return Object.fromEntries(entries);\n}\n// FACTORY:END effective-labels"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"rule-effect","code":"// FACTORY:BEGIN rule-effect\n/**\n * What a rule `merchant` -> `category` would do. `matching`: how many transactions have\n * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).\n * `changing`: how many transactions would have a different effective category (effectiveLabels,\n * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the\n * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use\n * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of\n * its inputs.\n */\nexport function ruleEffect(\n  sources: LabelSources,\n  merchant: string,\n  category: Category,\n): { matching: number; changing: number } {\n  const currentLabels = effectiveLabels(sources);\n  const newRules = Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]);\n  const newSources: LabelSources = { ...sources, rules: newRules };\n  const newLabels = effectiveLabels(newSources);\n\n  let matching = 0;\n  let changing = 0;\n\n  for (const tx of sources.transactions) {\n    const cleanedMerchant = cleanMerchant(tx.merchant);\n    if (cleanedMerchant !== null && cleanedMerchant === merchant) {\n      matching++;\n    }\n    const currentLabel = Object.hasOwn(currentLabels, tx.id) ? currentLabels[tx.id] : undefined;\n    const newLabel = Object.hasOwn(newLabels, tx.id) ? newLabels[tx.id] : undefined;\n\n    const currentCategory = currentLabel?.category;\n    const newCategory = newLabel?.category;\n\n    if (currentCategory !== newCategory) {\n      changing++;\n    }\n  }\n\n  return { matching, changing };\n}\n// FACTORY:END rule-effect"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite them without those comments.

### Tool write_function

```
{"marker":"clean-merchant","code":"/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */\nexport function cleanMerchant(merchant: string | null): string | null {\n  if (merchant === null) return null;\n  const cleaned = cleanBankText(merchant);\n  return cleaned === \"\" ? null : cleaned;\n}"}
```

→

```
OK: wrote 6 lines between the clean-merchant markers; still to write: effective-labels, rule-effect
```

### Tool write_function

```
{"marker":"effective-labels","code":"/**\n * The winning label of each transaction, keyed by transaction id. For each transaction of\n * sources.transactions, the first that exists:\n * 1. its own stored label with setBy \"user\" (that label);\n * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and\n *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: \"user\" };\n * 3. its own stored label with setBy \"agent\";\n * 4. nothing: the transaction is left out.\n * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose\n * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so\n * ids and merchants like \"constructor\" are safe) and the result is built with Object.fromEntries.\n * Changes none of its inputs.\n */\nexport function effectiveLabels(sources: LabelSources): Record<string, Label> {\n  const entries: [string, Label][] = [];\n\n  for (const tx of sources.transactions) {\n    let label: Label | undefined;\n\n    // 1. User label\n    if (Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === \"user\") {\n      label = sources.labels[tx.id];\n    }\n    // 2. Rule label\n    else {\n      const ruleKey = cleanMerchant(tx.merchant);\n      if (ruleKey !== null && Object.hasOwn(sources.rules, ruleKey)) {\n        label = { category: sources.rules[ruleKey], setBy: \"user\" };\n      }\n    }\n    // 3. Agent label\n    if (label === undefined && Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === \"agent\") {\n      label = sources.labels[tx.id];\n    }\n\n    if (label !== undefined) {\n      entries.push([tx.id, label]);\n    }\n  }\n\n  return Object.fromEntries(entries);\n}"}
```

→

```
OK: wrote 42 lines between the effective-labels markers; still to write: rule-effect
```

### Tool write_function

```
{"marker":"rule-effect","code":"/**\n * What a rule `merchant` -> `category` would do. `matching`: how many transactions have\n * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).\n * `changing`: how many transactions would have a different effective category (effectiveLabels,\n * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the\n * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use\n * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of\n * its inputs.\n */\nexport function ruleEffect(\n  sources: LabelSources,\n  merchant: string,\n  category: Category,\n): { matching: number; changing: number } {\n  const currentLabels = effectiveLabels(sources);\n  const newRules = Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]);\n  const newSources: LabelSources = { ...sources, rules: newRules };\n  const newLabels = effectiveLabels(newSources);\n\n  let matching = 0;\n  let changing = 0;\n\n  for (const tx of sources.transactions) {\n    const cleanedMerchant = cleanMerchant(tx.merchant);\n    if (cleanedMerchant !== null && cleanedMerchant === merchant) {\n      matching++;\n    }\n    const currentLabel = Object.hasOwn(currentLabels, tx.id) ? currentLabels[tx.id] : undefined;\n    const newLabel = Object.hasOwn(newLabels, tx.id) ? newLabels[tx.id] : undefined;\n\n    const currentCategory = currentLabel?.category;\n    const newCategory = newLabel?.category;\n\n    if (currentCategory !== newCategory) {\n      changing++;\n    }\n  }\n\n  return { matching, changing };\n}"}
```

→

```
OK: wrote 40 lines between the rule-effect markers; all functions written
```

## Stopped: every marker written
