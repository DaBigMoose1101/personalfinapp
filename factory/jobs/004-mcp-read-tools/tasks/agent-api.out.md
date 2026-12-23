# implement agent-api

target: packages/server/src/agent-api.ts
markers: parse-query, read-agent-report

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, types, and constants.

### Tool read_file

```
{"path":"packages/server/src/agent-api.ts"}
```

→

```
    1  // The reports behind /api/agent/<name>. Read-only.
    2  import { accountsInput, cashFlowInput, moneyFlowInput, transactionsInput } from "@finapp/shared/agent-inputs";
    3  import {
    4    accountsReport,
    5    cashFlowReport,
    6    moneyFlowReport,
    7    ReportInputError,
    8    transactionsReport,
    9  } from "@finapp/shared/reports";
   10  import { readDataSet } from "./overview.ts";
   11  
   12  export type AgentReply = { status: 200 | 400 | 404; body: string };
   13  
   14  /** Query keys whose values are numbers. */
   15  const NUMBER_KEYS = new Set(["limit", "offset", "months"]);
   16  
   17  // FACTORY:BEGIN parse-query
   18  /**
   19   * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
   20   * if any key appears more than once. The value of a key in NUMBER_KEYS becomes a number only if
   21   * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
   22   * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
   23   */
   24  function parseQuery(query: string): Record<string, unknown> | null {
   25    throw new Error("not implemented");
   26  }
   27  // FACTORY:END parse-query
   28  
   29  // FACTORY:BEGIN read-agent-report
   30  /**
   31   * Answers one agent request. `name` is "accounts", "transactions", "cash-flow" or "money-flow"
   32   * (schemas accountsInput, transactionsInput, cashFlowInput, moneyFlowInput; reports
   33   * accountsReport, transactionsReport, cashFlowReport, moneyFlowReport). `query` is the request
   34   * text after the first "?", or "". Cases, in order:
   35   * - any other name (including "constructor"): 404 "Not found";
   36   * - parseQuery(query) is null: 400 "Invalid input";
   37   * - the schema's safeParse fails: 400 "Invalid input: <path of the first issue joined with '.'>",
   38   *   or "Invalid input" if that path is empty. Never include a value, an unknown key or the zod
   39   *   message;
   40   * - only now read the data with readDataSet(dir);
   41   * - the report throws ReportInputError: 400 with that error's message;
   42   * - success: 200, JSON.stringify of the report.
   43   * Storage errors (DataFileError and others) are not caught; they pass through.
   44   */
   45  export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
   46    throw new Error("not implemented");
   47  }
   48  // FACTORY:END read-agent-report
```

### Tool read_file

```
{"path":"packages/shared/src/agent-inputs.ts"}
```

→

