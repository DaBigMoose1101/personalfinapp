# implement app

target: packages/web/src/App.tsx
markers: dashboard

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the full context, including imports, types, and existing code structure.

### Tool read_file

```
{"path":"packages/web/src/App.tsx"}
```

→

```
    1  import { APP_NAME } from "@finapp/shared";
    2  import type { Overview } from "@finapp/shared/overview";
    3  import { useEffect, useState, type ReactElement } from "react";
    4  import { AccountsSection } from "./AccountsSection.tsx";
    5  import { BanksSection } from "./BanksSection.tsx";
    6  import { CashFlowSection } from "./CashFlowSection.tsx";
    7  import { CategoriesSection } from "./CategoriesSection.tsx";
    8  import { useChanges, type Change } from "./changes.ts";
    9  import { ChartsSection } from "./ChartsSection.tsx";
   10  import { ChatSection } from "./ChatSection.tsx";
   11  import { useLiveUpdates } from "./live.ts";
   12  import { loadOverview, type LoadState } from "./load.ts";
   13  import { RulesSection } from "./RulesSection.tsx";
   14  import { SaveStatus } from "./SaveStatus.tsx";
   15  import { SpendingSection } from "./SpendingSection.tsx";
   16  import { TransactionsSection } from "./TransactionsSection.tsx";
   17  
   18  // FACTORY:BEGIN dashboard
   19  /**
   20   * The loaded data, as a fragment with two children, always in these two places so that
   21   * BanksSection keeps its state when the first accounts arrive:
   22   * 1. overview.dataSet === "sandbox" ? <BanksSection token={token} onLocked={onLocked} /> : null
   23   * 2. the rest:
   24   *    - no accounts and no transactions: <section className="empty-state"> with
   25   *      <h2>No accounts yet</h2> and, in sample, <p>Run npm run sample-data in the project folder,
   26   *      then reload this page.</p> or, in sandbox,
   27   *      <p>Connect a bank to see its accounts and transactions.</p>
   28   *    - otherwise a fragment of, in order:
   29   *      <p className="note"> with, in sample, "Showing sample data. These accounts and transactions
   30   *      are made up." or, in sandbox, "Showing Plaid sandbox data. These banks and transactions are
   31   *      made up.",
   32   *      <ChatSection token onLocked>,
   33   *      <AccountsSection accounts>, <CashFlowSection cashFlow>,
   34   *      <SpendingSection spending>,
   35   *      <ChartsSection charts={overview.charts} saving onChange>,
   36   *      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
   37   *      <CategoriesSection categories={overview.categories} saving onChange>,
   38   *      <TransactionsSection transactions accounts categories={overview.categories} saving onChange>.
   39   */
   40  function Dashboard({
   41    overview,
   42    saving,
   43    onChange,
   44    token,
   45    onLocked,
   46  }: {
   47    overview: Overview;
   48    saving: boolean;
   49    onChange: Change;
   50    token: string;
   51    onLocked: () => void;
   52  }): ReactElement {
   53    throw new Error("not implemented");
   54  }
   55  // FACTORY:END dashboard
   56  
   57  /**
   58   * The page: a fragment of <header> (with the only <h1>, showing APP_NAME) and <main>.
   59   * With a token, calls loadOverview(token, signal) in an effect, and aborts that request (with
   60   * an AbortController) on unmount; a result that arrives after the abort is ignored. With a null
   61   * token no request is ever made. <main> shows, by state:
   62   * - token null, or "locked": <section className="empty-state"> with
   63   *   <h2>Open the link from your terminal</h2> and
   64   *   <p>Run npm start, then open the full address it prints.</p>
   65   * - "loading" (also the first render with a token):
   66   *   <p className="empty-state" role="status">Loading your finances...</p>
   67   * - "error": <div className="empty-state" role="alert"> with
   68   *   <p>Couldn't load your finances</p>, <p>{message}</p> and
   69   *   <button type="button">Try again</button>. The button shows "loading" again and repeats the
   70   *   request (for example by counting attempts in state that the effect depends on).
   71   * - "loaded": <Dashboard overview saving onChange={change}>, f
```

### Tool read_file

