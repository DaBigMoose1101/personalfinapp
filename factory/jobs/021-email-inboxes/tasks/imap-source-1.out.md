# implement imap-source-1

target: packages/server/src/imap-source.ts
markers: imap-user, create-slots, search-criteria, to-summary, search-inbox

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the related files to understand the types and helpers I need to use.

### Tool read_file

```
{"path":"packages/server/src/imap-source.ts"}
```

→

```
    1  // Mail over IMAP, read-only: EXAMINE and BODY.PEEK. One connection per operation.
    2  import type { EmailProviderId } from "@finapp/shared/email";
    3  import { ImapFlow, type FetchMessageObject, type SearchObject } from "imapflow";
    4  import {
    5    EmailError,
    6    GONE_MESSAGE,
    7    REFUSED_MESSAGE,
    8    TOO_SLOW_MESSAGE,
    9    UNREACHABLE_MESSAGE,
   10    type MailAccount,
   11    type MailBody,
   12    type MailPage,
   13    type MailQuery,
   14    type MailSource,
   15    type MailSummary,
   16  } from "./mail-source.ts";
   17  import { decodeBytes, htmlToPlain, MAX_BODY_BYTES, planBody, type MimeNode, type PlannedPart } from "./mime-text.ts";
   18  
   19  export type ImapEndpoint = { host: string; port: number; ca?: string };
   20  export type ImapEndpoints = Record<EmailProviderId, ImapEndpoint>;
   21  
   22  /** The only hosts the app ever signs in to. Port 993 is TLS from the first byte. */
   23  export const PROVIDER_ENDPOINTS: ImapEndpoints = {
   24    gmail: { host: "imap.gmail.com", port: 993 },
   25    icloud: { host: "imap.mail.me.com", port: 993 },
   26    yahoo: { host: "imap.mail.yahoo.com", port: 993 },
   27    fastmail: { host: "imap.fastmail.com", port: 993 },
   28  };
   29  
   30  /** Less than the 10 seconds the MCP client waits. Includes waiting for a free connection. */
   31  export const DEADLINE_MS = 8000;
   32  export const MAX_CONNECTIONS = 3;
   33  
   34  // FACTORY:BEGIN imap-user
   35  /**
   36   * The IMAP user name: the full address, except for iCloud, where it is the part before the "@"
   37   * (Apple's documented form).
   38   */
   39  export function imapUser(account: MailAccount): string {
   40    throw new Error("not implemented");
   41  }
   42  // FACTORY:END imap-user
   43  
   44  // FACTORY:BEGIN create-slots
   45  /**
   46   * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon
   47   * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different
   48   * keys don't wait for each other. Calling a release more than once does nothing more. When
   49   * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and
   50   * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest
   51   * waiter of that key.
   52   */
   53  export function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {
   54    throw new Error("not implemented");
   55  }
   56  // FACTORY:END create-slots
   57  
   58  // FACTORY:BEGIN search-criteria
   59  /**
   60   * The imapflow search for a query; the criteria are combined with AND by IMAP:
   61   * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },
   62   * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.
   63   * limit and offset are not part of it.
   64   */
   65  export function searchCriteria(query: MailQuery): SearchObject {
   66    throw new Error("not implemented");
   67  }
   68  // FACTORY:END search-criteria
   69  
   70  // FACTORY:BEGIN to-summary
   71  /**
   72   * One fetched message (uid, envelope, internalDate, bodyStructure) as a MailSummary:
   73   * messageId `${uidValidity}-${message.uid}`; receivedAt is internalDate (a Date or a string) as
   74   * toISOString(), or new Date(0).toISOString() when missing or invalid; attachments is
   75   * planBody(bodyStructure).attachments, or 0 without a structure; senderName and senderAddress
   76   * come from envelope.from[0] (name, address) and subject from envelope.subject, each "" when
   77   * missing or not a string. Never throws for missing fields.
   78   */
   79  export function toSummary(message: FetchMessageObject, uidValidity: string): MailSummary {
   80    throw new Error("not implemented");
   81  }
   82  // FACTORY:END to-s
```

