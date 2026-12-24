# implement web-section

target: packages/web/src/BanksSection.tsx
markers: bank-row, banks-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the necessary context files to understand the types and helpers available.

### Tool read_file

```
{"path":"packages/web/src/BanksSection.tsx"}
```

→

```
    1  // The "Banks" section: connecting a Plaid sandbox bank and syncing.
    2  import type { ConnectedBank } from "@finapp/shared/banks";
    3  import { useRef, type ReactElement } from "react";
    4  import { useBanks } from "./banks.ts";
    5  
    6  // FACTORY:BEGIN bank-row
    7  /**
    8   * One bank, as <li> holding, in order:
    9   * - <p className="merchant">{bank.name}</p>
   10   * - <p className="note">Last synced {new Date(bank.syncedAt).toLocaleString()}</p>, or the text
   11   *   "Not synced yet" when syncedAt is null (one text node: use a template string);
   12   * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
   13   * - when skippedAccounts > 0: <p className="note"> with exactly
   14   *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
   15   *   (one template string).
   16   * The name and errors are only ever React children, never HTML.
   17   */
   18  export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
   19    throw new Error("not implemented");
   20  }
   21  // FACTORY:END bank-row
   22  
   23  // FACTORY:BEGIN banks-section
   24  /**
   25   * <section className="banks" aria-labelledby="banks-heading"> with, in order:
   26   * - <h2 id="banks-heading">Banks</h2>
   27   * - from {banks, problem, connect, cancel, sync} = useBanks(token, onLocked); while banks is null
   28   *   only the heading and the problem alert are shown.
   29   * - when banks.setup: <p className="banks-setup">{banks.setup}</p> and no buttons at all.
   30   *   Else <div className="bank-actions"> with <button type="button">Connect a bank</button> and, only
   31   *   when banks.banks has an item, <button type="button">Sync</button>. Both have
   32   *   aria-disabled={banks.status !== "idle"} (never the `disabled` attribute) and their click does
   33   *   nothing while not idle.
   34   * - when banks.linkUrl: <div className="bank-link"> with
   35   *   <a href={banks.linkUrl} target="_blank" rel="noopener noreferrer">Continue to Plaid</a>,
   36   *   <p>Finish in the Plaid tab, then come back here.</p> and <button type="button">Cancel</button>
   37   *   (calls cancel(), and focuses the "Connect a bank" button through a ref, since this button goes).
   38   * - when banks.status is "syncing": <p role="status">Syncing...</p>
   39   * - <p role="alert" className="banks-error"> for banks.error, and one for `problem`, each only when
   40   *   not null.
   41   * - when banks.banks has an item: <ul className="rules"> with <BankRow key={bank.id} bank={bank} />
   42   *   for each.
   43   */
   44  export function BanksSection({ token, onLocked }: { token: string; onLocked: () => void }): ReactElement {
   45    throw new Error("not implemented");
   46  }
   47  // FACTORY:END banks-section
```

### Tool read_file

```
{"path":"packages/shared/src/banks.ts"}
```

→

```
    1  // What the bank routes reply with. Types only, with no imports.
    2  
    3  /** One bank the user connected. */
    4  export type ConnectedBank = {
    5    id: string;
    6    name: string;
    7    /** ISO date-time of the last successful sync, or null. */
    8    syncedAt: string | null;
    9    /** Accounts of a kind the app doesn't support. */
   10    skippedAccounts: number;
   11    error: string | null;
   12  };
   13  
   14  export type BankState = {
   15    status: "idle" | "connecting" | "syncing";
   16    /** What the user must fix before banks can be used, or null. */
   17    setup: string | null;
   18    /** The Plaid Hosted Link page, only while connecting. */
   19    linkUrl: string | null;
   20    banks: ConnectedBank[];
   21    error: string | null;
   22  };
```

### Tool read_file

```
{"path":"packages/web/src/banks.ts"}
```

→

