# implement plans-shared

target: packages/shared/src/plans.ts
markers: spent-by-category

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the current structure and imports, then look at the related files for context.

### Tool read_file

```
{"path":"packages/shared/src/plans.ts"}
```

→

```
    1  // Budgets and goals math. Types only from schemas, so the web bundle has no zod.
    2  import { flowOf } from "./cash-flow.ts";
    3  import type { DataSet } from "./reports.ts";
    4  
    5  /** The most goal names, approved and suggested together. */
    6  export const MAX_GOALS = 20;
    7  
    8  // FACTORY:BEGIN spent-by-category
    9  /**
   10   * What was spent per category in one calendar month ("YYYY-MM", the first 7 characters of a
   11   * transaction's date): the sum of flowOf(account type, amountCents, category).outCents over that
   12   * month's transactions, by category. The category is data.labels[tx.id].category only if
   13   * Object.hasOwn(data.labels, tx.id) (so an id such as "constructor" is safe); the account type is
   14   * that of the account with tx.accountId, undefined if there is none. Skipped: unlabeled
   15   * transactions, and those whose outCents is 0 (so transfers and money in add no entry). Refunds
   16   * can make a sum negative. A sum is never -0 (it can be 0 when a refund cancels a purchase).
   17   * `month` null gives an empty map. Changes none of its input. Never throws.
   18   */
   19  export function spentByCategory(data: DataSet, month: string | null): Map<string, number> {
   20    throw new Error("not implemented");
   21  }
   22  // FACTORY:END spent-by-category
```

### Tool read_file

```
{"path":"packages/shared/src/plans.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { MAX_GOALS, spentByCategory } from "./plans.ts";
    3  import type { DataSet } from "./reports.ts";
    4  import type { Category, Transaction } from "./schemas.ts";
    5  
    6  const tx = (id: string, amountCents: number, accountId = "chk", date = "2026-12-05"): Transaction => ({
    7    id, accountId, date, amountCents, description: id, merchant: null, pending: false, pendingTransactionId: null,
    8  });
    9  const account = (id: string, type: "checking" | "credit") => ({
   10    id, name: id, institution: "B", type, balanceCents: 0, creditLimitCents: null,
   11  });
   12  
   13  function data(rows: [Transaction, Category | null][]): DataSet {
   14    return {
   15      accounts: [account("chk", "checking"), account("card", "credit")],
   16      transactions: rows.map(([t]) => t),
   17      labels: Object.fromEntries(
   18        rows.filter(([, c]) => c !== null).map(([t, c]) => [t.id, { category: c!, setBy: "user" as const }]),
   19      ),
   20    };
   21  }
   22  
   23  describe("spentByCategory", () => {
   24    it("sums the month's money out per category, with refunds, skipping the rest", () => {
   25      const spent = spentByCategory(data([
   26        [tx("a", -1000), "dining"],
   27        [tx("b", -500, "card"), "dining"],
   28        [tx("c", 200, "card"), "dining"],
   29        [tx("d", -100), "travel"],
   30        [tx("e", 400, "card"), "travel"],
   31        [tx("f", -900), null],
   32        [tx("constructor", -900), null],
   33        [tx("g", -700), "transfer"],
   34        [tx("h", 700), "income"],
   35        [tx("i", -50, "chk", "2026-11-30"), "dining"],
   36        [tx("j", -25), "constructor"],
   37        [tx("k", -300), "fees"],
   38        [tx("l", 300, "card"), "fees"],
   39        [tx("m", 0), "health"],
   40      ]), "2026-12");
   41      expect([...spent].sort()).toEqual([["constructor", 25], ["dining", 1300], ["fees", 0], ["travel", -300]]);
   42      expect(Object.is(spent.get("fees"), 0)).toBe(true);
   43      expect(MAX_GOALS).toBe(20);
   44    });
   45  
   46    it("gives an empty map for null or a month without transactions", () => {
   47      const set = data([[tx("a", -1000), "dining"]]);
   48      expect(spentByCategory(set, null).size).toBe(0);
   49      expect(spentByCategory(set, "2026-10").size).toBe(0);
   50    });
   51  });
```

