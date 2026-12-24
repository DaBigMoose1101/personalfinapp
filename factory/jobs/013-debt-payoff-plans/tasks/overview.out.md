# implement overview

target: packages/server/src/overview.ts
markers: read-debt-payoff

## Turn 1 (tool_calls)

### Thinking

Let me understand the task:
1. I need to implement the `readDebtPayoff` function in `packages/server/src/overview.ts`
2. The function should:
   - Read two files using `readDataFile`: `LIABILITIES_FILE` and `DEBT_INPUTS_FILE`
   - Call `debtPayoff` with the accounts, transactions, and the two files' data
   - Return the result
   - Handle damaged files by rejecting with `DataFileError`

Let me first read the target file to see the imports and context, then look at the test file to understand what's expected.

### Tool read_file

```
{"path":"packages/server/src/overview.ts"}
```

→

```
    1  // Reading a data set: the data behind the dashboard, the reports and the changes.
    2  import { monthlyCashFlow } from "@finapp/shared/cash-flow";
    3  import { chartData } from "@finapp/shared/charts";
    4  import { cashForecast } from "@finapp/shared/forecast";
    5  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    6  import { basename } from "node:path";
    7  import { effectiveLabels, ruleEffect, type LabelSources } from "@finapp/shared/labels";
    8  import { spentByCategory } from "@finapp/shared/plans";
    9  import { spendingByMonth, type DataSet } from "@finapp/shared/reports";
   10  import { spendingLimit } from "@finapp/shared/spending-limit";
   11  import { debtPayoff, type DebtPayoff } from "@finapp/shared/debt-payoff";
   12  import type { Account, ChartSpec, Transaction } from "@finapp/shared/schemas";
   13  import {
   14    DEBT_INPUTS_FILE,
   15    LIABILITIES_FILE,
   16    ACCOUNTS_FILE,
   17    BUDGETS_FILE,
   18    CATEGORIES_FILE,
   19    GOALS_FILE,
   20    listProposals,
   21    LABELS_FILE,
   22    listCharts,
   23    listRuleProposals,
   24    listTransactionMonths,
   25    readDataFile,
   26    readTransactions,
   27    RULES_FILE,
   28  } from "./storage.ts";
   29  import { currentRevision } from "./queue.ts";
   30  
   31  /**
   32   * The raw stored data of one data set directory (`dir`), read through storage.ts: accounts
   33   * (ACCOUNTS_FILE, file order), labels (LABELS_FILE, as stored), rules (RULES_FILE) and
   34   * transactions (every month from listTransactionMonths, oldest month first, each month in file
   35   * order). Missing files or a missing directory give empty values. Writes and creates nothing.
   36   * Storage errors (DataFileError and file system errors) pass through unchanged.
   37   */
   38  export async function readLabelSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
   39    const [accounts, labels, rules] = await Promise.all([
   40      readDataFile(dir, ACCOUNTS_FILE),
   41      readDataFile(dir, LABELS_FILE),
   42      readDataFile(dir, RULES_FILE),
   43    ]);
   44  
   45    const months = await listTransactionMonths(dir);
   46    const transactions: Transaction[] = [];
   47    for (const month of months) {
   48      const monthTransactions = await readTransactions(dir, month);
   49      transactions.push(...monthTransactions);
   50    }
   51  
   52    return { accounts, labels, rules, transactions };
   53  }
   54  
   55  /**
   56   * What the reports use: readLabelSources(dir), with `labels` replaced by
   57   * effectiveLabels(sources), so every report follows the approved rules. Returns only
   58   * { accounts, transactions, labels }. Writes and creates nothing.
   59   */
   60  export async function readDataSet(dir: string): Promise<DataSet> {
   61    const sources = await readLabelSources(dir);
   62    return {
   63      accounts: sources.accounts,
   64      transactions: sources.transactions,
   65      labels: effectiveLabels(sources),
   66    };
   67  }
   68  
   69  /**
   70   * A new array with the charts sorted by spec.title, then id, both ascending with plain < (not
   71   * localeCompare). Does not change its input.
   72   */
   73  export function sortCharts<T extends { id: string; spec: ChartSpec }>(charts: readonly T[]): T[] {
   74    return [...charts].sort((a, b) => {
   75      if (a.spec.title < b.spec.title) return -1;
   76      if (a.spec.title > b.spec.title) return 1;
   77      if (a.id < b.id) return -1;
   78      if (a.id > b.id) return 1;
   79      return 0;
   80    });
   81  }
   82  
   83  /**
   84   * The data set a directory holds: "sandbox" if basename(dir) is "sandbox", else "sample".
   85   */
   86  function dataSetOf(dir: string): Overview["dataSet"] {
   87    return basename(dir) === "sandbox" ? "sandbox" : "sample";
   88  }
   89  
   90  /**
   91   * The budget and goal lists of an Overv
```

### Tool read_file

```
{"path":"packages/server/src/debts-http.test.ts"}
```

→