```
{"path":"packages/web/src/App.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    3  import type { Account } from "@finapp/shared/schemas";
    4  import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  import { withIdleChat } from "./chat-stub.ts";
    8  
    9  const TOKEN = "ab".repeat(32);
   10  
   11  const account = (id: string, name: string, type: Account["type"], balanceCents: number): Account => ({
   12    id, name, institution: `${name} Bank`, type, balanceCents, creditLimitCents: null,
   13  });
   14  
   15  const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
   16    id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100 - n, description: `BANK TEXT ${n}`,
   17    merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, category: "dining", ...fields,
   18  });
   19  
   20  const OVERVIEW: Overview = {
   21    dataSet: "sample", revision: 1,
   22    charts: [],
   23    accounts: [
   24      account("chk", "Everyday", "checking", 123456),
   25      account("sav", "Rainy", "savings", 600000),
   26      account("card", "Rewards", "credit", -300000),
   27      account("loan", "Auto", "loan", -100),
   28    ],
   29    transactions: [
   30      tx(1, { pending: true, accountId: "card" }),
   31      tx(2, { merchant: null, category: null, accountId: "gone" }),
   32      tx(3, { merchant: null, description: "" }),
   33      tx(4, { merchant: null, description: "<img src=x>", amountCents: 250000, category: "card_payment" }),
   34    ],
   35    categories: [],
   36    cashFlow: [
   37      { month: "2026-12", inCents: 500000, outCents: 200000, netCents: 300000 },
   38      { month: "2026-11", inCents: 0, outCents: -400, netCents: 400 },
   39    ],
   40    spending: [
   41      { month: "2026-12", total: "$2,000.00", groups: [{ category: "dining", amount: "$2,000.00", share: "100.0%", count: 1 }] },
   42    ],
   43    rules: [],
   44    ruleProposals: [],
   45  };
   46  
   47  const many = (count: number): Overview => ({
   48    ...OVERVIEW,
   49    transactions: Array.from({ length: count }, (_, i) => tx(i + 1)),
   50  });
   51  
   52  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   53  const json = (value: unknown) => new Response(JSON.stringify(value));
   54  
   55  beforeEach(() => {
   56    vi.useFakeTimers({ toFake: ["Date"] });
   57    vi.setSystemTime(new Date(2026, 11, 22, 12));
   58    fetchMock.mockReset();
   59    vi.stubGlobal("fetch", withIdleChat(fetchMock));
   60  });
   61  
   62  afterEach(() => {
   63    cleanup();
   64    vi.unstubAllGlobals();
   65    vi.useRealTimers();
   66  });
   67  
   68  async function loaded(overview: Overview = OVERVIEW) {
   69    fetchMock.mockImplementation(async () => json(overview));
   70    const view = render(<App token={TOKEN} />);
   71    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   72    return view;
   73  }
   74  
   75  const table = (name: string) => screen.getByRole("table", { name });
   76  /** The body rows of a table, each as the text of its cells. */
   77  const rows = (name: string) =>
   78    within(table(name))
   79      .getAllByRole("row")
   80      .slice(1)
   81      .map((row) =>
   82        // A category cell reads as its chosen option.
   83        [...row.children].map((cell) => cell.querySelector("select")?.selectedOptions[0]?.textContent ?? cell.textContent ?? ""),
   84      );
   85  
   86  describe("App states", () => {
   87    it("has one h1 with the app name, in the header", () => {
   88      render(<App token={null} />);
   89      const headings = screen.getAllByRole("heading", { level: 1 });
   90      expect(headings).toHaveLength(1);
   91     
```

### Tool read_file