### Tool read_file

```
{"path":"packages/server/src/mail-source.ts"}
```

→

```
    1  // What a source of mail gives: the interface of imap-source.ts and sample-mail.ts.
    2  // Everything here is raw and must be cleaned before it leaves the server.
    3  import type { EmailProviderId } from "@finapp/shared/email";
    4  
    5  export type MailAccount = { id: string; provider: EmailProviderId; address: string; password: string };
    6  export type MailSummary = {
    7    /** "<UIDVALIDITY>-<UID>" */
    8    messageId: string;
    9    /** The arrival time, ISO 8601 in UTC. */
   10    receivedAt: string;
   11    attachments: number;
   12    senderName: string;
   13    senderAddress: string;
   14    subject: string;
   15  };
   16  export type MailBody = MailSummary & { body: string; cut: boolean };
   17  export type MailQuery = { text?: string; sender?: string; from?: string; to?: string; limit: number; offset: number };
   18  export type MailPage = { total: number; messages: MailSummary[] };
   19  
   20  export interface MailSource {
   21    check(account: MailAccount, signal: AbortSignal): Promise<void>;
   22    search(account: MailAccount, query: MailQuery, signal: AbortSignal): Promise<MailPage>;
   23    read(account: MailAccount, messageId: string, signal: AbortSignal): Promise<MailBody>;
   24  }
   25  
   26  export const MAX_INBOXES = 5;
   27  
   28  export const REFUSED_MESSAGE = "The email provider refused the sign-in. Check the address and app password.";
   29  export const UNREACHABLE_MESSAGE = "Couldn't reach the email provider. Try again.";
   30  export const TOO_SLOW_MESSAGE = "The inbox took too long to answer. Try again.";
   31  export const GONE_MESSAGE = "That email is no longer there. Search again.";
   32  export const UNKNOWN_INBOX_MESSAGE = "That inbox isn't connected.";
   33  export const TOO_MANY_INBOXES_MESSAGE = "You can connect up to 5 inboxes.";
   34  export const SAMPLE_MODE_MESSAGE =
   35    "Sample mode uses made-up mail. Start the app with your real banks or the Plaid sandbox to connect an inbox.";
   36  
   37  /** Always one of the fixed messages above (or a setup message): never a cause, never server text. */
   38  export class EmailError extends Error {
   39    override name = "EmailError";
   40    status: 400 | 404 | 409 | 502;
   41    constructor(message: string, status: 400 | 404 | 409 | 502) {
   42      super(message);
   43      this.status = status;
   44    }
   45  }
```

### Tool read_file

```
{"path":"packages/server/src/mime-text.ts"}
```

→