## Turn 2 (tool_calls)

### Thinking

Let me understand the requirements:

1. `spentByCategory(data, month)` - returns a Map of category -> sum of outCents for transactions in that month
2. The category comes from `data.labels[tx.id].category` only if `Object.hasOwn(data.labels, tx.id)`
3. Account type is from `data.accounts.find(a => a.id === tx.accountId)?.type`
4. Skipped: unlabeled transactions, and those with outCents === 0
5. Refunds can make sums negative
6. A sum is never -0 (it can be 0)
7. `month` null gives empty map
8. Never throws

Let me look at the test to understand the expected behavior:
- tx("a", -1000) with "dining" -> outCents from flowOf would give 1000
- tx("b", -500, "card") with "dining" -> outCents from flowOf would give 500
- tx("c", 200, "card") with "dining" -> this is money in, so outCents would be 0, skipped
- tx("d", -100) with "travel" -> outCents 100
- tx("e", 400, "card") with "travel" -> money in, outCents 0, skipped
- tx("f", -900) with null -> unlabeled, skipped
- tx("constructor", -900) with null -> unlabeled, skipped
- tx("g", -700) with "transfer" -> outCents 700... wait, but "transfer" is not in the expected output
- tx("h", 700) with "income" -> money in, outCents 0, skipped
- tx("i", -50, "chk", "2026-11-30") with "dining" -> different month, skipped
- tx("j", -25) with "constructor" -> Wait, "constructor" is a property name on objects. The doc comment says "so an id such as 'constructor' is safe". Let me re-read...

Actually, looking more carefully:
- tx("j", -25) with "constructor" -> This transaction has id "j" and category "constructor". The label is `data.labels["j"]` which has `{ category: "constructor" }`. So the category is "constructor".

Wait, let me re-read the test data:
```
[tx("j", -25), "constructor"],
```

So transaction "j" has amount -25 and category "constructor". The expected output has `["constructor", 25]`.

Now let me trace through:
- tx("a", -1000) with "dining" -> flowOf(account type, -1000, "dining").outCents = 1000
- tx("b", -500, "card") with "dining" -> flowOf("credit", -500, "dining").outCents = 500
- tx("c", 200, "card") with "dining" -> flowOf("credit", 200, "dining").outCents = 0 (money in), skipped
- tx("d", -100) with "travel" -> flowOf("checking", -100, "travel").outCents = 100
- tx("e", 400, "card") with "travel" -> flowOf("credit", 400, "travel").outCents = 0, skipped
- tx("f", -900) with null -> unlabeled, skipped
- tx("constructor", -900) with null -> unlabeled, skipped (the label key is "constructor" which is a built-in property name, but we use Object.hasOwn which handles this correctly)
- tx("g", -700) with "transfer" -> Wait, this should have outCents = 700 and category "transfer"... but it's not in the expected output!

Let me re-check the expected output: `[["constructor", 25], ["dining", 1300], ["fees", 0], ["travel", -300]]`

So "transfer" is NOT in the output. Let me think about why...

Oh wait, I need to look at flowOf more carefully. Let me read the cash-flow.ts file to understand what outCents means.

Actually, looking at the test more carefully:
- tx("g", -700) with "transfer" - this has amount -700, which is money out. The account is "chk" (checking). The category is "transfer".

But "transfer" is not in the expected output. Hmm.

Wait, let me re-read: `tx("g", -700), "transfer"` - so the transaction has id "g", amount -700, default account "chk", and category "transfer".

But the expected output doesn't include "transfer". Let me look at flowOf to understand...

Actually, I think I need to read the cash-flow.ts file to understand what flowOf does.

### Tool read_file

```
{"path":"packages/shared/src/cash-flow.ts"}
```

→

