# implement web-section

target: packages/web/src/EmailSection.tsx
markers: inbox-row, connect-form, email-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the relevant context files to understand the types, constants, and helpers available.

### Tool read_file

```
{"path":"packages/web/src/EmailSection.tsx"}
```

→

```
    1  // The "Email" section: the read-only inboxes the agent can search. Addresses and errors are only
    2  // ever React children or attribute values, never HTML.
    3  import { EMAIL_PROVIDERS, type EmailInbox, type EmailProviderId, type InboxStatus } from "@finapp/shared/email";
    4  import { useEffect, useRef, useState, type ReactElement } from "react";
    5  import { useEmail, type ConnectFields } from "./email.ts";
    6  import { formatDateTime } from "./format.ts";
    7  
    8  const STATUS_WORDS: Record<InboxStatus, string> = {
    9    unchecked: "Not checked yet",
   10    ok: "Working",
   11    refused: "Sign-in refused. Connect it again with a new app password.",
   12    unreachable: "Couldn't reach the provider",
   13  };
   14  
   15  // FACTORY:BEGIN inbox-row
   16  /**
   17   * One inbox, as <li> holding:
   18   * - <p className="merchant">{inbox.name}</p>
   19   * - <p className="note">{inbox.address}</p>
   20   * - <p className="note">{STATUS_WORDS[inbox.status]}</p>
   21   * - <p className="note">: `Last checked ${formatDateTime(inbox.checkedAt)}`, or "Never checked"
   22   *   when checkedAt is null (one text node).
   23   * - only when onRemove is given: <button type="button" aria-label={`Remove ${inbox.name}`}>Remove
   24   *   </button>. A click does not remove: it shows, in place of the button,
   25   *   <div className="bank-confirm" role="group" aria-label={`Remove ${inbox.name}?`}> with
   26   *   <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>,
   27   *   <button type="button">Remove inbox</button> (calls onRemove() once and closes the
   28   *   confirmation) and <button type="button">Keep it</button> (closes it). No window.confirm.
   29   */
   30  export function InboxRow({ inbox, onRemove }: { inbox: EmailInbox; onRemove?: () => void }): ReactElement {
   31    throw new Error("not implemented");
   32  }
   33  // FACTORY:END inbox-row
   34  
   35  // FACTORY:BEGIN connect-form
   36  /**
   37   * <form className="email-form"> (submit is prevented) with:
   38   * - <label>Provider <select> with one <option value={id}>{label}</option> per EMAIL_PROVIDERS
   39   * - <label>Email address <input type="email" autoComplete="off" required>
   40   * - <label>App password <input type="password" autoComplete="off" required>
   41   * - <button type="submit" aria-disabled={busy}>Connect</button> (never `disabled`)
   42   * followed, outside the labels, by <p className="note">Use an app password made at your email
   43   * provider, not your normal password.</p> (the form and the note in a fragment).
   44   * On submit: nothing when busy or the address or password is empty; else
   45   * ok = await onConnect({ provider, address, password }), and when ok clear the password and the
   46   * address. On failure both stay. The password is kept only in this component's state: never
   47   * in storage, a URL or a log. The provider starts as "gmail".
   48   */
   49  export function ConnectForm({
   50    busy,
   51    onConnect,
   52  }: {
   53    busy: boolean;
   54    onConnect: (fields: ConnectFields) => Promise<boolean>;
   55  }): ReactElement {
   56    throw new Error("not implemented");
   57  }
   58  // FACTORY:END connect-form
   59  
   60  // FACTORY:BEGIN email-section
   61  /**
   62   * const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision).
   63   * <section className="email" aria-labelledby="email-heading">, in order:
   64   * - <h2 id="email-heading">Email</h2>
   65   * - <p className="note">Connect a separate address that you use only for receipts, not your
   66   *   personal inbox. The agent can read every message in it.</p>
   67   * - <p className="note">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>
   68   *   (each note is one line of text with single spaces)
   69   * - email?.setup: <p className="banks-setup">{email.setup}</p>
   7
```

### Tool read_file

```
{"path":"packages/shared/src/email.ts"}
```

→