```
{"path":"packages/web/src/banks.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC12: the Banks section.
    3  import type { BankState } from "@finapp/shared/banks";
    4  import type { Overview } from "@finapp/shared/overview";
    5  import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { BANKS_POLL_MS, requestBanks, useBanks } from "./banks.ts";
    9  import { BankRow, BanksSection } from "./BanksSection.tsx";
   10  import { NOT_RUNNING } from "./load.ts";
   11  
   12  const TOKEN = "ab".repeat(32);
   13  const bank = { id: "1", name: "Platypus", syncedAt: "2026-03-01T12:00:00.000Z", skippedAccounts: 0, error: null };
   14  const state = (fields: Partial<BankState> = {}): BankState => ({ status: "idle", setup: null, linkUrl: null, banks: [], error: null, ...fields });
   15  const linking = state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" });
   16  const json = (value: unknown) => new Response(JSON.stringify(value));
   17  const text = (body: string, status: number) => new Response(body, { status });
   18  
   19  const EMPTY: Overview = {
   20    revision: 1, dataSet: "sandbox", accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], charts: [],
   21  };
   22  const FULL: Overview = {
   23    ...EMPTY, revision: 2,
   24    accounts: [{ id: "a", name: "Everyday", institution: "Platypus", type: "checking", balanceCents: 1, creditLimitCents: null }],
   25  };
   26  
   27  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   28  let replies: Record<string, () => Response | Promise<Response>>;
   29  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);
   30  
   31  beforeEach(() => {
   32    vi.useFakeTimers();
   33    fetchMock.mockReset();
   34    replies = { "/api/banks": () => json(state()), "/api/chat": () => json({ status: "idle", messages: [], error: null }) };
   35    fetchMock.mockImplementation(async (url) => {
   36      const reply = replies[url];
   37      if (!reply) throw new TypeError("no route");
   38      return reply();
   39    });
   40    vi.stubGlobal("fetch", fetchMock);
   41  });
   42  afterEach(() => {
   43    cleanup();
   44    vi.unstubAllGlobals();
   45    vi.useRealTimers();
   46  });
   47  
   48  const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
   49  async function open(onLocked = () => {}) {
   50    const view = render(<BanksSection token={TOKEN} onLocked={onLocked} />);
   51    await pass();
   52    return view;
   53  }
   54  const button = (name: string) => screen.getByRole("button", { name });
   55  const click = async (name: string) => {
   56    fireEvent.click(button(name));
   57    await pass();
   58  };
   59  const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);
   60  
   61  describe("requestBanks", () => {
   62    const signal = new AbortController().signal;
   63  
   64    it("GETs with the token, and POSTs an empty object", async () => {
   65      replies["/api/banks/sync"] = () => json(state());
   66      await expect(requestBanks(TOKEN, "/api/banks", false, signal)).resolves.toEqual({ status: "ok", banks: state() });
   67      await requestBanks(TOKEN, "/api/banks/sync", true, signal);
   68      expect(calls("/api/banks")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
   69      expect(calls("/api/banks")[0]![1].method ?? "GET").toBe("GET");
   70      expect(calls("/api/banks/sync")[0]![1]).toMatchObject({
   71        method: "POST", body: "{}", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
   72      });
   73    });
   74  
   75    it("names 401, other errors and no server", async () => {
   76      replies["/api/banks"]
```

## Turn 2 (tool_calls)

### Thinking

Now I need to understand the Overview type to know what properties are available. Let me check the shared overview types.

### Tool grep

```
{"pattern":"export type Overview","glob":"**/*.ts*"}
```

→

```
[no matches]
```

## Turn 3 (tool_calls)

### Thinking

Let me search for the Overview type definition in the shared package.

### Tool grep

```
{"pattern":"type Overview","glob":"**/*.ts*"}
```

→

```
[no matches]
```

## Turn 4 (tool_calls)

### Thinking

Let me look at the shared package structure.

### Tool list_dir

```
{"path":"packages/shared"}
```

→

```
package.json
src/
```

## Turn 5 (tool_calls)

### Thinking

Let me look at the overview module in the shared package.

### Tool list_dir

```
{"path":"packages/shared/src"}
```

→

```
agent-inputs.test.ts
agent-inputs.ts
agent-session.ts
agent-tools.ts
bank-text.test.ts
bank-text.ts
banks.ts
cash-flow.test.ts
cash-flow.ts
categories.test.ts
categories.ts
change-inputs.test.ts
chart-schema.test.ts
charts.test.ts
charts.ts
chat.test.ts
chat.ts
data-dir.ts
flow-of.test.ts
index.ts
labels.test.ts
labels.ts
money.test.ts
money.ts
overview.ts
plaid-map.test.ts
plaid-map.ts
reports.test.ts
reports.ts
schemas.test.ts
schemas.ts
```

## Turn 6 (tool_calls)

### Thinking

Let me read the overview.ts file to understand the Overview type.

### Tool read_file

```
{"path":"packages/shared/src/overview.ts"}
```