```
    1  // The Banks section's requests and state.
    2  import type { BankState } from "@finapp/shared/banks";
    3  import { useEffect, useRef, useState } from "react";
    4  import { NOT_RUNNING } from "./load.ts";
    5  
    6  /** The pause between checks while the app is working on the banks, and before a retry. */
    7  export const BANKS_POLL_MS = 2000;
    8  
    9  export type BankResult =
   10    | { status: "ok"; banks: BankState }
   11    | { status: "locked" }
   12    | { status: "error"; message: string };
   13  
   14  export type BankControls = {
   15    banks: BankState | null;
   16    problem: string | null;
   17    connect(): void;
   18    cancel(): void;
   19    sync(): void;
   20  };
   21  
   22  // FACTORY:BEGIN request-banks
   23  /**
   24   * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
   25   * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
   26   * and body "{}". Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
   27   * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
   28   * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
   29   * rejects.
   30   */
   31  export async function requestBanks(token: string, path: string, post: boolean, signal: AbortSignal): Promise<BankResult> {
   32    try {
   33      const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
   34      if (post) {
   35        init.method = "POST";
   36        init.headers = { ...init.headers, "Content-Type": "application/json" };
   37        init.body = "{}";
   38      }
   39      const response = await fetch(path, init);
   40      if (response.status === 200) {
   41        const banks: BankState = await response.json();
   42        return { status: "ok", banks };
   43      }
   44      if (response.status === 401) {
   45        return { status: "locked" };
   46      }
   47      const text = await response.text();
   48      return { status: "error", message: text };
   49    } catch {
   50      return { status: "error", message: NOT_RUNNING };
   51    }
   52  }
   53  // FACTORY:END request-banks
   54  
   55  // FACTORY:BEGIN use-banks
   56  /**
   57   * A React hook modeled on useChat in chat.ts. In an effect on [token] it loads GET "/api/banks" once
   58   * with requestBanks. Then:
   59   * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
   60   *   later (setTimeout, never setInterval); if "idle", no more requests;
   61   * - "locked": onLocked(), and no more requests;
   62   * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
   63   *   successful reply clears that message;
   64   * - a failed POST (connect, cancel, sync): show its message, and GET "/api/banks" once at once to
   65   *   learn the current state; that message stays until the user's next action is sent (a successful
   66   *   GET does not clear it).
   67   * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
   68   * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
   69   * clears the action message when it is sent. While one action is in flight, further connect or sync
   70   * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
   71   * ignore a reply older than one already applied. At most one timer is pending: starting a request
   72   * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new
   73   * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref
   74   * so a new callback restarts nothing. Call every function through refs or define it so that timers
   75
```

## Turn 2 (tool_calls)

### Thinking

Now let me check the test file to understand what's expected:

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

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Let me implement both functions:

1. **BankRow**: Renders a single bank as an `<li>` with:
   - `<p className="merchant">{bank.name}</p>`
   - `<p className="note">` with either "Last synced {date}" or "Not synced yet"
   - When `bank.error`: `<p role="alert" className="banks-error">{bank.error}</p>`
   - When `skippedAccounts > 0`: `<p className="note">` with the proper pluralized message

2. **BanksSection**: Renders the banks section with:
   - `<section className="banks" aria-labelledby="banks-heading">`
   - `<h2 id="banks-heading">Banks</h2>`
   - Uses `useBanks(token, onLocked)`
   - While `banks` is null: only heading and problem alert
   - When `banks.setup`: setup message, no buttons
   - Otherwise: bank-actions div with Connect/Sync buttons
   - When `banks.linkUrl`: link div with Cancel button
   - When `banks.status === "syncing"`: status message
   - Error alerts for `banks.error` and `problem`
   - When banks have items: `<ul className="rules">` with BankRow components

Let me write both functions now.

### Tool write_function

