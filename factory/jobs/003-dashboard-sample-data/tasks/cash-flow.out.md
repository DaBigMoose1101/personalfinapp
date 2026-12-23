# implement cash-flow

target: packages/shared/src/cash-flow.ts
markers: list-months, monthly-cash-flow

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing structure, types, and any helpers available.

### Tool read_file

```
{"path":"packages/shared/src/cash-flow.ts"}
```

→

```
    1  // Money in and out per calendar month. Types only from schemas, so the web bundle has no zod.
    2  import type { Account, Label, Transaction } from "./schemas.ts";
    3  
    4  export interface MonthlyCashFlow {
    5    /** YYYY-MM. */
    6    month: string;
    7    inCents: number;
    8    /** Money spent. Negative when refunds exceed spending. */
    9    outCents: number;
   10    netCents: number;
   11  }
   12  
   13  // FACTORY:BEGIN list-months
   14  /**
   15   * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are
   16   * "YYYY-MM" and earliest <= latest (plain string comparison).
   17   * listMonths("2025-11", "2026-02") is ["2026-02", "2026-01", "2025-12", "2025-11"].
   18   * listMonths("2026-12", "2026-12") is ["2026-12"].
   19   */
   20  function listMonths(earliest: string, latest: string): string[] {
   21    throw new Error("not implemented");
   22  }
   23  // FACTORY:END list-months
   24  
   25  // FACTORY:BEGIN monthly-cash-flow
   26  /**
   27   * Money in and out for every calendar month from the earliest to the latest transaction date,
   28   * newest first, with zeros for months without activity. Pure: changes none of its inputs. The
   29   * transactions may be in any order. No transactions: [].
   30   * Rules, per transaction (its month is the first 7 characters of `date`):
   31   * 1. Labeled "transfer", "card_payment" or "loan_payment": ignored in the sums (its month still
   32   *    counts towards the range of months).
   33   * 2. Negative amount: its absolute value is added to outCents.
   34   * 3. Positive amount on an account whose type is "credit" or "loan" (a refund): subtracted from
   35   *    outCents, which can therefore be negative.
   36   * 4. Any other positive amount, including on an accountId not in `accounts`: added to inCents.
   37   * Pending and unlabeled transactions count. A transaction's label is labels[transaction.id] only
   38   * if Object.hasOwn(labels, transaction.id), so an id such as "constructor" is safe.
   39   * netCents = inCents - outCents. No value is ever -0.
   40   */
   41  export function monthlyCashFlow(
   42    accounts: Account[],
   43    transactions: Transaction[],
   44    labels: Record<string, Label>,
   45  ): MonthlyCashFlow[] {
   46    throw new Error("not implemented");
   47  }
   48  // FACTORY:END monthly-cash-flow
```

### Tool read_file