→

```
    1  // What GET /api/overview replies with. Types only.
    2  import type { MonthlyCashFlow } from "./cash-flow.ts";
    3  import type { ChartData } from "./charts.ts";
    4  import type { MonthlySpending } from "./reports.ts";
    5  import type { Account, Category, ChartSpec, Transaction } from "./schemas.ts";
    6  
    7  export type OverviewTransaction = Transaction & { category: Category | null };
    8  
    9  /** An approved rule, with how many transactions have its merchant. */
   10  export type OverviewRule = { merchant: string; category: Category; matching: number };
   11  
   12  /** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
   13  export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };
   14  
   15  /** A saved chart with its numbers. */
   16  export type OverviewChart = { id: string; spec: ChartSpec; data: ChartData };
   17  
   18  export interface Overview {
   19    /** Goes up with every change the app makes; see GET /api/revision. */
   20    revision: number;
   21    /** Which data set this is. */
   22    dataSet: "sample" | "sandbox";
   23    accounts: Account[];
   24    transactions: OverviewTransaction[];
   25    cashFlow: MonthlyCashFlow[];
   26    /** The user's own categories, in the order they were created. */
   27    categories: Category[];
   28    spending: MonthlySpending[];
   29    /** Sorted by merchant (plain <). */
   30    rules: OverviewRule[];
   31    /** Sorted by merchant (plain <). */
   32    ruleProposals: OverviewRuleProposal[];
   33    /** Sorted by title, then id (plain <). */
   34    charts: OverviewChart[];
   35  }
```

## Turn 7 (tool_calls)

### Thinking

Now I have a good understanding of the Overview type. Let me also look at the tests more carefully to understand what the Dashboard component should render.

From the doc comment and tests:
1. The function returns a fragment with two children:
   - Child 1: `overview.dataSet === "sandbox" ? <BanksSection token={token} onLocked={onLocked} /> : null`
   - Child 2: The rest of the content

For child 2:
- If no accounts and no transactions: `<section className="empty-state">` with:
  - `<h2>No accounts yet</h2>`
  - In sample: `<p>Run npm run sample-data in the project folder, then reload this page.</p>`
  - In sandbox: `<p>Connect a bank to see its accounts and transactions.</p>`
- Otherwise a fragment of, in order:
  - `<p className="note">` with, in sample: "Showing sample data. These accounts and transactions are made up." or in sandbox: "Showing Plaid sandbox data. These banks and transactions are made up."
  - `<ChatSection token onLocked>`
  - `<AccountsSection accounts>`
  - `<CashFlowSection cashFlow>`
  - `<SpendingSection spending>`
  - `<ChartsSection charts={overview.charts} saving onChange>`
  - `<RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>`
  - `<CategoriesSection categories={overview.categories} saving onChange>`
  - `<TransactionsSection transactions accounts categories={overview.categories} saving onChange>`

Let me now write the Dashboard function.

Looking at the test `packages/web/src/App.test.tsx`:
- "says there are no accounts yet" test: when accounts and transactions are empty, it expects `<h2>No accounts yet</h2>` and the sample-specific text.
- "shows the note and its sections" test: expects "Showing sample data. These accounts and transactions are made up." and specific headings.

And from `banks.test.tsx`:
- "shows Banks on an empty page, and keeps it when the first accounts arrive": When dataSet is "sandbox" and there are no accounts, it shows BanksSection as the first child, and the empty state message "Connect a bank to see its accounts and transactions."
- "has no Banks section for the sample set": When dataSet is "sample", no BanksSection, and shows "Showing sample data. These accounts and transactions are made up."

Now let me write the function:

