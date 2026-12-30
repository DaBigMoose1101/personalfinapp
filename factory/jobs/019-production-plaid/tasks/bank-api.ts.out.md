# implement bank-api.ts

target: packages/server/src/bank-api.ts
markers: bank-connections-report

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/server/src/bank-api.ts`
2. Marker: `bank-connections-report`
3. I need to implement the `bankConnectionsReport` function

The function signature is:
```ts
export function bankConnectionsReport(banks: Banks | undefined): BankConnections
```

The doc comment tells me:
- If `banks` is undefined (sample mode): return `{ available: false, status: "idle", setup: null, banks: [] }`
- Otherwise: call `banks.state()` and return `{ available: true, status, setup, banks: [...] }`
- Each bank in the returned array should have: `{ needsSignIn, lastSyncedAt: syncedAt, problem: error, untrusted: { name: cleanBankText(name) } }`
- Only these keys, no bank id, linkUrl, signInBankId, slots, etc.

Let me read the target file to understand the types and imports.

### Tool read_file

```
{"path":"packages/server/src/bank-api.ts"}
```

→

```
    1  // The bank routes' work, apart from HTTP.
    2  import { chatEmptyInput, signInInput } from "@finapp/shared/agent-inputs";
    3  import { cleanBankText } from "@finapp/shared/bank-text";
    4  import { BankError, type Banks } from "./banks.ts";
    5  
    6  /** What the agent's GET replies. Never holds a link or a token. */
    7  export type BankConnections = {
    8    available: boolean;
    9    status: "idle" | "connecting" | "syncing";
   10    setup: string | null;
   11    banks: { needsSignIn: boolean; lastSyncedAt: string | null; problem: string | null; untrusted: { name: string } }[];
   12  };
   13  
   14  export type BankReply = { status: 200 | 400 | 404 | 409 | 502; body: string };
   15  
   16  /** The bank routes and the one method each accepts (GET includes HEAD). */
   17  export const BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   18    ["/api/banks", "GET"],
   19    ["/api/banks/connect", "POST"],
   20    ["/api/banks/cancel", "POST"],
   21    ["/api/banks/sync", "POST"],
   22    ["/api/banks/sign-in", "POST"],
   23  ]);
   24  
   25  export const AGENT_CONNECTIONS_PATH = "/api/agent/bank-connections";
   26  /** The agent's bank routes and the one method each accepts (GET includes HEAD). */
   27  export const AGENT_BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   28    [AGENT_CONNECTIONS_PATH, "GET"],
   29  ]);
   30  
   31  /**
   32   * Answers one of BANK_ROUTES whose method and token have been checked. A 200 body is
   33   * JSON.stringify of the BankState.
   34   * - "/api/banks": banks.state() (`text` is ignored).
   35   * - "/api/banks/connect", "/cancel", "/sync": JSON.parse(text) fails, or chatEmptyInput.safeParse
   36   *   (it accepts only {}) fails: 400 "Invalid input" (never echo any of the input). Then connect:
   37   *   await banks.connect(); cancel: banks.cancel(); sync: banks.sync({ refresh: true }).
   38   * - "/api/banks/sign-in": the same, but with signInInput ({ bankId }); then
   39   *   await banks.signIn(bankId).
   40   * - a BankError thrown or rejected: its status, and its message as the body.
   41   * - any other path: 404 "Not found". Other errors are not caught.
   42   */
   43  export async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {
   44    if (path === "/api/banks") {
   45      return { status: 200, body: JSON.stringify(banks.state()) };
   46    }
   47  
   48    if (path === "/api/banks/connect" || path === "/api/banks/cancel" || path === "/api/banks/sync") {
   49      let parsed: unknown;
   50      try {
   51        parsed = JSON.parse(text);
   52      } catch {
   53        return { status: 400, body: "Invalid input" };
   54      }
   55      const parsedResult = chatEmptyInput.safeParse(parsed);
   56      if (!parsedResult.success) {
   57        return { status: 400, body: "Invalid input" };
   58      }
   59  
   60      try {
   61        if (path === "/api/banks/connect") {
   62          return { status: 200, body: JSON.stringify(await banks.connect()) };
   63        }
   64        if (path === "/api/banks/cancel") {
   65          return { status: 200, body: JSON.stringify(banks.cancel()) };
   66        }
   67        // path === "/api/banks/sync"
   68        return { status: 200, body: JSON.stringify(banks.sync({ refresh: true })) };
   69      } catch (error) {
   70        if (error instanceof BankError) {
   71          return { status: error.status, body: error.message };
   72        }
   73        throw error;
   74      }
   75    }
   76  
   77    if (path === "/api/banks/sign-in") {
   78      let parsed: unknown;
   79      try {
   80        parsed = JSON.parse(text);
   81      } catch {
   82        return { status: 400, body: "Invalid input" };
   83      }
   84      const parsedResult = signInInput.safeParse(parsed);
   85      if (!parsedResult.success) {
   86        return { status: 400, body: "Invalid input" };
   87 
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
   12    /** The bank's login expired: it won't update until the user signs in again. */
   13    needsSignIn: boolean;
   14  };
   15  
   16  export type BankState = {
   17    status: "idle" | "connecting" | "syncing";
   18    /** What the user must fix before banks can be used, or null. */
   19    setup: string | null;
   20    /** The Plaid Hosted Link page, only while connecting. */
   21    linkUrl: string | null;
   22    /** The bank a sign-in renewal is under way for, only while connecting; null for a new bank. */
   23    signInBankId: string | null;
   24    banks: ConnectedBank[];
   25    error: string | null;
   26    /** Plaid's permanent connection slots, or null where they are not counted (the sandbox). */
   27    slots: SlotUse | null;
   28  };
   29  
   30  export type SlotUse = { used: number; limit: 10 };
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the types:

- `BankConnections` (from bank-api.ts):
  - `available: boolean`
  - `status: "idle" | "connecting" | "syncing"`
  - `setup: string | null`
  - `banks: { needsSignIn: boolean; lastSyncedAt: string | null; problem: string | null; untrusted: { name: string } }[]`

- `BankState` (from banks.ts):
  - `status: "idle" | "connecting" | "syncing"`
  - `setup: string | null`
  - `linkUrl: string | null`
  - `signInBankId: string | null`
  - `banks: ConnectedBank[]`
  - `error: string | null`
  - `slots: SlotUse | null`

- `ConnectedBank`:
  - `id: string`
  - `name: string`
  - `syncedAt: string | null`
  - `skippedAccounts: number`
  - `error: string | null`
  - `needsSignIn: boolean`

So the function needs to:
1. If `banks` is undefined, return `{ available: false, status: "idle", setup: null, banks: [] }`
2. Otherwise, call `banks.state()` and return `{ available: true, status, setup, banks: [...] }` where each bank is mapped from `ConnectedBank` to the `BankConnections` bank format, using only:
   - `needsSignIn` from the ConnectedBank
   - `lastSyncedAt: syncedAt` from the ConnectedBank
   - `problem: error` from the ConnectedBank
   - `untrusted: { name: cleanBankText(name) }` from the ConnectedBank

Let me also check the test file to understand what's expected.

### Tool read_file

```
{"path":"packages/server/src/banks-agent-http.test.ts"}
```

→

```
    1  // Spec 018, AC6, AC7 and AC10: the agent's two bank routes, with a hand-made Banks and then the real one.
    2  import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { BankState } from "@finapp/shared/banks";
    7  import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { BankError, createBanks, type Banks } from "./banks.ts";
    9  import { account, page, snapshot, startFakePlaid, transaction } from "./fake-plaid.ts";
   10  import { createPlaidClient } from "./plaid-client.ts";
   11  import { currentRevision } from "./queue.ts";
   12  import { startServer, type RunningServer } from "./server.ts";
   13  
   14  const TOKEN = "a1".repeat(32);
   15  const AGENT = "b2".repeat(32);
   16  const LINK = "https://secure.plaid.com/hl/again";
   17  const CONNECTIONS = "/api/agent/bank-connections";
   18  const SIGN_IN = "/api/agent/bank-sign-in";
   19  
   20  const bank = { id: "item1", name: "Plat\u0007ypus 123456789", syncedAt: "2026-03-01T00:00:00.000Z", skippedAccounts: 1, error: "Couldn't reach Plaid. Try again.", needsSignIn: true };
   21  const IDLE: BankState = { status: "idle", setup: null, linkUrl: null, signInBankId: null, banks: [bank], error: "MARK-section", slots: { used: 1, limit: 10 } };
   22  const WAITING: BankState = { ...IDLE, status: "connecting", linkUrl: LINK, signInBankId: "item1", error: null };
   23  
   24  const banks = {
   25    state: vi.fn(() => WAITING),
   26    connect: vi.fn(async () => IDLE),
   27    signIn: vi.fn(async (_bankId: string) => WAITING),
   28    cancel: vi.fn(() => IDLE),
   29    sync: vi.fn((_options: { refresh: boolean }) => IDLE),
   30    close: vi.fn(async () => {}),
   31  } satisfies Banks;
   32  
   33  let base: string;
   34  let webRoot: string;
   35  let server: RunningServer;
   36  let sample: RunningServer;
   37  
   38  beforeAll(async () => {
   39    base = await mkdtemp(join(tmpdir(), "finapp-banks-agent-"));
   40    webRoot = join(base, "dist");
   41    await mkdir(webRoot);
   42    await writeFile(join(webRoot, "index.html"), "x");
   43    server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT, dir: base, banks } });
   44    sample = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT, dir: base } });
   45  });
   46  afterAll(async () => {
   47    await server.close();
   48    await sample.close();
   49    await rm(base, { recursive: true, force: true });
   50  });
   51  beforeEach(() => vi.clearAllMocks());
   52  
   53  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   54  function call(
   55    path: string,
   56    options: { method?: string; token?: string | null; body?: string; headers?: Record<string, string>; on?: RunningServer } = {},
   57  ): Promise<Reply> {
   58    const token = options.token === undefined ? AGENT : options.token;
   59    const headers = { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...options.headers };
   60    return new Promise((done, fail) => {
   61      const req = request(
   62        { host: "127.0.0.1", port: (options.on ?? server).port, path, method: options.method ?? "GET", headers, agent: false },
   63        (res) => {
   64          const chunks: Buffer[] = [];
   65          res.on("data", (c: Buffer) => chunks.push(c));
   66          res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
   67        },
   68      );
   69      req.on("error", fail);
   70      req.end(options.body);
   71    });
   72  }
   73  const nothingCalled = () => {
   74    for (const fn of [banks.state, banks.connect, banks.signIn, banks.cancel, banks.sync]) expect(fn).not.toHaveBeenCalled();
   75  };

```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Let me implement the function:

1. If `banks` is undefined, return `{ available: false, status: "idle", setup: null, banks: [] }`
2. Otherwise, call `banks.state()` and return:
   - `available: true`
   - `status`: from state.status
   - `setup`: from state.setup
   - `banks`: mapped from state.banks (ConnectedBank[]) to the BankConnections bank format

Each bank mapping:
- `needsSignIn`: from connectedBank.needsSignIn
- `lastSyncedAt`: from connectedBank.syncedAt
- `problem`: from connectedBank.error
- `untrusted: { name: cleanBankText(connectedBank.name) }`

The test at line 119 shows:
```ts
banks: [{ needsSignIn: true, lastSyncedAt: "2026-03-01T00:00:00.000Z", problem: "Couldn't reach Plaid. Try again.", untrusted: { name: "Plat ypus [number]" } }]
```

And the bank name in the test is `"Plat\u0007ypus 123456789"` which gets cleaned to `"Plat ypus [number]"`.

Let me write the function.

### Tool write_function

```
{"marker":"bank-connections-report","code":"// FACTORY:BEGIN bank-connections-report\n/**\n * What the agent may know about the banks: how fresh the stored data is. `banks` is undefined in\n * sample mode: return { available: false, status: \"idle\", setup: null, banks: [] }. Else from\n * banks.state() only (no other call, no Plaid request): { available: true, status, setup, banks:\n * one per state bank, in order: { needsSignIn, lastSyncedAt: syncedAt, problem: error,\n * untrusted: { name: cleanBankText(name) } } }. Exactly these keys: never a bank id, linkUrl,\n * signInBankId, slots or any other field.\n */\nexport function bankConnectionsReport(banks: Banks | undefined): BankConnections {\n  if (banks === undefined) {\n    return { available: false, status: \"idle\", setup: null, banks: [] };\n  }\n\n  const state = banks.state();\n  return {\n    available: true,\n    status: state.status,\n    setup: state.setup,\n    banks: state.banks.map((b) => ({\n      needsSignIn: b.needsSignIn,\n      lastSyncedAt: b.syncedAt,\n      problem: b.error,\n      untrusted: { name: cleanBankText(b.name) },\n    })),\n  };\n}\n// FACTORY:END bank-connections-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write it again without them.

### Tool write_function

```
{"marker":"bank-connections-report","code":"/**\n * What the agent may know about the banks: how fresh the stored data is. `banks` is undefined in\n * sample mode: return { available: false, status: \"idle\", setup: null, banks: [] }. Else from\n * banks.state() only (no other call, no Plaid request): { available: true, status, setup, banks:\n * one per state bank, in order: { needsSignIn, lastSyncedAt: syncedAt, problem: error,\n * untrusted: { name: cleanBankText(name) } } }. Exactly these keys: never a bank id, linkUrl,\n * signInBankId, slots or any other field.\n */\nexport function bankConnectionsReport(banks: Banks | undefined): BankConnections {\n  if (banks === undefined) {\n    return { available: false, status: \"idle\", setup: null, banks: [] };\n  }\n\n  const state = banks.state();\n  return {\n    available: true,\n    status: state.status,\n    setup: state.setup,\n    banks: state.banks.map((b) => ({\n      needsSignIn: b.needsSignIn,\n      lastSyncedAt: b.syncedAt,\n      problem: b.error,\n      untrusted: { name: cleanBankText(b.name) },\n    })),\n  };\n}"}
```

→

```
OK: wrote 26 lines between the bank-connections-report markers; all functions written
```

## Stopped: every marker written