```
    1  // Money in and out per calendar month. Types only from schemas, so the web bundle has no zod.
    2  import type { Account, Category, Label, Transaction } from "./schemas.ts";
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
   13  /**
   14   * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are
   15   * "YYYY-MM" and earliest <= latest (plain string comparison).
   16   * listMonths("2025-11", "2026-02") is ["2026-02", "2026-01", "2025-12", "2025-11"].
   17   * listMonths("2026-12", "2026-12") is ["2026-12"].
   18   */
   19  function listMonths(earliest: string, latest: string): string[] {
   20    const result: string[] = [];
   21    let year = Number(latest.slice(0, 4));
   22    let month = Number(latest.slice(5, 7));
   23    const earliestYear = Number(earliest.slice(0, 4));
   24    const earliestMonth = Number(earliest.slice(5, 7));
   25  
   26    while (year > earliestYear || (year === earliestYear && month >= earliestMonth)) {
   27      result.push(`${year}-${String(month).padStart(2, "0")}`);
   28      month--;
   29      if (month < 1) {
   30        month = 12;
   31        year--;
   32      }
   33    }
   34  
   35    return result;
   36  }
   37  
   38  /**
   39   * One transaction's contribution to money in and money out, in cents. `accountType` is the type
   40   * of its account (undefined if the account is unknown); `category` is its label or null.
   41   * Cases, in order:
   42   * - category "transfer", "card_payment" or "loan_payment", or amountCents 0 (or -0):
   43   *   { inCents: 0, outCents: 0 }.
   44   * - negative amount: { inCents: 0, outCents: -amountCents }.
   45   * - positive amount on a "credit" or "loan" account (a refund): { inCents: 0, outCents: -amountCents }.
   46   * - any other positive amount: { inCents: amountCents, outCents: 0 }.
   47   * No value is ever -0.
   48   */
   49  export function flowOf(
   50    accountType: Account["type"] | undefined,
   51    amountCents: number,
   52    category: Category | null,
   53  ): { inCents: number; outCents: number } {
   54    if (amountCents === 0) return { inCents: 0, outCents: 0 };
   55  
   56    if (
   57      category === "transfer" ||
   58      category === "card_payment" ||
   59      category === "loan_payment"
   60    ) {
   61      return { inCents: 0, outCents: 0 };
   62    }
   63  
   64    if (amountCents < 0) {
   65      return { inCents: 0, outCents: -amountCents };
   66    }
   67  
   68    if (accountType === "credit" || accountType === "loan") {
   69      return { inCents: 0, outCents: -amountCents };
   70    }
   71  
   72    return { inCents: amountCents, outCents: 0 };
   73  }
   74  
   75  /**
   76   * Money in and out for every calendar month from the earliest to the latest transaction date,
   77   * newest first, with zeros for months without activity. Pure: changes none of its inputs. The
   78   * transactions may be in any order. No transactions: [].
   79   * Rules, per transaction (its month is the first 7 characters of `date`):
   80   * 1. Labeled "transfer", "card_payment" or "loan_payment": ignored in the sums (its month still
   81   *    counts towards the range of months).
   82   * 2. Negative amount: its absolute value is added to outCents.
   83   * 3. Positive amount on an account whose type is "credit" or "loan" (a refund): subtracted from
   84   *    outCents, which can therefore be negative.
   85   * 4. Any other positive amount, including on an accountId not in `accounts`: added to inCents.
   86   * Pending and unlabeled transactions count. A transaction's label is labels[transaction.id] only
   87   * if Object.hasOwn(labels, transaction.id), so an id such as "constructor" is safe.
   88   *
```

### Tool read_file

```
{"path":"packages/shared/src/reports.ts"}
```

→