```tsx
function Dashboard({
  overview,
  saving,
  onChange,
  token,
  onLocked,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
  token: string;
  onLocked: () => void;
}): ReactElement {
  const isSandbox = overview.dataSet === "sandbox";
  const hasData = overview.accounts.length > 0 || overview.transactions.length > 0;

  return (
    <>
      {isSandbox ? <BanksSection token={token} onLocked={onLocked} /> : null}
      {hasData ? (
        <>
          <p className="note">
            {isSandbox
              ? "Showing Plaid sandbox data. These banks and transactions are made up."
              : "Showing sample data. These accounts and transactions are made up."}
          </p>
          <ChatSection token onLocked />
          <AccountsSection accounts={overview.accounts} />
          <CashFlowSection cashFlow={overview.cashFlow} />
          <SpendingSection spending={overview.spending} />
          <ChartsSection charts={overview.charts} saving={saving} onChange={onChange} />
          <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />
          <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />
          <TransactionsSection transactions={overview.transactions} accounts={overview.accounts} categories={overview.categories} saving={saving} onChange={onChange} />
        </>
      ) : (
        <section className="empty-state">
          <h2>No accounts yet</h2>
          <p>
            {isSandbox
              ? "Connect a bank to see its accounts and transactions."
              : "Run npm run sample-data in the project folder, then reload this page."}
          </p>
        </section>
      )}
    </>
  );
}
```

Wait, let me re-check the test cases to make sure this is correct.

From App.test.tsx:
- "says there are no accounts yet": overview has `accounts: [], transactions: [], ...` with dataSet: "sample" (default from OVERVIEW). Expects `<h2>No accounts yet</h2>` and "Run npm run sample-data in the project folder, then reload this page."

From banks.test.tsx:
- "shows Banks on an empty page": overview starts as EMPTY (dataSet: "sandbox", accounts: [], transactions: []). Expects `<h2>No accounts yet</h2>` and "Connect a bank to see its accounts and transactions."
- "has no Banks section for the sample set": overview has dataSet: "sample", accounts with data. Expects "Showing sample data..." and no Banks section.

This looks correct. Let me verify the props for each section component by checking the imports and usage in the doc comment:

- `<ChatSection token onLocked>` - has `token` and `onLocked` props
- `<AccountsSection accounts>` - has `accounts` prop
- `<CashFlowSection cashFlow>` - has `cashFlow` prop
- `<SpendingSection spending>` - has `spending` prop
- `<ChartsSection charts={overview.charts} saving onChange>` - has `charts`, `saving`, `onChange` props
- `<RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>` - has `proposals`, `rules`, `saving`, `onChange` props
- `<CategoriesSection categories={overview.categories} saving onChange>` - has `categories`, `saving`, `onChange` props
- `<TransactionsSection transactions accounts categories={overview.categories} saving onChange>` - has `transactions`, `accounts`, `categories`, `saving`, `onChange` props

The implementation looks correct. Let me write it.

### Tool write_function