```
    1  // The inputs of the read tools, checked by both the MCP server and the local server.
    2  import { z } from "zod";
    3  import { CATEGORIES } from "./schemas.ts";
    4  
    5  const date = z.iso.date();
    6  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
    7  
    8  const fromNotAfterTo = (value: { from?: string; to?: string }) =>
    9    value.from === undefined || value.to === undefined || value.from <= value.to;
   10  const FROM_AFTER_TO = { path: ["from"], message: "from must not be later than to" };
   11  
   12  export const accountsInput = z.strictObject({});
   13  
   14  export const transactionsInput = z
   15    .strictObject({
   16      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   17      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   18      accountId: z.string().min(1).max(200).optional().describe("An account id from get_accounts"),
   19      category: z.enum([...CATEGORIES, "unlabeled"]).optional(),
   20      search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
   21      limit: z.int().min(1).max(100).default(25),
   22      offset: z.int().min(0).max(1_000_000).default(0),
   23    })
   24    .refine(fromNotAfterTo, FROM_AFTER_TO);
   25  
   26  export const cashFlowInput = z.strictObject({
   27    toMonth: month.optional().describe("Newest month to include, YYYY-MM"),
   28    months: z.int().min(1).max(36).default(12),
   29  });
   30  
   31  export const moneyFlowInput = z
   32    .strictObject({
   33      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   34      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   35      groupBy: z.enum(["category", "merchant"]).default("category").describe("How to group money going out"),
   36      limit: z.int().min(1).max(100).default(20).describe("Most groups to list on each side"),
   37    })
   38    .refine(fromNotAfterTo, FROM_AFTER_TO);
   39  
   40  export type TransactionsInput = z.output<typeof transactionsInput>;
   41  export type CashFlowInput = z.output<typeof cashFlowInput>;
   42  export type MoneyFlowInput = z.output<typeof moneyFlowInput>;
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
    4  import type { CashFlowInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
    5  import { cleanBankText } from "./bank-text.ts";
    6  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    7  import { formatCents } from "./money.ts";
    8  import type { Account, Category, Label, Transaction } from "./schemas.ts";
    9  
   10  export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
   11  
   12  /** An input that is well formed but names something that doesn't exist. */
   13  export class ReportInputError extends Error {
   14    override name = "ReportInputError";
   15  }
   16  
   17  export type Totals = { in: string; out: string; net: string };
   18  
   19  export type AccountsReport = {
   20    totals: { cash: string; owed: string; net: string };
   21    transactionDates: { from: string; to: string } | null;
   22    accounts: {
   23      id: string;
   24      type: Account["type"];
   25      balance: string;
   26      creditLimit: string | null;
   27      untrusted: { name: string; institution: string };
   28    }[];
   29  };
   30  
   31  export type TransactionRow = {
   32    id: string;
   33    date: string;
   34    accountId: string;
   35    amount: string;
   36    category: Category | null;
   37    pending: boolean;
   38    untrusted: { merchant: string | null; description: string };
   39  };
   40  
   41  export type TransactionsReport = {
   42    total: number;
   43    totals: Totals;
   44    nextOffset: number | null;
   45    transactions: TransactionRow[];
   46  };
   47  
   48  export type CashFlowReport = {
   49    totals: Totals;
   50    earlierMonths: number;
   51    months: ({ month: string } & Totals)[];
   52  };
   53  
   54  /** A group has `category` or `untrusted`, never both. */
   55  export type Group = {
   56    category?: Category | null;
   57    untrusted?: { merchant: string | null };
   58    amount: string;
   59    share: string | null;
   60    count: number;
   61  };
   62  
   63  export type Side = { groups: Group[]; rest: { groups: number; count: number; amount: string } | null };
   64  
   65  export type MoneyFlowReport = {
   66    period: { from: string; to: string } | null;
   67    totals: Totals;
   68    comesFrom: Side;
   69    goesTo: Side;
   70  };
   71  
   72  /** One group before formatting: its name (a category or cleaned merchant), sum and size. */
   73  export type GroupSum = { name: string | null; cents: number; count: number };
   74  
   75  // FACTORY:BEGIN label-of
   76  /**
   77   * The category of labels[id] if Object.hasOwn(labels, id), else null. So an id such as
   78   * "constructor" is safe.
   79   */
   80  function labelOf(labels: Record<string, Label>, id: string): Category | null {
   81    return Object.hasOwn(labels, id) ? labels[id]!.category : null;
   82  }
   83  // FACTORY:END label-of
   84  
   85  // FACTORY:BEGIN clean-merchant
   86  /** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
   87  function cleanMerchant(merchant: string | null): string | null {
   88    if (merchant === null) return null;
   89    const cleaned = cleanBankText(merchant);
   90    return cleaned === "" ? null : cleaned;
   91  }
   92  // FACTORY:END clean-merchant
   93  
   94  // FACTORY:BEGIN format-totals
   95  /** { in, out, net } as formatCents strings, where net is inCents - outCents. */
   96  function formatTotals(inCents: number, outCents: number): Totals {
   97    return {
   98      in: formatCents(inCents),
   99      out: formatCents(outCents),
  100      net: formatCents(inCents - outCents)
```

## Turn 2 (tool_calls)

### Thinking

Let me also read the test file to understand what behavior is expected.

### Tool read_file

```
{"path":"packages/server/src/agent-api.test.ts"}
```

→