```
    1  // AC7, AC8 and AC10: the debt routes over real HTTP.
    2  import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { applyBankUpdate, fetchBank } from "./bank-sync.ts";
    8  import { account, fakeClient } from "./fake-plaid.ts";
    9  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   10  import { readOverview } from "./overview.ts";
   11  import { startServer, type RunningServer } from "./server.ts";
   12  import { ACCOUNTS_FILE, DEBT_INPUTS_FILE, LIABILITIES_FILE, readDataFile, writeDataFile, writeTransactions } from "./storage.ts";
   13  
   14  const TOKEN = "0f".repeat(32);
   15  const AGENT = "b2".repeat(32);
   16  const EXTRA = "/api/debts/extra";
   17  const TERMS = "/api/debts/terms";
   18  const PATH = "/api/agent/debt-payoff";
   19  
   20  let base: string;
   21  let dir: string;
   22  let server: RunningServer;
   23  
   24  beforeEach(async () => {
   25    base = await mkdtemp(join(tmpdir(), "finapp-debts-http-"));
   26    dir = join(base, "sample");
   27    await writeFile(join(base, "index.html"), "<title>page</title>");
   28    await writeDataFile(dir, ACCOUNTS_FILE, [
   29      { id: "chk", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   30      { id: "card", name: "Card", institution: "Test Bank", type: "credit", balanceCents: -100000, creditLimitCents: null },
   31      { id: "auto", name: "Auto Loan", institution: "Test Bank", type: "loan", balanceCents: -50000, creditLimitCents: null },
   32    ]);
   33    await writeDataFile(dir, LIABILITIES_FILE, [{ accountId: "card", aprPercent: 12, minimumPaymentCents: 10000, nextPaymentDueDate: null }]);
   34    await writeTransactions(dir, "2026-12", [
   35      { id: "t1", accountId: "chk", date: "2026-12-22", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
   36    ]);
   37    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   38  });
   39  afterEach(async () => {
   40    await server.close();
   41    await rm(base, { recursive: true, force: true });
   42  });
   43  
   44  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   45  
   46  function send(path: string, token: string | null, method = "GET", body?: unknown): Promise<Reply> {
   47    const headers: Record<string, string> = { "Content-Type": "application/json" };
   48    if (token !== null) headers.Authorization = `Bearer ${token}`;
   49    return new Promise((done, fail) => {
   50      const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
   51        const chunks: Buffer[] = [];
   52        res.on("data", (chunk: Buffer) => chunks.push(chunk));
   53        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
   54      });
   55      req.on("error", fail);
   56      req.end(body === undefined ? undefined : JSON.stringify(body));
   57    });
   58  }
   59  const post = (path: string, body: unknown) => send(path, TOKEN, "POST", body);
   60  
   61  async function snapshot() {
   62    const entries = await readdir(base, { recursive: true, withFileTypes: true });
   63    const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
   64    return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
   65  }
   66  const stored = () => readDataFile(dir, DEBT_INPUTS_FILE);
   67  const revision = async () => JSON.parse((await send("/api/overview", TOKEN)).body).revision as number;
   68  
   69  describe(
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the function. Looking at the test file and the doc comment:

1. `readDebtPayoff` should read two files: `LIABILITIES_FILE` and `DEBT_INPUTS_FILE` using `readDataFile`
2. It should call `debtPayoff(data.accounts, data.transactions, liabilities, inputs)` where:
   - `data.accounts` comes from the `data` parameter
   - `data.transactions` comes from the `data` parameter
   - `liabilities` is the result of reading `LIABILITIES_FILE`
   - `inputs` is the result of reading `DEBT_INPUTS_FILE`
3. It should return the result of `debtPayoff`
4. A damaged file should reject with `DataFileError`

The function signature is:
```ts
export async function readDebtPayoff(dir: string, data: Pick<DataSet, "accounts" | "transactions">): Promise<DebtPayoff>
```

Looking at the existing code, `readDataFile` is already imported from `./storage.ts`, and `debtPayoff` is imported from `@finapp/shared/debt-payoff`.

Let me implement this function:

```ts
export async function readDebtPayoff(dir: string, data: Pick<DataSet, "accounts" | "transactions">): Promise<DebtPayoff> {
  const [liabilities, inputs] = await Promise.all([
    readDataFile(dir, LIABILITIES_FILE),
    readDataFile(dir, DEBT_INPUTS_FILE),
  ]);
  return debtPayoff(data.accounts, data.transactions, liabilities, inputs);
}
```

This should handle the case where a damaged file rejects with DataFileError naturally, since `readDataFile` will throw that error.

Let me write this function.

### Tool write_function

```
{"marker":"read-debt-payoff","code":"// FACTORY:BEGIN read-debt-payoff\n/**\n * debtPayoff(data.accounts, data.transactions, <LIABILITIES_FILE>, <DEBT_INPUTS_FILE>), the two\n * files read with readDataFile (both imported from storage.ts). Writes nothing. A damaged file\n * rejects with DataFileError.\n */\nexport async function readDebtPayoff(dir: string, data: Pick<DataSet, \"accounts\" | \"transactions\">): Promise<DebtPayoff> {\n  const [liabilities, inputs] = await Promise.all([\n    readDataFile(dir, LIABILITIES_FILE),\n    readDataFile(dir, DEBT_INPUTS_FILE),\n  ]);\n  return debtPayoff(data.accounts, data.transactions, liabilities, inputs);\n}\n// FACTORY:END read-debt-payoff"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I write. Let me fix that.

### Tool write_function

```
{"marker":"read-debt-payoff","code":"/**\n * debtPayoff(data.accounts, data.transactions, <LIABILITIES_FILE>, <DEBT_INPUTS_FILE>), the two\n * files read with readDataFile (both imported from storage.ts). Writes nothing. A damaged file\n * rejects with DataFileError.\n */\nexport async function readDebtPayoff(dir: string, data: Pick<DataSet, \"accounts\" | \"transactions\">): Promise<DebtPayoff> {\n  const [liabilities, inputs] = await Promise.all([\n    readDataFile(dir, LIABILITIES_FILE),\n    readDataFile(dir, DEBT_INPUTS_FILE),\n  ]);\n  return debtPayoff(data.accounts, data.transactions, liabilities, inputs);\n}"}
```

→

```
OK: wrote 12 lines between the read-debt-payoff markers; all functions written
```

## Stopped: every marker written