```
{"marker":"dashboard","code":"// FACTORY:BEGIN dashboard\n/**\n * The loaded data, as a fragment with two children, always in these two places so that\n * BanksSection keeps its state when the first accounts arrive:\n * 1. overview.dataSet === \"sandbox\" ? <BanksSection token={token} onLocked={onLocked} /> : null\n * 2. the rest:\n *    - no accounts and no transactions: <section className=\"empty-state\"> with\n *      <h2>No accounts yet</h2> and, in sample, <p>Run npm run sample-data in the project folder,\n *      then reload this page.</p> or, in sandbox,\n *      <p>Connect a bank to see its accounts and transactions.</p>\n *    - otherwise a fragment of, in order:\n *      <p className=\"note\"> with, in sample, \"Showing sample data. These accounts and transactions\n *      are made up.\" or, in sandbox, \"Showing Plaid sandbox data. These banks and transactions are\n *      made up.\",\n *      <ChatSection token onLocked>,\n *      <AccountsSection accounts>, <CashFlowSection cashFlow>,\n *      <SpendingSection spending>,\n *      <ChartsSection charts={overview.charts} saving onChange>,\n *      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,\n *      <CategoriesSection categories={overview.categories} saving onChange>,\n *      <TransactionsSection transactions accounts categories={overview.categories} saving onChange>.\n */\nfunction Dashboard({\n  overview,\n  saving,\n  onChange,\n  token,\n  onLocked,\n}: {\n  overview: Overview;\n  saving: boolean;\n  onChange: Change;\n  token: string;\n  onLocked: () => void;\n}): ReactElement {\n  const isSandbox = overview.dataSet === \"sandbox\";\n  const hasData = overview.accounts.length > 0 || overview.transactions.length > 0;\n\n  return (\n    <>\n      {isSandbox ? <BanksSection token={token} onLocked={onLocked} /> : null}\n      {hasData ? (\n        <>\n          <p className=\"note\">\n            {isSandbox\n              ? \"Showing Plaid sandbox data. These banks and transactions are made up.\"\n              : \"Showing sample data. These accounts and transactions are made up.\"}\n          </p>\n          <ChatSection token onLocked />\n          <AccountsSection accounts={overview.accounts} />\n          <CashFlowSection cashFlow={overview.cashFlow} />\n          <SpendingSection spending={overview.spending} />\n          <ChartsSection charts={overview.charts} saving={saving} onChange={onChange} />\n          <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />\n          <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />\n          <TransactionsSection\n            transactions={overview.transactions}\n            accounts={overview.accounts}\n            categories={overview.categories}\n            saving={saving}\n            onChange={onChange}\n          />\n        </>\n      ) : (\n        <section className=\"empty-state\">\n          <h2>No accounts yet</h2>\n          <p>\n            {isSandbox\n              ? \"Connect a bank to see its accounts and transactions.\"\n              : \"Run npm run sample-data in the project folder, then reload this page.\"}\n          </p>\n        </section>\n      )}\n    </>\n  );\n}\n// FACTORY:END dashboard"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 8 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code.

### Tool write_function

```
{"marker":"dashboard","code":"/**\n * The loaded data, as a fragment with two children, always in these two places so that\n * BanksSection keeps its state when the first accounts arrive:\n * 1. overview.dataSet === \"sandbox\" ? <BanksSection token={token} onLocked={onLocked} /> : null\n * 2. the rest:\n *    - no accounts and no transactions: <section className=\"empty-state\"> with\n *      <h2>No accounts yet</h2> and, in sample, <p>Run npm run sample-data in the project folder,\n *      then reload this page.</p> or, in sandbox,\n *      <p>Connect a bank to see its accounts and transactions.</p>\n *    - otherwise a fragment of, in order:\n *      <p className=\"note\"> with, in sample, \"Showing sample data. These accounts and transactions\n *      are made up.\" or, in sandbox, \"Showing Plaid sandbox data. These banks and transactions are\n *      made up.\",\n *      <ChatSection token onLocked>,\n *      <AccountsSection accounts>, <CashFlowSection cashFlow>,\n *      <SpendingSection spending>,\n *      <ChartsSection charts={overview.charts} saving onChange>,\n *      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,\n *      <CategoriesSection categories={overview.categories} saving onChange>,\n *      <TransactionsSection transactions accounts categories={overview.categories} saving onChange>.\n */\nfunction Dashboard({\n  overview,\n  saving,\n  onChange,\n  token,\n  onLocked,\n}: {\n  overview: Overview;\n  saving: boolean;\n  onChange: Change;\n  token: string;\n  onLocked: () => void;\n}): ReactElement {\n  const isSandbox = overview.dataSet === \"sandbox\";\n  const hasData = overview.accounts.length > 0 || overview.transactions.length > 0;\n\n  return (\n    <>\n      {isSandbox ? <BanksSection token={token} onLocked={onLocked} /> : null}\n      {hasData ? (\n        <>\n          <p className=\"note\">\n            {isSandbox\n              ? \"Showing Plaid sandbox data. These banks and transactions are made up.\"\n              : \"Showing sample data. These accounts and transactions are made up.\"}\n          </p>\n          <ChatSection token onLocked />\n          <AccountsSection accounts={overview.accounts} />\n          <CashFlowSection cashFlow={overview.cashFlow} />\n          <SpendingSection spending={overview.spending} />\n          <ChartsSection charts={overview.charts} saving={saving} onChange={onChange} />\n          <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />\n          <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />\n          <TransactionsSection\n            transactions={overview.transactions}\n            accounts={overview.accounts}\n            categories={overview.categories}\n            saving={saving}\n            onChange={onChange}\n          />\n        </>\n      ) : (\n        <section className=\"empty-state\">\n          <h2>No accounts yet</h2>\n          <p>\n            {isSandbox\n              ? \"Connect a bank to see its accounts and transactions.\"\n              : \"Run npm run sample-data in the project folder, then reload this page.\"}\n          </p>\n        </section>\n      )}\n    </>\n  );\n}"}
```

→

```
OK: wrote 75 lines between the dashboard markers; all functions written
```

## Stopped: every marker written