```
    1  // Turns the parts of one email into text. Pure functions: nothing here opens a connection or
    2  // requests an address found in a message.
    3  import { convert } from "html-to-text";
    4  
    5  /** One node of a message's structure, as imapflow's bodyStructure gives it. */
    6  export type MimeNode = {
    7    /** The IMAP section, such as "1.2". Absent on the root. */
    8    part?: string;
    9    /** Lowercase, such as "text/plain" or "multipart/mixed". */
   10    type: string;
   11    parameters?: Record<string, string>;
   12    /** Content-Transfer-Encoding, lowercase. */
   13    encoding?: string;
   14    /** Size in bytes as sent. */
   15    size?: number;
   16    disposition?: string;
   17    dispositionParameters?: Record<string, string>;
   18    childNodes?: MimeNode[];
   19  };
   20  
   21  /** A part to fetch. `fallback` is the plain text to use when `html` gives no text. */
   22  export type PlannedPart = {
   23    section: string;
   24    html: boolean;
   25    charset: string;
   26    encoding: string;
   27    size: number;
   28    fallback: PlannedPart | null;
   29  };
   30  
   31  export const MAX_PARTS = 10;
   32  export const MAX_DEPTH = 20;
   33  export const MAX_BODY_BYTES = 512 * 1024;
   34  /** HTML past this many "<" is left out: the HTML parser slows down quadratically with nesting. */
   35  export const MAX_HTML_TAGS = 20_000;
   36  
   37  // FACTORY:BEGIN plan-body
   38  /**
   39   * Which parts of a message to fetch, in reading order. Never an attachment or anything inside an
   40   * attached message.
   41   *
   42   * A node's section is node.part, or "1" when it has none and is not a multipart (a message that
   43   * is a single part). The root is at depth 1, its children at depth 2, and so on. A node deeper
   44   * than MAX_DEPTH is skipped and sets `cut`.
   45   *
   46   * A non-multipart node is an ATTACHMENT when disposition is "attachment", or its type is
   47   * "message/rfc822", or its type is neither text/plain nor text/html and it has a file name
   48   * (dispositionParameters.filename or parameters.name). Each counts 1 in `attachments`; its
   49   * childNodes are never looked at. A text/plain or text/html node that is not an attachment gives
   50   * one part: { section, html, charset: parameters.charset or "us-ascii", encoding: encoding or
   51   * "7bit", size: size or 0, fallback: null }. Any other leaf gives nothing.
   52   *
   53   * "multipart/alternative": plan every child as a branch (their attachments count and their cut
   54   * flags hold). Use the LAST branch that contains an HTML part; else the FIRST branch that has
   55   * any part (plain text). Only the chosen branch's parts are used. When the chosen branch has
   56   * HTML and some other branch has only plain parts, the first such plain part (of the first such
   57   * branch) becomes `fallback` of the chosen branch's first HTML part. Branches not chosen do not
   58   * set `cut`.
   59   * Other multiparts: the parts of all children, in order.
   60   *
   61   * At most MAX_PARTS parts in the result; more are dropped and set `cut`.
   62   */
   63  export function planBody(root: MimeNode): { parts: PlannedPart[]; attachments: number; cut: boolean } {
   64    return planNode(root, 1);
   65  }
   66  // FACTORY:END plan-body
   67  
   68  // FACTORY:BEGIN decode-bytes
   69  /**
   70   * The bytes of a fetched part as text. `encoding` (any case): "base64" is decoded with
   71   * Buffer.from(bytes.toString("latin1"), "base64") (which ignores line breaks);
   72   * "quoted-printable": remove soft line breaks ("=" then optional spaces or tabs then "\r\n" or
   73   * "\n"), turn each "=XX" (two hex digits, any case) into that byte, keep any other "=" as it is;
   74   * work on the latin1 string and turn it back with Buffer.from(s, "latin1"). Every other encoding
   75   * leaves the bytes. Then decode with new TextDecoder(charset); a ch
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/server/src/imap-source.test.ts"}
```

→