```
{"marker":"bank-row","code":"// FACTORY:BEGIN bank-row\n/**\n * One bank, as <li> holding, in order:\n * - <p className=\"merchant\">{bank.name}</p>\n * - <p className=\"note\">Last synced {new Date(bank.syncedAt).toLocaleString()}</p>, or the text\n *   \"Not synced yet\" when syncedAt is null (one text node: use a template string);\n * - when bank.error: <p role=\"alert\" className=\"banks-error\">{bank.error}</p>\n * - when skippedAccounts > 0: <p className=\"note\"> with exactly\n *   \"1 account of a kind the app doesn't support\" or \"<n> accounts of a kind the app doesn't support\"\n *   (one template string).\n * The name and errors are only ever React children, never HTML.\n */\nexport function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {\n  return (\n    <li>\n      <p className=\"merchant\">{bank.name}</p>\n      <p className=\"note\">\n        {bank.syncedAt == null\n          ? \"Not synced yet\"\n          : `Last synced ${new Date(bank.syncedAt).toLocaleString()}`}\n      </p>\n      {bank.error != null && <p role=\"alert\" className=\"banks-error\">{bank.error}</p>}\n      {bank.skippedAccounts > 0 && (\n        <p className=\"note\">\n          {bank.skippedAccounts === 1\n            ? \"1 account of a kind the app doesn't support\"\n            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}\n        </p>\n      )}\n    </li>\n  );\n}\n// FACTORY:END bank-row"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"banks-section","code":"// FACTORY:BEGIN banks-section\n/**\n * <section className=\"banks\" aria-labelledby=\"banks-heading\"> with, in order:\n * - <h2 id=\"banks-heading\">Banks</h2>\n * - from {banks, problem, connect, cancel, sync} = useBanks(token, onLocked); while banks is null\n *   only the heading and the problem alert are shown.\n * - when banks.setup: <p className=\"banks-setup\">{banks.setup}</p> and no buttons at all.\n *   Else <div className=\"bank-actions\"> with <button type=\"button\">Connect a bank</button> and, only\n *   when banks.banks has an item, <button type=\"button\">Sync</button>. Both have\n *   aria-disabled={banks.status !== \"idle\"} (never the `disabled` attribute) and their click does\n *   nothing while not idle.\n * - when banks.linkUrl: <div className=\"bank-link\"> with\n *   <a href={banks.linkUrl} target=\"_blank\" rel=\"noopener noreferrer\">Continue to Plaid</a>,\n *   <p>Finish in the Plaid tab, then come back here.</p> and <button type=\"button\">Cancel</button>\n *   (calls cancel(), and focuses the \"Connect a bank\" button through a ref, since this button goes).\n * - when banks.status is \"syncing\": <p role=\"status\">Syncing...</p>\n * - <p role=\"alert\" className=\"banks-error\"> for banks.error, and one for `problem`, each only when\n *   not null.\n * - when banks.banks has an item: <ul className=\"rules\"> with <BankRow key={bank.id} bank={bank} />\n *   for each.\n */\nexport function BanksSection({ token, onLocked }: { token: string; onLocked: () => void }): ReactElement {\n  const { banks, problem, connect, cancel, sync } = useBanks(token, onLocked);\n  const connectButtonRef = useRef<HTMLButtonElement>(null);\n\n  return (\n    <section className=\"banks\" aria-labelledby=\"banks-heading\">\n      <h2 id=\"banks-heading\">Banks</h2>\n      {banks == null && problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {banks != null && banks.setup != null && (\n        <p className=\"banks-setup\">{banks.setup}</p>\n      )}\n      {banks != null && banks.setup == null && (\n        <div className=\"bank-actions\">\n          <button\n            type=\"button\"\n            ref={connectButtonRef}\n            aria-disabled={banks.status !== \"idle\"}\n            onClick={() => {\n              if (banks.status === \"idle\") connect();\n            }}\n          >\n            Connect a bank\n          </button>\n          {banks.banks.length > 0 && (\n            <button\n              type=\"button\"\n              aria-disabled={banks.status !== \"idle\"}\n              onClick={() => {\n                if (banks.status === \"idle\") sync();\n              }}\n            >\n              Sync\n            </button>\n          )}\n        </div>\n      )}\n      {banks != null && banks.linkUrl != null && (\n        <div className=\"bank-link\">\n          <a href={banks.linkUrl} target=\"_blank\" rel=\"noopener noreferrer\">\n            Continue to Plaid\n          </a>\n          <p>Finish in the Plaid tab, then come back here.</p>\n          <button\n            type=\"button\"\n            onClick={() => {\n              cancel();\n              connectButtonRef.current?.focus();\n            }}\n          >\n            Cancel\n          </button>\n        </div>\n      )}\n      {banks != null && banks.status === \"syncing\" && (\n        <p role=\"status\">Syncing...</p>\n      )}\n      {banks != null && banks.error != null && (\n        <p role=\"alert\" className=\"banks-error\">{banks.error}</p>\n      )}\n      {banks != null && problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {banks != null && banks.banks.length > 0 && (\n        <ul className=\"rules\">\n          {banks.banks.map((bank) => (\n            <BankRow key={bank.id} bank={bank} />\n          ))}\n        </ul>\n      )}\n    </section>\n  );\n}\n// FACTORY:END banks-section"}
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
{"marker":"bank-row","code":"/**\n * One bank, as <li> holding, in order:\n * - <p className=\"merchant\">{bank.name}</p>\n * - <p className=\"note\">Last synced {new Date(bank.syncedAt).toLocaleString()}</p>, or the text\n *   \"Not synced yet\" when syncedAt is null (one text node: use a template string);\n * - when bank.error: <p role=\"alert\" className=\"banks-error\">{bank.error}</p>\n * - when skippedAccounts > 0: <p className=\"note\"> with exactly\n *   \"1 account of a kind the app doesn't support\" or \"<n> accounts of a kind the app doesn't support\"\n *   (one template string).\n * The name and errors are only ever React children, never HTML.\n */\nexport function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {\n  return (\n    <li>\n      <p className=\"merchant\">{bank.name}</p>\n      <p className=\"note\">\n        {bank.syncedAt == null\n          ? \"Not synced yet\"\n          : `Last synced ${new Date(bank.syncedAt).toLocaleString()}`}\n      </p>\n      {bank.error != null && <p role=\"alert\" className=\"banks-error\">{bank.error}</p>}\n      {bank.skippedAccounts > 0 && (\n        <p className=\"note\">\n          {bank.skippedAccounts === 1\n            ? \"1 account of a kind the app doesn't support\"\n            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}\n        </p>\n      )}\n    </li>\n  );\n}"}
```