```
{"path":"packages/shared/src/cash-flow.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { monthlyCashFlow, type MonthlyCashFlow } from "./cash-flow.ts";
    3  import type { Account, Category, Label, Transaction } from "./schemas.ts";
    4  
    5  function account(id: string, type: Account["type"]): Account {
    6    return { id, name: id, institution: "Test Bank", type, balanceCents: 0, creditLimitCents: null };
    7  }
    8  
    9  const ACCOUNTS = [account("chk", "checking"), account("sav", "savings"), account("card", "credit"), account("loan", "loan")];
   10  
   11  function tx(id: string, date: string, amountCents: number, accountId = "chk", pending = false): Transaction {
   12    return { id, accountId, date, amountCents, description: id, merchant: null, pending, pendingTransactionId: null };
   13  }
   14  
   15  const label = (category: Category): Label => ({ category, setBy: "agent" });
   16  
   17  function month(name: string, inCents: number, outCents: number): MonthlyCashFlow {
   18    return { month: name, inCents, outCents, netCents: inCents - outCents };
   19  }
   20  
   21  const flow = (transactions: Transaction[], labels: Record<string, Label> = {}) =>
   22    monthlyCashFlow(ACCOUNTS, transactions, labels);
   23  
   24  describe("monthlyCashFlow", () => {
   25    it("gives nothing for no transactions", () => {
   26      expect(flow([])).toEqual([]);
   27    });
   28  
   29    it("adds negative amounts to money out and positive ones to money in", () => {
   30      const list = [tx("a", "2026-03-01", 5000), tx("b", "2026-03-02", -1200), tx("c", "2026-03-03", -300, "card")];
   31      expect(flow(list)).toEqual([month("2026-03", 5000, 1500)]);
   32    });
   33  
   34    it.each(["transfer", "card_payment", "loan_payment"] as const)("ignores both sides of a %s", (category) => {
   35      const list = [tx("a", "2026-03-01", -4000), tx("b", "2026-03-01", 4000, "card")];
   36      expect(flow(list, { a: label(category), b: label(category) })).toEqual([month("2026-03", 0, 0)]);
   37    });
   38  
   39    it("counts other categories, interest included", () => {
   40      const list = [tx("a", "2026-03-01", -700, "loan"), tx("b", "2026-03-02", 40, "sav")];
   41      expect(flow(list, { a: label("interest"), b: label("income") })).toEqual([month("2026-03", 40, 700)]);
   42    });
   43  
   44    it.each(["card", "loan"])("subtracts a refund on the %s account from money out", (id) => {
   45      const list = [tx("a", "2026-03-01", -1000, "card"), tx("b", "2026-03-02", 300, id)];
   46      expect(flow(list)).toEqual([month("2026-03", 0, 700)]);
   47    });
   48  
   49    it("lets money out go negative when refunds exceed spending", () => {
   50      const list = [tx("a", "2026-03-01", -100, "card"), tx("b", "2026-03-02", 500, "card")];
   51      expect(flow(list)).toEqual([{ month: "2026-03", inCents: 0, outCents: -400, netCents: 400 }]);
   52    });
   53  
   54    it("counts a positive amount on a savings or unknown account as money in", () => {
   55      const list = [tx("a", "2026-03-01", 100, "sav"), tx("b", "2026-03-02", 200, "nowhere")];
   56      expect(flow(list)).toEqual([month("2026-03", 300, 0)]);
   57    });
   58  
   59    it("counts pending transactions", () => {
   60      expect(flow([tx("a", "2026-03-01", -100, "card", true)])).toEqual([month("2026-03", 0, 100)]);
   61    });
   62  
   63    it("returns every month, newest first, with zeros, across a year boundary", () => {
   64      const list = [tx("b", "2026-02-10", -20), tx("a", "2025-11-30", -10)];
   65      expect(flow(list)).toEqual([
   66        month("2026-02", 0, 20),
   67        month("2026-01", 0, 0),
   68        month("2025-12", 0, 0),
   69        month("2025-11", 0, 10),
   70      ]);
   71    });
   72  
   73    it("includes a month with only ignored transactions in the range", () => {
   74      const list = [tx("a", "2026-03-01", -10), tx("t", "2026-05-01", -4000)];
   75      expect(flow(list, 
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
    8  
    9  export const CATEGORIES = [
   10    "income",
   11    "housing",
   12    "utilities",
   13    "insurance",
   14    "subscriptions",
   15    "groceries",
   16    "dining",
   17    "transport",
   18    "shopping",
   19    "health",
   20    "entertainment",
   21    "travel",
   22    "fees",
   23    "interest",
   24    "transfer",
   25    "card_payment",
   26    "loan_payment",
   27    "other",
   28  ] as const;
   29  
   30  export const categorySchema = z.enum(CATEGORIES);
   31  export type Category = z.infer<typeof categorySchema>;
   32  
   33  const id = z.string().min(1);
   34  /** A safe integer number of cents. */
   35  const cents = z.int();
   36  /** A real calendar date, YYYY-MM-DD. */
   37  const date = z.iso.date();
   38  
   39  export const accountSchema = z.strictObject({
   40    id,
   41    name: z.string().min(1),
   42    institution: z.string().min(1),
   43    type: z.enum(["checking", "savings", "credit", "loan"]),
   44    balanceCents: cents,
   45    creditLimitCents: cents.min(0).nullable(),
   46  });
   47  export type Account = z.infer<typeof accountSchema>;
   48  
   49  export const liabilitySchema = z.strictObject({
   50    accountId: id,
   51    /** 22.99 means 22.99%. */
   52    aprPercent: z.number().min(0).nullable(),
   53    minimumPaymentCents: cents.min(0).nullable(),
   54    nextPaymentDueDate: date.nullable(),
   55  });
   56  export type Liability = z.infer<typeof liabilitySchema>;
   57  
   58  export const transactionSchema = z.strictObject({
   59    id,
   60    accountId: id,
   61    date,
   62    amountCents: cents,
   63    /** Raw bank text. */
   64    description: z.string(),
   65    merchant: z.string().min(1).nullable(),
   66    pending: z.boolean(),
   67    /** The pending record this one replaced. */
   68    pendingTransactionId: id.nullable(),
   69  });
   70  export type Transaction = z.infer<typeof transactionSchema>;
   71  
   72  export const labelSchema = z.strictObject({
   73    category: categorySchema,
   74    setBy: z.enum(["user", "agent"]),
   75  });
   76  export type Label = z.infer<typeof labelSchema>;
   77  
   78  export const accountsSchema = z
   79    .array(accountSchema)
   80    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   81  
   82  export const liabilitiesSchema = z
   83    .array(liabilitySchema)
   84    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   85  
   86  /** Transaction id to label. */
   87  export const labelsSchema = z.record(id, labelSchema);
   88  
   89  /** Merchant to category. */
   90  export const rulesSchema = z.record(z.string().min(1), categorySchema);
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture of the types and the test cases. Let me implement both functions.

For `listMonths`:
- Given `earliest` and `latest` in "YYYY-MM" format
- Return all months from `latest` back to `earliest`, newest first
- Both inclusive

For `monthlyCashFlow`:
- Takes accounts, transactions, and labels
- Returns MonthlyCashFlow[] for each month from earliest to latest transaction date, newest first
- No transactions: return []
- Rules per transaction (month = first 7 chars of date):
  1. If labeled "transfer", "card_payment", or "loan_payment": ignored in sums (but month still counts)
  2. Negative amount: absolute value added to outCents
  3. Positive amount on "credit" or "loan" account: subtracted from outCents (can go negative)
  4. Any other positive amount: added to inCents
- Pending and unlabeled transactions count
- Use `Object.hasOwn(labels, transaction.id)` to check if a label exists
- netCents = inCents - outCents
- No value is ever -0

Let me implement these:

```ts
function listMonths(earliest: string, latest: string): string[] {
  const result: string[] = [];
  let [year, month] = latest.split("-").map(Number);
  const [earliestYear, earliestMonth] = earliest.split("-").map(Number);
  
  while (year > earliestYear || (year === earliestYear && month >= earliestMonth)) {
    result.push(`${year}-${String(month).padStart(2, "0")}`);
    month--;
    if (month < 1) {
      month = 12;
      year--;
    }
  }
  
  return result;
}
```

For `monthlyCashFlow`:
```ts
export function monthlyCashFlow(
  accounts: Account[],
  transactions: Transaction[],
  labels: Record<string, Label>,
): MonthlyCashFlow[] {
  if (transactions.length === 0) return [];
  
  // Build a set of account types for quick lookup
  const accountTypes = new Map<string, string>();
  for (const acc of accounts) {
    accountTypes.set(acc.id, acc.type);
  }
  
  // Determine the range of months
  const months = new Set<string>();
  for (const tx of transactions) {
    months.add(tx.date.slice(0, 7));
  }
  
  const monthList = listMonths(
    [...months].sort()[0],
    [...months].sort().at(-1)!,
  );
  
  // Initialize cash flow for each month
  const cashFlow = new Map<string, { inCents: number; outCents: number }>();
  for (const m of monthList) {
    cashFlow.set(m, { inCents: 0, outCents: 0 });
  }
  
  // Process each transaction
  const IGNORED_LABELS = new Set(["transfer", "card_payment", "loan_payment"]);
  
  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const cf = cashFlow.get(month)!;
    
    // Check if labeled with ignored category
    if (Object.hasOwn(labels, tx.id)) {
      const cat = labels[tx.id].category;
      if (IGNORED_LABELS.has(cat)) {
        continue;
      }
    }
    
    if (tx.amountCents < 0) {
      cf.outCents += Math.abs(tx.amountCents);
    } else if (tx.amountCents > 0) {
      const acctType = accountTypes.get(tx.accountId);
      if (acctType === "credit" || acctType === "loan") {
        cf.outCents -= tx.amountCents;
      } else {
        cf.inCents += tx.amountCents;
      }
    }
  }
  
  // Build result
  return monthList.map(m => {
    const cf = cashFlow.get(m)!;
    // Ensure no -0
    const inCents = cf.inCents || 0;
    const outCents = cf.outCents || 0;
    const netCents = inCents - outCents || 0;
    return { month: m, inCents, outCents, netCents };
  });
}
```

Wait, I need to handle the "-0" case properly. `0 || 0` would give 0, but `(-0) || 0` also gives 0 since -0 is falsy. Actually in JavaScript, -0 is falsy, so `x || 0` works. But let me be more explicit:

```ts
const inCents = cf.inCents === 0 ? 0 : cf.inCents;
```

Actually, `0 === 0` is true and `-0 === 0` is also true in JavaScript. So `cf.inCents === 0 ? 0 : cf.inCents` would work. But `cf.inCents || 0` also works because both 0 and -0 are falsy.

Let me verify with the test case:
```ts
it("never returns -0", () => {
  const list = [tx("a", "2026-03-01", -100, "card"), tx("b", "2026-03-02", 100, "card"), tx("c", "2026-03-03", -0)];
  const [only] = flow(list);
  for (const value of [only?.inCents, only?.outCents, only?.netCents]) expect(Object.is(value, 0)).toBe(true);
});
```

So for this test:
- tx "a": -100 on "card" (credit account) → outCents += 100, so outCents = 100
- tx "b": +100 on "card" (credit account) → outCents -= 100, so outCents = 0
- tx "c": -0 on "chk" → amountCents is 0, which is not < 0, not > 0, so it's ignored

So inCents = 0, outCents = 0, netCents = 0. All should be +0 (not -0).

With `0 || 0`, we get 0 which is +0. Good.

But wait, what if outCents ends up as -0? In JavaScript, `0 - 0 = 0` (positive zero). And `Math.abs(0) = 0`. So we should be fine.

Actually, let me think more carefully. The issue is that `0 - 0` in JavaScript gives `+0`, not `-0`. And `Math.abs(0)` gives `+0`. So we should be fine without any special handling.

But to be safe, let me use `|| 0` which will convert any -0 to +0.

Actually, I realize I should double-check: `-0 || 0` in JavaScript:
- `-0` is falsy
- So `-0 || 0` returns `0` (the second operand)
- And `0` is `+0`

So `|| 0` works to convert -0 to +0.

But actually, I realize there might be an issue. What if `cf.inCents` is legitimately 0? Then `0 || 0` returns `0` which is fine. And if `cf.outCents` is legitimately 0, same thing.

Hmm, but what about `cf.inCents - cf.outCents`? If both are 0, then `0 - 0 = +0`. And `+0 || 0` returns `0` which is `+0`. So that's fine.

Wait, I need to think about whether `outCents` can ever be -0. Let's see:
- `outCents` starts at 0
- We add `Math.abs(tx.amountCents)` which is always >= 0
- We subtract `tx.amountCents` which is > 0 for positive amounts

So `outCents` can go negative (e.g., 0 - 500 = -500), but can it be -0?

If `outCents` is 0 and we subtract 0... but we only subtract when `tx.amountCents > 0`, so we'd be subtracting a positive number. So `outCents` would become negative, not -0.

If `outCents` is negative, say -500, and we add `Math.abs(-500) = 500`, we get 0. That's +0.

So I think we're fine. But let me add the `|| 0` just to be safe.

Actually wait, there's another edge case. What if `inCents` is -0? `inCents` starts at 0 and

### Tool write_function

```
{"marker":"list-months","code":"/**\n * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are\n * \"YYYY-MM\" and earliest <= latest (plain string comparison).\n * listMonths(\"2025-11\", \"2026-02\") is [\"2026-02\", \"2026-01\", \"2025-12\", \"2025-11\"].\n * listMonths(\"2026-12\", \"2026-12\") is [\"2026-12\"].\n */\nfunction listMonths(earliest: string, latest: string): string[] {\n  const result: string[] = [];\n  let [year, month] = latest.split(\"-\").map(Number);\n  const [earliestYear, earliestMonth] = earliest.split(\"-\").map(Number);\n\n  while (year > earliestYear || (year === earliestYear && month >= earliestMonth)) {\n    result.push(`${year}-${String(month).padStart(2, \"0\")}`);\n    month--;\n    if (month < 1) {\n      month = 12;\n      year--;\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 22 lines between the list-months markers; still to write: monthly-cash-flow
```

## Turn 3 (tool_calls)

### Thinking

Good, now let me write the `monthlyCashFlow` function.

### Tool write_function

```
{"marker":"monthly-cash-flow","code":"/**\n * Money in and out for every calendar month from the earliest to the latest transaction date,\n * newest first, with zeros for months without activity. Pure: changes none of its inputs. The\n * transactions may be in any order. No transactions: [].\n * Rules, per transaction (its month is the first 7 characters of `date`):\n * 1. Labeled \"transfer\", \"card_payment\" or \"loan_payment\": ignored in the sums (its month still\n *    counts towards the range of months).\n * 2. Negative amount: its absolute value is added to outCents.\n * 3. Positive amount on an account whose type is \"credit\" or \"loan\" (a refund): subtracted from\n *    outCents, which can therefore be negative.\n * 4. Any other positive amount, including on an accountId not in `accounts`: added to inCents.\n * Pending and unlabeled transactions count. A transaction's label is labels[transaction.id] only\n * if Object.hasOwn(labels, transaction.id), so an id such as \"constructor\" is safe.\n * netCents = inCents - outCents. No value is ever -0.\n */\nexport function monthlyCashFlow(\n  accounts: Account[],\n  transactions: Transaction[],\n  labels: Record<string, Label>,\n): MonthlyCashFlow[] {\n  if (transactions.length === 0) return [];\n\n  const accountTypes = new Map<string, Account[\"type\"]>();\n  for (const acc of accounts) {\n    accountTypes.set(acc.id, acc.type);\n  }\n\n  const monthSet = new Set<string>();\n  for (const tx of transactions) {\n    monthSet.add(tx.date.slice(0, 7));\n  }\n\n  const sortedMonths = [...monthSet].sort();\n  const monthList = listMonths(sortedMonths[0], sortedMonths[sortedMonths.length - 1]);\n\n  const cashFlow = new Map<string, { inCents: number; outCents: number }>();\n  for (const m of monthList) {\n    cashFlow.set(m, { inCents: 0, outCents: 0 });\n  }\n\n  const ignoredLabels = new Set([\"transfer\", \"card_payment\", \"loan_payment\"]);\n\n  for (const tx of transactions) {\n    const month = tx.date.slice(0, 7);\n    const cf = cashFlow.get(month)!;\n\n    if (Object.hasOwn(labels, tx.id)) {\n      if (ignoredLabels.has(labels[tx.id].category)) {\n        continue;\n      }\n    }\n\n    if (tx.amountCents < 0) {\n      cf.outCents += Math.abs(tx.amountCents);\n    } else if (tx.amountCents > 0) {\n      const acctType = accountTypes.get(tx.accountId);\n      if (acctType === \"credit\" || acctType === \"loan\") {\n        cf.outCents -= tx.amountCents;\n      } else {\n        cf.inCents += tx.amountCents;\n      }\n    }\n  }\n\n  return monthList.map(m => {\n    const cf = cashFlow.get(m)!;\n    return {\n      month: m,\n      inCents: cf.inCents || 0,\n      outCents: cf.outCents || 0,\n      netCents: (cf.inCents || 0) - (cf.outCents || 0),\n    };\n  });\n}"}
```

→

```
OK: wrote 74 lines between the monthly-cash-flow markers; all functions written
```

## Stopped: every marker written