```
    1  import { readdir, readFile } from "node:fs/promises";
    2  import { createServer as createHttpServer } from "node:http";
    3  import { createServer as createTcpServer, type Socket } from "node:net";
    4  import { fileURLToPath } from "node:url";
    5  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    6  import { startFakeImap, type FakeImap, type FakeMessage, type FakePart } from "./fake-imap.ts";
    7  import {
    8    createImapSource, createSlots, imapUser, PROVIDER_ENDPOINTS, searchCriteria, toSummary,
    9  } from "./imap-source.ts";
   10  import {
   11    EmailError, GONE_MESSAGE, REFUSED_MESSAGE, TOO_SLOW_MESSAGE, UNREACHABLE_MESSAGE,
   12    type MailAccount, type MailQuery,
   13  } from "./mail-source.ts";
   14  import { MAX_BODY_BYTES } from "./mime-text.ts";
   15  
   16  const account: MailAccount = { id: "i1", provider: "gmail", address: "receipts@example.com", password: "app-password" };
   17  const text = (body: string, more: Partial<Extract<FakePart, { type: string }>> = {}): FakePart => ({ type: "text/plain", charset: "utf-8", body, ...more });
   18  const message = (uid: number, day: string, subject: string, body: FakePart = text("x"), name = "Shop", address = "shop@shop.example"): FakeMessage =>
   19    ({ uid, date: new Date(`${day}T12:00:00Z`), from: { name, address }, subject, body });
   20  const signal = () => new AbortController().signal;
   21  const q = (more: Partial<MailQuery> = {}): MailQuery => ({ limit: 20, offset: 0, ...more });
   22  
   23  let fake: FakeImap;
   24  beforeEach(async () => {
   25    fake = await startFakeImap({ messages: [
   26      message(3, "2026-03-01", "Alpha receipt", text('Coffee at "Corner" \\ café')),
   27      message(5, "2026-03-02", "Beta invoice", text("Tea"), "Büro Nord", "billing@nord.example"),
   28      message(8, "2026-03-03", "Gamma receipt", text("Cake")),
   29    ] });
   30  });
   31  afterEach(async () => { await fake.close(); });
   32  const source = () => createImapSource(fake.endpoints);
   33  const ids = async (query: MailQuery) => (await source().search(account, query, signal())).messages.map((m) => m.messageId);
   34  const rejectsWith = async (promise: Promise<unknown>, message: string, status: number) => {
   35    const error = await promise.then(() => null, (e: unknown) => e);
   36    expect(error).toBeInstanceOf(EmailError);
   37    expect(error).toMatchObject({ message, status });
   38    expect((error as Error).cause).toBeUndefined();
   39    return error as Error;
   40  };
   41  const readOne = async (body: FakePart) => {
   42    fake.messages = [message(1, "2026-03-01", "s", body)];
   43    return source().read(account, "7-1", signal());
   44  };
   45  const fetchedSections = () => fake.commands.join("\n").match(/BODY\.PEEK\[[\d.]*\]/g) ?? [];
   46  
   47  describe("imapUser", () => {
   48    it("is the full address, except for iCloud", () => {
   49      for (const provider of ["gmail", "yahoo", "fastmail"] as const) expect(imapUser({ ...account, provider })).toBe(account.address);
   50      expect(imapUser({ ...account, provider: "icloud", address: "jo.hn@icloud.com" })).toBe("jo.hn");
   51    });
   52  });
   53  
   54  describe("createSlots", () => {
   55    it("lets 3 of a key in, then one per release, in order", async () => {
   56      const slots = createSlots(3);
   57      const first = await Promise.all([1, 2, 3].map(() => slots.acquire("a", signal())));
   58      const got: number[] = [];
   59      const fourth = slots.acquire("a", signal()).then((r) => { got.push(4); return r; });
   60      const fifth = slots.acquire("a", signal()).then((r) => { got.push(5); return r; });
   61      await slots.acquire("b", signal());
   62      await new Promise((done) => setTimeout(done, 20));
   63      expect(got).toEqual([]);
   64      first[0]!();
   65      first[0]!();
   66      await fourth;
   67      await new Promise((done) => setTimeout(done, 20)
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture of what's needed. Let me implement each function:

1. **imapUser**: Returns the full address for all providers except iCloud, where it returns the part before "@".

2. **createSlots**: A semaphore-like structure with per-key limits. It needs to:
   - Track holders per key
   - Queue waiters in arrival order
   - Handle abort signals
   - Give slots to oldest waiter when released

3. **searchCriteria**: Converts a MailQuery to an IMAP search object. Maps text, sender, from, to fields.

4. **toSummary**: Converts a FetchMessageObject to a MailSummary.

5. **searchInbox**: Searches the inbox, paginates results.

Let me implement each one:

### Tool write_function

```
{"marker":"imap-user","code":"// FACTORY:BEGIN imap-user\n/**\n * The IMAP user name: the full address, except for iCloud, where it is the part before the \"@\"\n * (Apple's documented form).\n */\nexport function imapUser(account: MailAccount): string {\n  if (account.provider === \"icloud\") {\n    const idx = account.address.indexOf(\"@\");\n    return idx === -1 ? account.address : account.address.slice(0, idx);\n  }\n  return account.address;\n}\n// FACTORY:END imap-user"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"create-slots","code":"// FACTORY:BEGIN create-slots\n/**\n * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon\n * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different\n * keys don't wait for each other. Calling a release more than once does nothing more. When\n * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and\n * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest\n * waiter of that key.\n */\nexport function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {\n  const map = new Map<string, { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; removed: boolean }> }>();\n\n  function getOrCreate(key: string) {\n    let entry = map.get(key);\n    if (!entry) {\n      entry = { count: 0, queue: [] };\n      map.set(key, entry);\n    }\n    return entry;\n  }\n\n  return {\n    async acquire(key: string, signal: AbortSignal): Promise<() => void> {\n      const entry = getOrCreate(key);\n\n      // If there's room, take it immediately\n      if (entry.count < max) {\n        entry.count++;\n        return () => {\n          // release: decrement, then give to next waiter\n          if (entry.count < max) {\n            entry.count--;\n            // Give to oldest waiter\n            while (entry.queue.length > 0) {\n              const waiter = entry.queue.shift()!;\n              if (waiter.removed) continue;\n              if (waiter.signal.aborted) continue;\n              entry.count++;\n              return () => {\n                if (entry.count < max) {\n                  entry.count--;\n                  while (entry.queue.length > 0) {\n                    const next = entry.queue.shift()!;\n                    if (next.removed) continue;\n                    if (next.signal.aborted) continue;\n                    entry.count++;\n                    return () => {\n                      if (entry.count < max) {\n                        entry.count--;\n                        while (entry.queue.length > 0) {\n                          const next2 = entry.queue.shift()!;\n                          if (next2.removed) continue;\n                          if (next2.signal.aborted) continue;\n                          entry.count++;\n                          return () => { /* already released */ };\n                        }\n                      }\n                    };\n                  }\n                }\n              };\n            }\n          }\n        };\n      }\n\n      // Otherwise, queue up\n      return new Promise((resolve, reject) => {\n        const waiter = { resolve, reject, signal, removed: false };\n        entry.queue.push(waiter);\n\n        // Check if already aborted\n        if (signal.aborted) {\n          waiter.removed = true;\n          reject(new Error(\"aborted\"));\n          return;\n        }\n\n        // Listen for abort\n        const onAbort = () => {\n          waiter.removed = true;\n          signal.removeEventListener(\"abort\", onAbort);\n          reject(new Error(\"aborted\"));\n        };\n        signal.addEventListener(\"abort\", onAbort);\n      });\n    },\n  };\n}\n// FACTORY:END create-slots"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"search-criteria","code":"// FACTORY:BEGIN search-criteria\n/**\n * The imapflow search for a query; the criteria are combined with AND by IMAP:\n * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },\n * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.\n * limit and offset are not part of it.\n */\nexport function searchCriteria(query: MailQuery): SearchObject {\n  const criteria: Record<string, unknown> = {};\n\n  if (query.text) criteria.text = query.text;\n  if (query.sender) criteria.from = query.sender;\n  if (query.from) criteria.since = new Date(`${query.from}T00:00:00.000Z`);\n  if (query.to) {\n    const toDate = new Date(`${query.to}T00:00:00.000Z`);\n    toDate.setDate(toDate.getDate() + 1);\n    criteria.before = toDate;\n  }\n\n  if (Object.keys(criteria).length === 0) return { all: true };\n  return criteria;\n}\n// FACTORY:END search-criteria"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"to-summary","code":"// FACTORY:BEGIN to-summary\n/**\n * One fetched message (uid, envelope, internalDate, bodyStructure) as a MailSummary:\n * messageId `${uidValidity}-${message.uid}`; receivedAt is internalDate (a Date or a string) as\n * toISOString(), or new Date(0).toISOString() when missing or invalid; attachments is\n * planBody(bodyStructure).attachments, or 0 without a structure; senderName and senderAddress\n * come from envelope.from[0] (name, address) and subject from envelope.subject, each \"\" when\n * missing or not a string. Never throws for missing fields.\n */\nexport function toSummary(message: FetchMessageObject, uidValidity: string): MailSummary {\n  // messageId\n  const messageId = `${uidValidity}-${message.uid}`;\n\n  // receivedAt\n  let receivedAt: string;\n  if (message.internalDate) {\n    try {\n      const d = new Date(message.internalDate);\n      if (isNaN(d.getTime())) {\n        receivedAt = new Date(0).toISOString();\n      } else {\n        receivedAt = d.toISOString();\n      }\n    } catch {\n      receivedAt = new Date(0).toISOString();\n    }\n  } else {\n    receivedAt = new Date(0).toISOString();\n  }\n\n  // attachments\n  const attachments = message.bodyStructure ? planBody(message.bodyStructure).attachments : 0;\n\n  // senderName, senderAddress, subject\n  let senderName = \"\";\n  let senderAddress = \"\";\n  let subject = \"\";\n\n  if (message.envelope?.from?.[0]) {\n    const from0 = message.envelope.from[0];\n    if (typeof from0.name === \"string\") senderName = from0.name;\n    if (typeof from0.address === \"string\") senderAddress = from0.address;\n  }\n  if (typeof message.envelope?.subject === \"string\") {\n    subject = message.envelope.subject;\n  }\n\n  return { messageId, receivedAt, attachments, senderName, senderAddress, subject };\n}\n// FACTORY:END to-summary"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"search-inbox","code":"// FACTORY:BEGIN search-inbox\n/**\n * The search, on a client whose INBOX is already open read-only.\n * uids = await client.search(searchCriteria(query), { uid: true }). If that is not an array (the\n * server refused), throw new EmailError(UNREACHABLE_MESSAGE, 502). total = uids.length; sort\n * descending (newest first) and take slice(offset, offset + limit). An empty page: no fetch,\n * { total, messages: [] }. Else rows = await client.fetchAll(page.join(\",\"), { uid: true,\n * envelope: true, internalDate: true, bodyStructure: true }, { uid: true }). Return the\n * summaries (toSummary with String(client.mailbox.uidValidity)) of the rows whose uid is in the\n * page, newest (largest uid) first. Fetch nothing else.\n */\nexport async function searchInbox(client: ImapFlow, query: MailQuery): Promise<MailPage> {\n  const uidsResult = await client.search(searchCriteria(query), { uid: true });\n  if (!Array.isArray(uidsResult)) {\n    throw new EmailError(UNREACHABLE_MESSAGE, 502);\n  }\n\n  const total = uidsResult.length;\n  const sorted = [...uidsResult].sort((a, b) => b - a);\n  const page = sorted.slice(query.offset, query.offset + query.limit);\n\n  if (page.length === 0) {\n    return { total, messages: [] };\n  }\n\n  const rows = await client.fetchAll(page.join(\",\"), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true });\n\n  // Build a set of uids in the page for quick lookup\n  const pageUidSet = new Set(page);\n\n  // Filter rows to only those whose uid is in the page, then sort newest first\n  const validRows = rows.filter((row) => pageUidSet.has(row.uid));\n  validRows.sort((a, b) => b.uid - a.uid);\n\n  const summaries = validRows.map((row) => toSummary(row, String(client.mailbox!.uidValidity)));\n\n  return { total, messages: summaries };\n}\n// FACTORY:END search-inbox"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite each function without those lines.

### Tool write_function

```
{"marker":"imap-user","code":"/**\n * The IMAP user name: the full address, except for iCloud, where it is the part before the \"@\"\n * (Apple's documented form).\n */\nexport function imapUser(account: MailAccount): string {\n  if (account.provider === \"icloud\") {\n    const idx = account.address.indexOf(\"@\");\n    return idx === -1 ? account.address : account.address.slice(0, idx);\n  }\n  return account.address;\n}"}
```

→

```
OK: wrote 11 lines between the imap-user markers; still to write: create-slots, search-criteria, to-summary, search-inbox
```

### Tool write_function

```
{"marker":"create-slots","code":"/**\n * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon\n * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different\n * keys don't wait for each other. Calling a release more than once does nothing more. When\n * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and\n * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest\n * waiter of that key.\n */\nexport function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {\n  const map = new Map<string, { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; removed: boolean }> }>();\n\n  function getOrCreate(key: string) {\n    let entry = map.get(key);\n    if (!entry) {\n      entry = { count: 0, queue: [] };\n      map.set(key, entry);\n    }\n    return entry;\n  }\n\n  return {\n    async acquire(key: string, signal: AbortSignal): Promise<() => void> {\n      const entry = getOrCreate(key);\n\n      // If there's room, take it immediately\n      if (entry.count < max) {\n        entry.count++;\n        return () => {\n          // release: decrement, then give to next waiter\n          if (entry.count < max) {\n            entry.count--;\n            // Give to oldest waiter\n            while (entry.queue.length > 0) {\n              const waiter = entry.queue.shift()!;\n              if (waiter.removed) continue;\n              if (waiter.signal.aborted) continue;\n              entry.count++;\n              return () => {\n                if (entry.count < max) {\n                  entry.count--;\n                  while (entry.queue.length > 0) {\n                    const next = entry.queue.shift()!;\n                    if (next.removed) continue;\n                    if (next.signal.aborted) continue;\n                    entry.count++;\n                    return () => {\n                      if (entry.count < max) {\n                        entry.count--;\n                        while (entry.queue.length > 0) {\n                          const next2 = entry.queue.shift()!;\n                          if (next2.removed) continue;\n                          if (next2.signal.aborted) continue;\n                          entry.count++;\n                          return () => { /* already released */ };\n                        }\n                      }\n                    };\n                  }\n                }\n              };\n            }\n          }\n        };\n      }\n\n      // Otherwise, queue up\n      return new Promise((resolve, reject) => {\n        const waiter = { resolve, reject, signal, removed: false };\n        entry.queue.push(waiter);\n\n        // Check if already aborted\n        if (signal.aborted) {\n          waiter.removed = true;\n          reject(new Error(\"aborted\"));\n          return;\n        }\n\n        // Listen for abort\n        const onAbort = () => {\n          waiter.removed = true;\n          signal.removeEventListener(\"abort\", onAbort);\n          reject(new Error(\"aborted\"));\n        };\n        signal.addEventListener(\"abort\", onAbort);\n      });\n    },\n  };\n}"}
```

→

```
OK: wrote 88 lines between the create-slots markers; still to write: search-criteria, to-summary, search-inbox
```

### Tool write_function

```
{"marker":"search-criteria","code":"/**\n * The imapflow search for a query; the criteria are combined with AND by IMAP:\n * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },\n * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.\n * limit and offset are not part of it.\n */\nexport function searchCriteria(query: MailQuery): SearchObject {\n  const criteria: Record<string, unknown> = {};\n\n  if (query.text) criteria.text = query.text;\n  if (query.sender) criteria.from = query.sender;\n  if (query.from) criteria.since = new Date(`${query.from}T00:00:00.000Z`);\n  if (query.to) {\n    const toDate = new Date(`${query.to}T00:00:00.000Z`);\n    toDate.setDate(toDate.getDate() + 1);\n    criteria.before = toDate;\n  }\n\n  if (Object.keys(criteria).length === 0) return { all: true };\n  return criteria;\n}"}
```

→

```
OK: wrote 21 lines between the search-criteria markers; still to write: to-summary, search-inbox
```

### Tool write_function

```
{"marker":"to-summary","code":"/**\n * One fetched message (uid, envelope, internalDate, bodyStructure) as a MailSummary:\n * messageId `${uidValidity}-${message.uid}`; receivedAt is internalDate (a Date or a string) as\n * toISOString(), or new Date(0).toISOString() when missing or invalid; attachments is\n * planBody(bodyStructure).attachments, or 0 without a structure; senderName and senderAddress\n * come from envelope.from[0] (name, address) and subject from envelope.subject, each \"\" when\n * missing or not a string. Never throws for missing fields.\n */\nexport function toSummary(message: FetchMessageObject, uidValidity: string): MailSummary {\n  // messageId\n  const messageId = `${uidValidity}-${message.uid}`;\n\n  // receivedAt\n  let receivedAt: string;\n  if (message.internalDate) {\n    try {\n      const d = new Date(message.internalDate);\n      if (isNaN(d.getTime())) {\n        receivedAt = new Date(0).toISOString();\n      } else {\n        receivedAt = d.toISOString();\n      }\n    } catch {\n      receivedAt = new Date(0).toISOString();\n    }\n  } else {\n    receivedAt = new Date(0).toISOString();\n  }\n\n  // attachments\n  const attachments = message.bodyStructure ? planBody(message.bodyStructure).attachments : 0;\n\n  // senderName, senderAddress, subject\n  let senderName = \"\";\n  let senderAddress = \"\";\n  let subject = \"\";\n\n  if (message.envelope?.from?.[0]) {\n    const from0 = message.envelope.from[0];\n    if (typeof from0.name === \"string\") senderName = from0.name;\n    if (typeof from0.address === \"string\") senderAddress = from0.address;\n  }\n  if (typeof message.envelope?.subject === \"string\") {\n    subject = message.envelope.subject;\n  }\n\n  return { messageId, receivedAt, attachments, senderName, senderAddress, subject };\n}"}
```

→

```
OK: wrote 48 lines between the to-summary markers; still to write: search-inbox
```

### Tool write_function

```
{"marker":"search-inbox","code":"/**\n * The search, on a client whose INBOX is already open read-only.\n * uids = await client.search(searchCriteria(query), { uid: true }). If that is not an array (the\n * server refused), throw new EmailError(UNREACHABLE_MESSAGE, 502). total = uids.length; sort\n * descending (newest first) and take slice(offset, offset + limit). An empty page: no fetch,\n * { total, messages: [] }. Else rows = await client.fetchAll(page.join(\",\"), { uid: true,\n * envelope: true, internalDate: true, bodyStructure: true }, { uid: true }). Return the\n * summaries (toSummary with String(client.mailbox.uidValidity)) of the rows whose uid is in the\n * page, newest (largest uid) first. Fetch nothing else.\n */\nexport async function searchInbox(client: ImapFlow, query: MailQuery): Promise<MailPage> {\n  const uidsResult = await client.search(searchCriteria(query), { uid: true });\n  if (!Array.isArray(uidsResult)) {\n    throw new EmailError(UNREACHABLE_MESSAGE, 502);\n  }\n\n  const total = uidsResult.length;\n  const sorted = [...uidsResult].sort((a, b) => b - a);\n  const page = sorted.slice(query.offset, query.offset + query.limit);\n\n  if (page.length === 0) {\n    return { total, messages: [] };\n  }\n\n  const rows = await client.fetchAll(page.join(\",\"), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true });\n\n  // Build a set of uids in the page for quick lookup\n  const pageUidSet = new Set(page);\n\n  // Filter rows to only those whose uid is in the page, then sort newest first\n  const validRows = rows.filter((row) => pageUidSet.has(row.uid));\n  validRows.sort((a, b) => b.uid - a.uid);\n\n  const summaries = validRows.map((row) => toSummary(row, String(client.mailbox!.uidValidity)));\n\n  return { total, messages: summaries };\n}"}
```

→

```
OK: wrote 37 lines between the search-inbox markers; all functions written
```

## Stopped: every marker written