```
    1  // The finished numbers behind the read tools. Pure functions; no zod at run time.
    2  // Every money value is a string from formatCents, summed in integer cents first. Text from banks
    3  // and merchants is cleaned with cleanBankText and appears only inside an `untrusted` object.
    4  import type { CashFlowInput, CategoriesInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
    5  import { cleanBankText } from "./bank-text.ts";
    6  import { CATEGORIES } from "./categories.ts";
    7  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    8  import { cleanMerchant, merchantChoices, type LabelSources } from "./labels.ts";
    9  import { formatCents } from "./money.ts";
   10  import type { Account, Category, Label, Transaction } from "./schemas.ts";
   11  
   12  export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
   13  
   14  /** An input that is well formed but names something that doesn't exist. */
   15  export class ReportInputError extends Error {
   16    override name = "ReportInputError";
   17  }
   18  
   19  export type Totals = { in: string; out: string; net: string };
   20  
   21  export type AccountsReport = {
   22    totals: { cash: string; owed: string; net: string };
   23    transactionDates: { from: string; to: string } | null;
   24    accounts: {
   25      id: string;
   26      type: Account["type"];
   27      balance: string;
   28      creditLimit: string | null;
   29      untrusted: { name: string; institution: string };
   30    }[];
   31  };
   32  
   33  export type TransactionRow = {
   34    id: string;
   35    date: string;
   36    accountId: string;
   37    amount: string;
   38    category: Category | null;
   39    pending: boolean;
   40    untrusted: { merchant: string | null; description: string };
   41  };
   42  
   43  export type TransactionsReport = {
   44    total: number;
   45    totals: Totals;
   46    nextOffset: number | null;
   47    transactions: TransactionRow[];
   48  };
   49  
   50  export type CashFlowReport = {
   51    totals: Totals;
   52    earlierMonths: number;
   53    months: ({ month: string } & Totals)[];
   54  };
   55  
   56  /** A group has `category` or `untrusted`, never both. */
   57  export type Group = {
   58    category?: Category | null;
   59    untrusted?: { merchant: string | null };
   60    amount: string;
   61    share: string | null;
   62    count: number;
   63  };
   64  
   65  export type Side = { groups: Group[]; rest: { groups: number; count: number; amount: string } | null };
   66  
   67  export type MoneyFlowReport = {
   68    period: { from: string; to: string } | null;
   69    totals: Totals;
   70    comesFrom: Side;
   71    goesTo: Side;
   72  };
   73  
   74  /** One month's spending by category. `total` and each amount are formatCents strings. */
   75  export type MonthlySpending = { month: string; total: string; groups: Group[] };
   76  
   77  export type CategoriesReport = {
   78    builtIn: Category[];
   79    /** The categories the user created. */
   80    yours: Category[];
   81    totalMerchants: number;
   82    merchants: {
   83      use: Category | null;
   84      conflicting: boolean;
   85      rule: Category | null;
   86      yourChoices: { category: Category; count: number }[];
   87      untrusted: { merchant: string };
   88    }[];
   89  };
   90  
   91  /** The most merchants one reply lists. */
   92  const MAX_CHOICE_MERCHANTS = 200;
   93  
   94  /** One group before formatting: its name (a category or cleaned merchant), sum and size. */
   95  export type GroupSum = { name: string | null; cents: number; count: number };
   96  
   97  /**
   98   * The category of labels[id] if Object.hasOwn(labels, id), else null. So an id such as
   99   * "constructor" is safe.
  100   */
  101  function labelOf(labels: Record<string, Label>, id: string): Category | null {
  102   
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the full picture. Let me trace through the test to verify my understanding:

The test creates transactions and expects:
```
[["constructor", 25], ["dining", 1300], ["fees", 0], ["travel", -300]]
```

Let me trace through each transaction with month "2026-12":

1. tx("a", -1000) with "dining" -> account "chk" (checking), category "dining"
   - flowOf("checking", -1000, "dining") -> amountCents < 0 -> { inCents: 0, outCents: 1000 }
   - outCents = 1000, category "dining" -> dining += 1000

2. tx("b", -500, "card") with "dining" -> account "card" (credit), category "dining"
   - flowOf("credit", -500, "dining") -> amountCents < 0 -> { inCents: 0, outCents: 500 }
   - outCents = 500, category "dining" -> dining += 500

3. tx("c", 200, "card") with "dining" -> account "card" (credit), category "dining"
   - flowOf("credit", 200, "dining") -> amountCents > 0, accountType === "credit" -> { inCents: 0, outCents: -200 }
   - outCents = -200, category "dining" -> dining += -200

4. tx("d", -100) with "travel" -> account "chk" (checking), category "travel"
   - flowOf("checking", -100, "travel") -> amountCents < 0 -> { inCents: 0, outCents: 100 }
   - outCents = 100, category "travel" -> travel += 100

5. tx("e", 400, "card") with "travel" -> account "card" (credit), category "travel"
   - flowOf("credit", 400, "travel") -> amountCents > 0, accountType === "credit" -> { inCents: 0, outCents: -400 }
   - outCents = -400, category "travel" -> travel += -400

6. tx("f", -900) with null -> unlabeled, SKIP

7. tx("constructor", -900) with null -> unlabeled, SKIP

8. tx("g", -700) with "transfer" -> account "chk" (checking), category "transfer"
   - flowOf("checking", -700, "transfer") -> category === "transfer" -> { inCents: 0, outCents: 0 }
   - outCents = 0, SKIP (outCents is 0)

9. tx("h", 700) with "income" -> account "chk" (checking), category "income"
   - flowOf("checking", 700, "income") -> amountCents > 0, accountType !== "credit"/"loan" -> { inCents: 700, outCents: 0 }
   - outCents = 0, SKIP

10. tx("i", -50, "chk", "2026-11-30") with "dining" -> month "2026-11", SKIP (not "2026-12")

11. tx("j", -25) with "constructor" -> account "chk" (checking), category "constructor"
    - flowOf("checking", -25, "constructor") -> amountCents < 0 -> { inCents: 0, outCents: 25 }
    - outCents = 25, category "constructor" -> constructor += 25

12. tx("k", -300) with "fees" -> account "chk" (checking), category "fees"
    - flowOf("checking", -300, "fees") -> amountCents < 0 -> { inCents: 0, outCents: 300 }
    - outCents = 300, category "fees" -> fees += 300

13. tx("l", 300, "card") with "fees" -> account "card" (credit), category "fees"
    - flowOf("credit", 300, "fees") -> amountCents > 0, accountType === "credit" -> { inCents: 0, outCents: -300 }
    - outCents = -300, category "fees" -> fees += -300

14. tx("m", 0) with "health" -> account "chk" (checking), category "health"
    - flowOf("checking", 0, "health") -> amountCents === 0 -> { inCents: 0, outCents: 0 }
    - outCents = 0, SKIP (outCents is 0)

So the sums are:
- dining: 1000 + 500 + (-200) = 1300
- travel: 100 + (-400) = -300
- constructor: 25
- fees: 300 + (-300) = 0

Expected: `[["constructor", 25], ["dining", 1300], ["fees", 0], ["travel", -300]]`

That matches!

Now I need to implement `spentByCategory`:

1. If month is null, return empty Map
2. For each transaction:
   - Check if its month (first 7 chars of date) matches the given month
   - Get the category using Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null
   - If category is null (unlabeled), skip
   - Get the account type from data.accounts.find(a => a.id === tx.accountId)?.type
   - Get flowOf(accountType, tx.amountCents, category).outCents
   - If outCents is 0, skip
   - Otherwise, add outCents to the map for that category
3. Ensure no -0 values (use `value || 0` or `Object.is(value, -0) ? 0 : value`)

Wait, the doc comment says "A sum is never -0 (it can be 0 when a refund cancels a purchase)". So I need to ensure that if the sum is -0, it becomes 0.

Let me also note that the function should "never throw".

Let me write the implementation:

```ts
export function spentByCategory(data: DataSet, month: string | null): Map<string, number> {
  if (month === null) return new Map();

  const result = new Map<string, number>();

  for (const tx of data.transactions) {
    if (tx.date.slice(0, 7) !== month) continue;

    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;
    if (category === null) continue;

    const accountType = data.accounts.find(a => a.id === tx.accountId)?.type;
    const flow = flowOf(accountType, tx.amountCents, category);

    if (flow.outCents === 0) continue;

    const current = result.get(category) ?? 0;
    result.set(category, current + flow.outCents);
  }

  // Ensure no -0 values
  for (const [key, value] of result) {
    if (Object.is(value, -0)) {
      result.set(key, 0);
    }
  }

  return result;
}
```

Wait, I need to double-check: the doc says "the sum of flowOf(account type, amountCents, category).outCents over that month's transactions, by category". So we're summing outCents, not just counting.

Also, I need to handle the -0 case. If the sum is -0, it should be 0. Using `Object.is(value, -0)` is the correct way to check for -0.

Actually, let me simplify the -0 handling. Since I'm adding values, if the result is -0, I can just do `value || 0` but that would also convert 0 to 0 (which is fine) and -0 to 0. But wait, `0 || 0` is `0`, and `-0 || 0` is `0` because `-0` is falsy. So `value || 0` would work for both 0 and -0.

But actually

### Tool write_function

```
{"marker":"spent-by-category","code":"// FACTORY:BEGIN spent-by-category\n/**\n * What was spent per category in one calendar month (\"YYYY-MM\", the first 7 characters of a\n * transaction's date): the sum of flowOf(account type, amountCents, category).outCents over that\n * month's transactions, by category. The category is data.labels[tx.id].category only if\n * Object.hasOwn(data.labels, tx.id) (so an id such as \"constructor\" is safe); the account type is\n * that of the account with tx.accountId, undefined if there is none. Skipped: unlabeled\n * transactions, and those whose outCents is 0 (so transfers and money in add no entry). Refunds\n * can make a sum negative. A sum is never -0 (it can be 0 when a refund cancels a purchase).\n * `month` null gives an empty map. Changes none of its input. Never throws.\n */\nexport function spentByCategory(data: DataSet, month: string | null): Map<string, number> {\n  if (month === null) return new Map();\n\n  const result = new Map<string, number>();\n\n  for (const tx of data.transactions) {\n    if (tx.date.slice(0, 7) !== month) continue;\n\n    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;\n    if (category === null) continue;\n\n    const accountType = data.accounts.find((a) => a.id === tx.accountId)?.type;\n    const flow = flowOf(accountType, tx.amountCents, category);\n\n    if (flow.outCents === 0) continue;\n\n    const current = result.get(category) ?? 0;\n    result.set(category, current + flow.outCents);\n  }\n\n  for (const [key, value] of result) {\n    if (Object.is(value, -0)) {\n      result.set(key, 0);\n    }\n  }\n\n  return result;\n}\n// FACTORY:END spent-by-category"}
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
{"marker":"spent-by-category","code":"/**\n * What was spent per category in one calendar month (\"YYYY-MM\", the first 7 characters of a\n * transaction's date): the sum of flowOf(account type, amountCents, category).outCents over that\n * month's transactions, by category. The category is data.labels[tx.id].category only if\n * Object.hasOwn(data.labels, tx.id) (so an id such as \"constructor\" is safe); the account type is\n * that of the account with tx.accountId, undefined if there is none. Skipped: unlabeled\n * transactions, and those whose outCents is 0 (so transfers and money in add no entry). Refunds\n * can make a sum negative. A sum is never -0 (it can be 0 when a refund cancels a purchase).\n * `month` null gives an empty map. Changes none of its input. Never throws.\n */\nexport function spentByCategory(data: DataSet, month: string | null): Map<string, number> {\n  if (month === null) return new Map();\n\n  const result = new Map<string, number>();\n\n  for (const tx of data.transactions) {\n    if (tx.date.slice(0, 7) !== month) continue;\n\n    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;\n    if (category === null) continue;\n\n    const accountType = data.accounts.find((a) => a.id === tx.accountId)?.type;\n    const flow = flowOf(accountType, tx.amountCents, category);\n\n    if (flow.outCents === 0) continue;\n\n    const current = result.get(category) ?? 0;\n    result.set(category, current + flow.outCents);\n  }\n\n  for (const [key, value] of result) {\n    if (Object.is(value, -0)) {\n      result.set(key, 0);\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 38 lines between the spent-by-category markers; all functions written
```

## Stopped: every marker written