```
    1  // The read-only email inboxes: what the dashboard and the server share. No zod.
    2  
    3  /** The providers an inbox can be connected to, in the order they are shown. */
    4  export const EMAIL_PROVIDERS = [
    5    { id: "gmail", label: "Gmail" },
    6    { id: "icloud", label: "iCloud" },
    7    { id: "yahoo", label: "Yahoo" },
    8    { id: "fastmail", label: "Fastmail" },
    9  ] as const;
   10  
   11  export type EmailProviderId = (typeof EMAIL_PROVIDERS)[number]["id"];
   12  export type InboxStatus = "unchecked" | "ok" | "refused" | "unreachable";
   13  
   14  export type EmailInbox = {
   15    id: string;
   16    /** The provider's label, then " 2", " 3" for later inboxes of the same provider. */
   17    name: string;
   18    provider: EmailProviderId;
   19    address: string;
   20    status: InboxStatus;
   21    checkedAt: string | null;
   22  };
   23  
   24  export type EmailState = { sample: boolean; checking: boolean; setup: string | null; inboxes: EmailInbox[] };
```

### Tool read_file

```
{"path":"packages/web/src/email.ts"}
```

→

```
    1  // The Email section's requests and state. Nothing here is ever stored in the browser.
    2  import type { EmailProviderId, EmailState } from "@finapp/shared/email";
    3  import { useEffect, useRef, useState } from "react";
    4  import { NOT_RUNNING } from "./load.ts";
    5  
    6  /** The pause between checks while the app is checking the inboxes, and before a retry. */
    7  export const EMAIL_POLL_MS = 2000;
    8  
    9  export type EmailResult =
   10    | { status: "ok"; email: EmailState }
   11    | { status: "locked" }
   12    | { status: "error"; message: string };
   13  
   14  export type ConnectFields = { provider: EmailProviderId; address: string; password: string };
   15  
   16  export type EmailControls = {
   17    email: EmailState | null;
   18    problem: string | null;
   19    /** True while an action is on its way. */
   20    busy: boolean;
   21    /** Resolves true when the inbox was connected. */
   22    connect(fields: ConnectFields): Promise<boolean>;
   23    check(): void;
   24    remove(inboxId: string): void;
   25  };
   26  
   27  // FACTORY:BEGIN request-email
   28  /**
   29   * One email request. Without `body`: fetch(path, { signal, headers: { Authorization:
   30   * "Bearer <token>" } }). With `body` (a string): also method "POST" and "Content-Type":
   31   * "application/json". Status 200: { status: "ok", email: the reply's JSON }; 401: { status:
   32   * "locked" }; any other status: { status: "error", message: the reply's text }; fetch or reading
   33   * the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never rejects.
   34   */
   35  export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {
   36    try {
   37      const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
   38      if (body !== undefined) {
   39        init.method = "POST";
   40        init.headers = { ...init.headers, "Content-Type": "application/json" };
   41        init.body = body;
   42      }
   43      const response = await fetch(path, init);
   44      if (response.status === 200) {
   45        const email: EmailState = await response.json();
   46        return { status: "ok", email };
   47      }
   48      if (response.status === 401) {
   49        return { status: "locked" };
   50      }
   51      const text = await response.text();
   52      return { status: "error", message: text };
   53    } catch {
   54      return { status: "error", message: NOT_RUNNING };
   55    }
   56  }
   57  // FACTORY:END request-email
   58  
   59  // FACTORY:BEGIN use-email
   60  /**
   61   * A React hook modeled on useBanks in banks.ts.
   62   * - On [token], and once more each time `revision` changes after the first render (not while an
   63   *   action is in flight): GET "/api/email".
   64   * - An "ok" reply sets email; while email.checking is true, GET again EMAIL_POLL_MS later
   65   *   (setTimeout, at most one timer pending), else no more requests.
   66   * - "locked": onLocked(), no more requests.
   67   * - A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the
   68   *   next good reply clears it.
   69   * - A failed action: problem is its message, then GET "/api/email" once; the message stays until
   70   *   the next action is sent.
   71   * - connect(fields) POSTs "/api/email/connect" with JSON.stringify(fields), check() POSTs
   72   *   "/api/email/check" with "{}", remove(inboxId) POSTs "/api/email/remove" with
   73   *   JSON.stringify({ inboxId }). Only one action at a time: while one is in flight the others do
   74   *   nothing (connect resolves false) and `busy` is true. connect resolves true only for "ok".
   75   * Ignore a reply older than one already applied (number the requests). After an await, do
   76   * nothing if the signal is aborted (connect then resolves false). Unmoun
```

## Turn 2 (tool_calls)