```
    1  import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
    2  import { tmpdir } from "node:os";
    3  import { join } from "node:path";
    4  import type { Account, Transaction } from "@finapp/shared/schemas";
    5  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    6  import { readAgentReport } from "./agent-api.ts";
    7  import { readDataSet } from "./overview.ts";
    8  import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, writeDataFile, writeTransactions } from "./storage.ts";
    9  
   10  const ACCOUNT: Account = {
   11    id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null,
   12  };
   13  const tx = (id: string, date: string): Transaction => ({
   14    id, accountId: "a1", date, amountCents: -100, description: id, merchant: null, pending: false, pendingTransactionId: null,
   15  });
   16  
   17  let dir: string;
   18  
   19  beforeEach(async () => {
   20    dir = await mkdtemp(join(tmpdir(), "finapp-agent-api-"));
   21  });
   22  
   23  afterEach(async () => {
   24    await rm(dir, { recursive: true, force: true });
   25  });
   26  
   27  async function seed() {
   28    await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
   29    await writeTransactions(dir, "2026-02", [tx("c", "2026-02-09"), tx("b", "2026-02-01")]);
   30    await writeTransactions(dir, "2026-01", [tx("a", "2026-01-01")]);
   31    await writeDataFile(dir, LABELS_FILE, { a: { category: "dining", setBy: "user" } });
   32  }
   33  
   34  const json = async (name: string, query = "") => {
   35    const reply = await readAgentReport(dir, name, query);
   36    expect(reply.status).toBe(200);
   37    return JSON.parse(reply.body);
   38  };
   39  
   40  describe("readDataSet", () => {
   41    it("reads accounts, labels and every month, oldest month first, in file order", async () => {
   42      await seed();
   43      const data = await readDataSet(dir);
   44      expect(data.accounts).toEqual([ACCOUNT]);
   45      expect(data.labels).toEqual({ a: { category: "dining", setBy: "user" } });
   46      expect(data.transactions.map((t) => t.id)).toEqual(["a", "c", "b"]);
   47    });
   48  
   49    it("gives empty values for a missing directory and creates nothing", async () => {
   50      expect(await readDataSet(join(dir, "sample"))).toEqual({ accounts: [], transactions: [], labels: {} });
   51      expect(await readdir(dir)).toEqual([]);
   52    });
   53  });
   54  
   55  describe("readAgentReport", () => {
   56    it("replies with each of the four reports", async () => {
   57      await seed();
   58      expect((await json("accounts")).totals.cash).toBe("$5.00");
   59      expect((await json("transactions")).total).toBe(3);
   60      expect((await json("cash-flow")).months.map((m: { month: string }) => m.month)).toEqual(["2026-02", "2026-01"]);
   61      expect((await json("money-flow")).totals.out).toBe("$3.00");
   62    });
   63  
   64    it("applies the query, turning limit, offset and months into numbers", async () => {
   65      await seed();
   66      const page = await json("transactions", "limit=1&offset=1&accountId=a1");
   67      expect(page.transactions.map((t: { id: string }) => t.id)).toEqual(["b"]);
   68      expect(page.nextOffset).toBe(2);
   69      expect((await json("cash-flow", "months=1&toMonth=2026-01")).months).toHaveLength(1);
   70      expect((await json("money-flow", "groupBy=merchant&limit=5")).goesTo.groups[0].untrusted).toEqual({ merchant: null });
   71    });
   72  
   73    it("decodes the query and keeps numeric-looking text as text", async () => {
   74      await writeTransactions(dir, "2026-02", [{ ...tx("x", "2026-02-01"), accountId: "a1", description: "A&B 42" }]);
   75      await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
   76      expect((await json("transactions", "search=a%26b+42")).total).toBe(1);
   77      expect((await json("transactions", 
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture of what's needed. Let me implement both functions.

For `parseQuery`:
- Parse with URLSearchParams
- Return null if any key appears more than once
- For keys in NUMBER_KEYS, convert to number only if matches /^\d{1,7}$/
- Build with Object.fromEntries
- "" gives {}
- Never throws

For `readAgentReport`:
- Check name is one of the four valid names
- parseQuery(query) - if null, return 400 "Invalid input"
- Validate with schema's safeParse - if fails, return 400 with error path
- Read data with readDataSet(dir)
- Call the appropriate report function
- Handle ReportInputError
- Return 200 with JSON.stringify

Let me implement these.

### Tool write_function

```
{"marker":"parse-query","code":"// FACTORY:BEGIN parse-query\n/**\n * Turns a query string (without \"?\") into an object, parsed with URLSearchParams. Returns null\n * if any key appears more than once. The value of a key in NUMBER_KEYS becomes a number only if\n * it matches /^\\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object\n * with Object.fromEntries, so that no key is treated specially. \"\" gives {}. Never throws.\n */\nfunction parseQuery(query: string): Record<string, unknown> | null {\n  const params = new URLSearchParams(query);\n  const entries: [string, string][] = [];\n\n  for (const [key, value] of params.entries()) {\n    entries.push([key, value]);\n  }\n\n  // Check for duplicate keys\n  const keyCount = new Map<string, number>();\n  for (const [key] of entries) {\n    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);\n  }\n  for (const count of keyCount.values()) {\n    if (count > 1) return null;\n  }\n\n  const result: Record<string, unknown> = {};\n  for (const [key, value] of entries) {\n    if (NUMBER_KEYS.has(key)) {\n      if (/^\\d{1,7}$/.test(value)) {\n        result[key] = Number(value);\n      } else {\n        result[key] = value;\n      }\n    } else {\n      result[key] = value;\n    }\n  }\n\n  return Object.fromEntries(Object.entries(result));\n}\n// FACTORY:END parse-query"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"read-agent-report","code":"// FACTORY:BEGIN read-agent-report\n/**\n * Answers one agent request. `name` is \"accounts\", \"transactions\", \"cash-flow\" or \"money-flow\"\n * (schemas accountsInput, transactionsInput, cashFlowInput, moneyFlowInput; reports\n * accountsReport, transactionsReport, cashFlowReport, moneyFlowReport). `query` is the request\n * text after the first \"?\", or \"\". Cases, in order:\n * - any other name (including \"constructor\"): 404 \"Not found\";\n * - parseQuery(query) is null: 400 \"Invalid input\";\n * - the schema's safeParse fails: 400 \"Invalid input: <path of the first issue joined with '.'>\",\n *   or \"Invalid input\" if that path is empty. Never include a value, an unknown key or the zod\n *   message;\n * - only now read the data with readDataSet(dir);\n * - the report throws ReportInputError: 400 with that error's message;\n * - success: 200, JSON.stringify of the report.\n * Storage errors (DataFileError and others) are not caught; they pass through.\n */\nexport async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {\n  const parsed = parseQuery(query);\n  if (parsed === null) {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  if (name === \"accounts\") {\n    const result = accountsInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(accountsReport(data)) };\n  }\n\n  if (name === \"transactions\") {\n    const result = transactionsInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    try {\n      return { status: 200, body: JSON.stringify(transactionsReport(data, result.data)) };\n    } catch (err) {\n      if (err instanceof ReportInputError) {\n        return { status: 400, body: err.message };\n      }\n      throw err;\n    }\n  }\n\n  if (name === \"cash-flow\") {\n    const result = cashFlowInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };\n  }\n\n  if (name === \"money-flow\") {\n    const result = moneyFlowInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };\n  }\n\n  return { status: 404, body: \"Not found\" };\n}\n// FACTORY:END read-agent-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite both functions without those lines.

### Tool write_function

```
{"marker":"parse-query","code":"/**\n * Turns a query string (without \"?\") into an object, parsed with URLSearchParams. Returns null\n * if any key appears more than once. The value of a key in NUMBER_KEYS becomes a number only if\n * it matches /^\\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object\n * with Object.fromEntries, so that no key is treated specially. \"\" gives {}. Never throws.\n */\nfunction parseQuery(query: string): Record<string, unknown> | null {\n  const params = new URLSearchParams(query);\n  const entries: [string, string][] = [];\n\n  for (const [key, value] of params.entries()) {\n    entries.push([key, value]);\n  }\n\n  // Check for duplicate keys\n  const keyCount = new Map<string, number>();\n  for (const [key] of entries) {\n    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);\n  }\n  for (const count of keyCount.values()) {\n    if (count > 1) return null;\n  }\n\n  const result: Record<string, unknown> = {};\n  for (const [key, value] of entries) {\n    if (NUMBER_KEYS.has(key)) {\n      if (/^\\d{1,7}$/.test(value)) {\n        result[key] = Number(value);\n      } else {\n        result[key] = value;\n      }\n    } else {\n      result[key] = value;\n    }\n  }\n\n  return Object.fromEntries(Object.entries(result));\n}"}
```

→

```
OK: wrote 38 lines between the parse-query markers; still to write: read-agent-report
```

### Tool write_function

```
{"marker":"read-agent-report","code":"/**\n * Answers one agent request. `name` is \"accounts\", \"transactions\", \"cash-flow\" or \"money-flow\"\n * (schemas accountsInput, transactionsInput, cashFlowInput, moneyFlowInput; reports\n * accountsReport, transactionsReport, cashFlowReport, moneyFlowReport). `query` is the request\n * text after the first \"?\", or \"\". Cases, in order:\n * - any other name (including \"constructor\"): 404 \"Not found\";\n * - parseQuery(query) is null: 400 \"Invalid input\";\n * - the schema's safeParse fails: 400 \"Invalid input: <path of the first issue joined with '.'>\",\n *   or \"Invalid input\" if that path is empty. Never include a value, an unknown key or the zod\n *   message;\n * - only now read the data with readDataSet(dir);\n * - the report throws ReportInputError: 400 with that error's message;\n * - success: 200, JSON.stringify of the report.\n * Storage errors (DataFileError and others) are not caught; they pass through.\n */\nexport async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {\n  const parsed = parseQuery(query);\n  if (parsed === null) {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  if (name === \"accounts\") {\n    const result = accountsInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(accountsReport(data)) };\n  }\n\n  if (name === \"transactions\") {\n    const result = transactionsInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    try {\n      return { status: 200, body: JSON.stringify(transactionsReport(data, result.data)) };\n    } catch (err) {\n      if (err instanceof ReportInputError) {\n        return { status: 400, body: err.message };\n      }\n      throw err;\n    }\n  }\n\n  if (name === \"cash-flow\") {\n    const result = cashFlowInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };\n  }\n\n  if (name === \"money-flow\") {\n    const result = moneyFlowInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path;\n      const pathStr = path ? path.join(\".\") : \"\";\n      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n    }\n    const data = await readDataSet(dir);\n    return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };\n  }\n\n  return { status: 404, body: \"Not found\" };\n}"}
```

→

```
OK: wrote 74 lines between the read-agent-report markers; all functions written
```

## Stopped: every marker written