→

```
OK: wrote 31 lines between the bank-row markers; still to write: banks-section
```

### Tool write_function

```
{"marker":"banks-section","code":"/**\n * <section className=\"banks\" aria-labelledby=\"banks-heading\"> with, in order:\n * - <h2 id=\"banks-heading\">Banks</h2>\n * - from {banks, problem, connect, cancel, sync} = useBanks(token, onLocked); while banks is null\n *   only the heading and the problem alert are shown.\n * - when banks.setup: <p className=\"banks-setup\">{banks.setup}</p> and no buttons at all.\n *   Else <div className=\"bank-actions\"> with <button type=\"button\">Connect a bank</button> and, only\n *   when banks.banks has an item, <button type=\"button\">Sync</button>. Both have\n *   aria-disabled={banks.status !== \"idle\"} (never the `disabled` attribute) and their click does\n *   nothing while not idle.\n * - when banks.linkUrl: <div className=\"bank-link\"> with\n *   <a href={banks.linkUrl} target=\"_blank\" rel=\"noopener noreferrer\">Continue to Plaid</a>,\n *   <p>Finish in the Plaid tab, then come back here.</p> and <button type=\"button\">Cancel</button>\n *   (calls cancel(), and focuses the \"Connect a bank\" button through a ref, since this button goes).\n * - when banks.status is \"syncing\": <p role=\"status\">Syncing...</p>\n * - <p role=\"alert\" className=\"banks-error\"> for banks.error, and one for `problem`, each only when\n *   not null.\n * - when banks.banks has an item: <ul className=\"rules\"> with <BankRow key={bank.id} bank={bank} />\n *   for each.\n */\nexport function BanksSection({ token, onLocked }: { token: string; onLocked: () => void }): ReactElement {\n  const { banks, problem, connect, cancel, sync } = useBanks(token, onLocked);\n  const connectButtonRef = useRef<HTMLButtonElement>(null);\n\n  return (\n    <section className=\"banks\" aria-labelledby=\"banks-heading\">\n      <h2 id=\"banks-heading\">Banks</h2>\n      {banks == null && problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {banks != null && banks.setup != null && (\n        <p className=\"banks-setup\">{banks.setup}</p>\n      )}\n      {banks != null && banks.setup == null && (\n        <div className=\"bank-actions\">\n          <button\n            type=\"button\"\n            ref={connectButtonRef}\n            aria-disabled={banks.status !== \"idle\"}\n            onClick={() => {\n              if (banks.status === \"idle\") connect();\n            }}\n          >\n            Connect a bank\n          </button>\n          {banks.banks.length > 0 && (\n            <button\n              type=\"button\"\n              aria-disabled={banks.status !== \"idle\"}\n              onClick={() => {\n                if (banks.status === \"idle\") sync();\n              }}\n            >\n              Sync\n            </button>\n          )}\n        </div>\n      )}\n      {banks != null && banks.linkUrl != null && (\n        <div className=\"bank-link\">\n          <a href={banks.linkUrl} target=\"_blank\" rel=\"noopener noreferrer\">\n            Continue to Plaid\n          </a>\n          <p>Finish in the Plaid tab, then come back here.</p>\n          <button\n            type=\"button\"\n            onClick={() => {\n              cancel();\n              connectButtonRef.current?.focus();\n            }}\n          >\n            Cancel\n          </button>\n        </div>\n      )}\n      {banks != null && banks.status === \"syncing\" && (\n        <p role=\"status\">Syncing...</p>\n      )}\n      {banks != null && banks.error != null && (\n        <p role=\"alert\" className=\"banks-error\">{banks.error}</p>\n      )}\n      {banks != null && problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {banks != null && banks.banks.length > 0 && (\n        <ul className=\"rules\">\n          {banks.banks.map((bank) => (\n            <BankRow key={bank.id} bank={bank} />\n          ))}\n        </ul>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 94 lines between the banks-section markers; all functions written
```

## Stopped: every marker written