### Thinking

Now let me look at the test file to understand what's expected, and also check the BanksSection for style reference.

### Tool read_file

```
{"path":"packages/web/src/email.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC14: the Email section.
    3  import type { EmailInbox, EmailState } from "@finapp/shared/email";
    4  import type { Overview } from "@finapp/shared/overview";
    5  import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { EMAIL_POLL_MS, requestEmail, useEmail } from "./email.ts";
    9  import { ConnectForm, EmailSection, InboxRow } from "./EmailSection.tsx";
   10  import { formatDateTime } from "./format.ts";
   11  import { NOT_RUNNING } from "./load.ts";
   12  
   13  const TOKEN = "ab".repeat(32);
   14  const NOTE = "Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.";
   15  const PROVIDERS_NOTE = "What it reads is sent to Anthropic (Claude) or Google (Gemini).";
   16  const inbox = (more: Partial<EmailInbox> = {}): EmailInbox =>
   17    ({ id: "i1", name: "Gmail", provider: "gmail", address: "r@example.com", status: "ok", checkedAt: "2026-03-01T12:00:00.000Z", ...more });
   18  const state = (more: Partial<EmailState> = {}): EmailState => ({ sample: false, checking: false, setup: null, inboxes: [], ...more });
   19  const json = (value: unknown) => new Response(JSON.stringify(value));
   20  const text = (body: string, status: number) => new Response(body, { status });
   21  
   22  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   23  let replies: Record<string, () => Response | Promise<Response>>;
   24  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);
   25  
   26  beforeEach(() => {
   27    vi.useFakeTimers();
   28    fetchMock.mockReset();
   29    replies = { "/api/email": () => json(state()) };
   30    fetchMock.mockImplementation(async (url) => {
   31      const reply = replies[url];
   32      if (!reply) throw new TypeError("no route");
   33      return reply();
   34    });
   35    vi.stubGlobal("fetch", fetchMock);
   36  });
   37  afterEach(() => {
   38    cleanup();
   39    vi.unstubAllGlobals();
   40    vi.useRealTimers();
   41  });
   42  
   43  const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
   44  async function open(onLocked = () => {}) {
   45    const view = render(<EmailSection token={TOKEN} onLocked={onLocked} />);
   46    await pass();
   47    return view;
   48  }
   49  const button = (name: string) => screen.getByRole("button", { name });
   50  const click = async (name: string) => { fireEvent.click(button(name)); await pass(); };
   51  const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);
   52  const address = () => screen.getByLabelText("Email address") as HTMLInputElement;
   53  const password = () => screen.getByLabelText("App password") as HTMLInputElement;
   54  const fill = (a: string, p: string) => {
   55    fireEvent.change(address(), { target: { value: a } });
   56    fireEvent.change(password(), { target: { value: p } });
   57  };
   58  
   59  describe("requestEmail", () => {
   60    const signal = new AbortController().signal;
   61    it("GETs, and POSTs a body", async () => {
   62      await expect(requestEmail(TOKEN, "/api/email", signal)).resolves.toEqual({ status: "ok", email: state() });
   63      replies["/api/email/check"] = () => json(state());
   64      await requestEmail(TOKEN, "/api/email/check", signal, "{}");
   65      expect(calls("/api/email")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
   66      expect(calls("/api/email")[0]![1].method ?? "GET").toBe("GET");
   67      expect(calls("/api/email/check")[0]![1]).toMatchObject({ method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
   68    });
   69    it("names 401, other errors an
```

### Tool read_file

```
{"path":"packages/web/src/BanksSection.tsx"}
```

→

```
    1  // The "Banks" section: connecting a bank through Plaid and syncing.
    2  import type { ConnectedBank, SlotUse } from "@finapp/shared/banks";
    3  import { useEffect, useRef, useState, type ReactElement } from "react";
    4  import { useBanks } from "./banks.ts";
    5  import { formatDateTime } from "./format.ts";
    6  
    7  /**
    8   * One bank, as <li> holding, in order:
    9   * - <p className="merchant">{bank.name}</p>
   10   * - <p className="note">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text
   11   *   "Not synced yet" when syncedAt is null (one text node: use a template string);
   12   * - when bank.needsSignIn: <p role="alert" className="banks-error">Needs a new sign-in. Its data
   13   *   won't update until you sign in again.</p> (one line of text, single spaces), and then, only if
   14   *   onSignIn is given, <button type="button" aria-label={`Sign in again to ${bank.name}`}
   15   *   aria-disabled={!idle}>Sign in again</button>, whose click calls onSignIn() only when idle.
   16   *   Never the `disabled` attribute.
   17   * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
   18   * - when skippedAccounts > 0: <p className="note"> with exactly
   19   *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
   20   *   (one template string).
   21   * The name and errors are only ever React children or attribute values, never HTML.
   22   */
   23  export function BankRow({
   24    bank,
   25    idle = true,
   26    onSignIn,
   27  }: {
   28    bank: ConnectedBank;
   29    idle?: boolean;
   30    onSignIn?: () => void;
   31  }): ReactElement {
   32    return (
   33      <li>
   34        <p className="merchant">{bank.name}</p>
   35        <p className="note">
   36          {bank.syncedAt == null
   37            ? "Not synced yet"
   38            : `Last synced ${formatDateTime(bank.syncedAt)}`}
   39        </p>
   40        {bank.needsSignIn && (
   41          <>
   42            <p role="alert" className="banks-error">
   43              Needs a new sign-in. Its data won't update until you sign in again.
   44            </p>
   45            {onSignIn != null && (
   46              <button
   47                type="button"
   48                aria-label={`Sign in again to ${bank.name}`}
   49                aria-disabled={!idle}
   50                onClick={() => {
   51                  if (idle) onSignIn();
   52                }}
   53              >
   54                Sign in again
   55              </button>
   56            )}
   57          </>
   58        )}
   59        {bank.error != null && (
   60          <p role="alert" className="banks-error">{bank.error}</p>
   61        )}
   62        {bank.skippedAccounts > 0 && (
   63          <p className="note">
   64            {bank.skippedAccounts === 1
   65              ? "1 account of a kind the app doesn't support"
   66              : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
   67          </p>
   68        )}
   69      </li>
   70    );
   71  }
   72  
   73  /**
   74   * How many of Plaid's permanent slots are used. A fragment of:
   75   * - <p className="note"> with exactly "<used> of <limit> connection slots used." as ONE text node
   76   *   (a template string), for example "0 of 10 connection slots used.";
   77   * - only when used >= limit: <p className="note">Plaid will refuse another bank unless you have
   78   *   upgraded your plan.</p> (one line of text, single spaces).
   79   */
   80  export function SlotCount({ slots }: { slots: SlotUse }): ReactElement {
   81    return (
   82      <>
   83        <p className="note">
   84          {`${slots.used} of ${slots.limit} connection slots used.`}
   85        </p>
   86        {slots.used >= slots.limit && (
   87          <p className="note">Plaid will refuse another bank unless you have upgraded your plan.</p>

```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear understanding of all three functions. Let me implement them one by one.

### 1. InboxRow
- Takes `inbox` and optional `onRemove`
- Shows: merchant name, address, status words, last checked or "Never checked"
- When onRemove is given: a "Remove" button that shows a confirmation dialog
- The confirmation has "Remove inbox" and "Keep it" buttons
- No window.confirm

### 2. ConnectForm
- Form with Provider select, Email address input, App password input, Connect button
- Provider starts as "gmail"
- On submit: prevents default, checks busy/empty fields, calls onConnect
- On success: clears password and address
- On failure: keeps them
- Note about app password

### 3. EmailSection
- Uses useEmail hook
- Shows heading, notes, setup message, sample mode note, ConnectForm (when needed), problem, inboxes list, Check button, checking status

Let me write all three functions.

### Tool write_function

```
{"marker":"inbox-row","code":"export function InboxRow({ inbox, onRemove }: { inbox: EmailInbox; onRemove?: () => void }): ReactElement {\n  const [confirming, setConfirming] = useState(false);\n\n  return (\n    <li>\n      <p className=\"merchant\">{inbox.name}</p>\n      <p className=\"note\">{inbox.address}</p>\n      <p className=\"note\">{STATUS_WORDS[inbox.status]}</p>\n      <p className=\"note\">\n        {inbox.checkedAt == null\n          ? \"Never checked\"\n          : `Last checked ${formatDateTime(inbox.checkedAt)}`}\n      </p>\n      {onRemove != null &&\n        (confirming ? (\n          <div className=\"bank-confirm\" role=\"group\" aria-label={`Remove ${inbox.name}?`}>\n            <p>Remove this inbox from the app? Also revoke the app password at your email provider.</p>\n            <button type=\"button\" onClick={() => { onRemove(); setConfirming(false); }}>\n              Remove inbox\n            </button>\n            <button type=\"button\" onClick={() => setConfirming(false)}>\n              Keep it\n            </button>\n          </div>\n        ) : (\n          <button type=\"button\" aria-label={`Remove ${inbox.name}`} onClick={() => setConfirming(true)}>\n            Remove\n          </button>\n        ))}\n    </li>\n  );\n}"}
```

→

```
OK: wrote 46 lines between the inbox-row markers; still to write: connect-form, email-section
```

## Turn 4 (tool_calls)

### Thinking

Good, inbox-row is done. Now let me write connect-form.

### Tool write_function

```
{"marker":"connect-form","code":"export function ConnectForm({\n  busy,\n  onConnect,\n}: {\n  busy: boolean;\n  onConnect: (fields: ConnectFields) => Promise<boolean>;\n}): ReactElement {\n  const [provider, setProvider] = useState<EmailProviderId>(\"gmail\");\n  const [address, setAddress] = useState(\"\");\n  const [password, setPassword] = useState(\"\");\n\n  const submit = async (e: React.FormEvent) => {\n    e.preventDefault();\n    if (busy || address === \"\" || password === \"\") return;\n    const ok = await onConnect({ provider, address, password });\n    if (ok) {\n      setAddress(\"\");\n      setPassword(\"\");\n    }\n  };\n\n  return (\n    <>\n      <form className=\"email-form\" onSubmit={submit}>\n        <label>\n          Provider\n          <select value={provider} onChange={(e) => setProvider(e.target.value as EmailProviderId)}>\n            {EMAIL_PROVIDERS.map((p) => (\n              <option key={p.id} value={p.id}>\n                {p.label}\n              </option>\n            ))}\n          </select>\n        </label>\n        <label>\n          Email address\n          <input type=\"email\" autoComplete=\"off\" required value={address} onChange={(e) => setAddress(e.target.value)} />\n        </label>\n        <label>\n          App password\n          <input type=\"password\" autoComplete=\"off\" required value={password} onChange={(e) => setPassword(e.target.value)} />\n        </label>\n        <button type=\"submit\" aria-disabled={busy}>\n          Connect\n        </button>\n      </form>\n      <p className=\"note\">Use an app password made at your email provider, not your normal password.</p>\n    </>\n  );\n}"}
```

→

```
OK: wrote 63 lines between the connect-form markers; still to write: email-section
```

## Turn 5 (tool_calls)

### Thinking

Good, connect-form is done. Now let me write email-section.

### Tool write_function

```
{"marker":"email-section","code":"export function EmailSection({\n  token,\n  onLocked,\n  revision,\n}: {\n  token: string;\n  onLocked: () => void;\n  revision?: number;\n}): ReactElement {\n  const { email, problem, busy, connect, check, remove } = useEmail(token, onLocked, revision);\n\n  return (\n    <section className=\"email\" aria-labelledby=\"email-heading\">\n      <h2 id=\"email-heading\">Email</h2>\n      <p className=\"note\">Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.</p>\n      <p className=\"note\">What it reads is sent to Anthropic (Claude) or Google (Gemini).</p>\n      {email?.setup != null && (\n        <p className=\"banks-setup\">{email.setup}</p>\n      )}\n      {email != null && email.sample && (\n        <p className=\"note\">Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.</p>\n      )}\n      {email != null && email.setup == null && (\n        <ConnectForm busy={busy} onConnect={connect} />\n      )}\n      {problem != null && (\n        <p role=\"alert\" className=\"banks-error\">{problem}</p>\n      )}\n      {email != null && email.inboxes.length > 0 && (\n        <>\n          <ul className=\"rules\">\n            {email.inboxes.map((inbox) => (\n              <InboxRow\n                key={inbox.id}\n                inbox={inbox}\n                onRemove={email.sample || email.setup != null ? undefined : () => remove(inbox.id)}\n              />\n            ))}\n          </ul>\n          <button type=\"button\" aria-disabled={email.checking || busy} onClick={() => {\n            if (!email.checking && !busy) check();\n          }}>\n            Check\n          </button>\n        </>\n      )}\n      {email != null && email.checking && (\n        <p role=\"status\">Checking...</p>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 71 lines between the email-section markers; all functions written
```

## Stopped: every marker written
