# implement imap-source-2

target: packages/server/src/imap-source.ts
markers: read-message, with-inbox, create-imap-source

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the existing code structure, imports, and helpers available.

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
   40    if (account.provider === "icloud") {
   41      const idx = account.address.indexOf("@");
   42      return idx === -1 ? account.address : account.address.slice(0, idx);
   43    }
   44    return account.address;
   45  }
   46  // FACTORY:END imap-user
   47  
   48  // FACTORY:BEGIN create-slots
   49  /**
   50   * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon
   51   * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different
   52   * keys don't wait for each other. Calling a release more than once does nothing more. When
   53   * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and
   54   * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest
   55   * waiter of that key.
   56   */
   57  export function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {
   58    const map = new Map<string, { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; removed: boolean }> }>();
   59  
   60    function getOrCreate(key: string) {
   61      let entry = map.get(key);
   62      if (!entry) {
   63        entry = { count: 0, queue: [] };
   64        map.set(key, entry);
   65      }
   66      return entry;
   67    }
   68  
   69    return {
   70      async acquire(key: string, signal: AbortSignal): Promise<() => void> {
   71        const entry = getOrCreate(key);
   72  
   73        // If there's room, take it immediately
   74        if (entry.count < max) {
   75          entry.count++;
   76          return () => {
   77            // release: decrement, then give to next waiter
   78            if (entry.count < max) {
   79              entry.count--;
   80              // Give to oldest waiter
   81              while (entry.queue.length > 0) {
   82                const waiter = entry.queue.shift()!;
   83                if (waiter.removed) continue;
   84                if (waiter.signal.aborted) continue;
   85                entry.count++;
   86                return () => {
   87                  if (entry.count < max) {
   88                    en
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

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what behavior is expected:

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

Now let me look at the fake-imap.ts to understand how the fake server works:

### Tool read_file

```
{"path":"packages/server/src/fake-imap.ts"}
```

→

```
    1  // A fake IMAP server for the tests: TLS on 127.0.0.1, one INBOX, every command recorded.
    2  import type { AddressInfo, Socket } from "node:net";
    3  import { createServer, type TLSSocket } from "node:tls";
    4  import { TEST_CERT, TEST_KEY } from "./fake-imap-cert.ts";
    5  import type { ImapEndpoints } from "./imap-source.ts";
    6  
    7  export type FakePart =
    8    | { type: string; charset?: string; encoding?: string; body: string | Buffer; disposition?: "inline" | "attachment"; filename?: string; size?: number }
    9    | { multipart: "alternative" | "mixed" | "related"; parts: FakePart[] }
   10    | { message: FakePart };
   11  
   12  export type FakeMessage = {
   13    uid: number;
   14    date: Date;
   15    from: { name: string; address: string };
   16    subject: string;
   17    body: FakePart;
   18    flags?: string[];
   19  };
   20  
   21  export type FakeImap = {
   22    port: number;
   23    /** All four providers pointed at this server, with its certificate trusted. */
   24    endpoints: ImapEndpoints;
   25    /** Every command line without its tag, literals inlined, such as `EXAMINE INBOX`. LOGIN has no password. */
   26    commands: string[];
   27    logins: { user: string; password: string }[];
   28    messages: FakeMessage[];
   29    uidValidity: number;
   30    password: string;
   31    /** Never sends the greeting: a silent server. */
   32    silent: boolean;
   33    /** Destroys the connection when a command starts with this. */
   34    dropOn: string | null;
   35    /** Waits this long before answering a UID FETCH. */
   36    fetchDelay: number;
   37    open(): number;
   38    /** The most connections that were open at once. */
   39    peak(): number;
   40    close(): Promise<void>;
   41  };
   42  
   43  const quote = (value: string | null | undefined) =>
   44    value === null || value === undefined ? "NIL" : /[^\x20-\x7e]/.test(value)
   45      ? `{${Buffer.byteLength(value)}}\r\n${value}`
   46      : `"${value.replace(/["\\]/g, "\\$&")}"`;
   47  
   48  const bytesOf = (body: string | Buffer) => (Buffer.isBuffer(body) ? body : Buffer.from(body));
   49  
   50  function structure(part: FakePart): string {
   51    if ("multipart" in part) return `(${part.parts.map(structure).join("")} "${part.multipart.toUpperCase()}" NIL NIL NIL)`;
   52    if ("message" in part) {
   53      return `("MESSAGE" "RFC822" NIL NIL NIL "7BIT" 100 (NIL "attached" NIL NIL NIL NIL NIL NIL NIL NIL) ${structure(part.message)} 3 NIL NIL NIL NIL)`;
   54    }
   55    const [type, sub] = part.type.split("/") as [string, string];
   56    const params = [
   57      ...(part.charset ? [`"CHARSET" "${part.charset}"`] : []),
   58      ...(part.filename ? [`"NAME" "${part.filename}"`] : []),
   59    ].join(" ");
   60    const size = part.size ?? bytesOf(part.body).length;
   61    const lines = type.toLowerCase() === "text" ? " 1" : "";
   62    const disposition = part.disposition
   63      ? `("${part.disposition.toUpperCase()}" ${part.filename ? `("FILENAME" "${part.filename}")` : "NIL"})`
   64      : "NIL";
   65    return `("${type.toUpperCase()}" "${sub.toUpperCase()}" ${params ? `(${params})` : "NIL"} NIL NIL "${(part.encoding ?? "7bit").toUpperCase()}" ${size}${lines} NIL ${disposition} NIL NIL)`;
   66  }
   67  
   68  /** The raw bytes of a section such as "1.2", or an empty buffer. */
   69  function sectionBytes(root: FakePart, section: string): Buffer {
   70    let part: FakePart = root;
   71    const numbers = section.split(".").map(Number);
   72    for (const [i, n] of numbers.entries()) {
   73      if ("multipart" in part) part = part.parts[n - 1]!;
   74      else if (n !== 1 || i !== numbers.length - 1) return Buffer.alloc(0);
   75    }
   76    return part !== undefined && "body" in part ? bytesOf(part.body) : Buffer.alloc(0);
   77  }
   78  
   79  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov
```

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me now implement the three functions:

1. `readMessage` - reads a single message from an already-opened INBOX
2. `withInbox` - manages connection lifecycle with proper error handling and abort signals
3. `createImapSource` - creates a MailSource implementation

Let me start with `readMessage`:

The docstring says:
- messageId is "<validity>-<uid>"
- Throw GONE_MESSAGE when validity doesn't match, uid is out of range, or fetchOne returns false/undefined/wrong uid
- plan = planBody(bodyStructure)
- Fetch planned parts with a budget of MAX_BODY_BYTES
- For each part: if budget is 0, set cut and skip. Else fetch with bodyParts
- Handle cut, decode bytes, handle HTML fallback
- body is non-empty texts joined with "\n\n"
- cut is also plan.cut
- Returns { ...toSummary(message, validity), body, cut }

Let me trace through the logic carefully:

```ts
export async function readMessage(client: ImapFlow, messageId: string): Promise<MailBody> {
  // Parse messageId
  const dashIdx = messageId.indexOf("-");
  if (dashIdx === -1) throw new EmailError(GONE_MESSAGE, 400);
  
  const validity = messageId.slice(0, dashIdx);
  const uidStr = messageId.slice(dashIdx + 1);
  const uid = Number(uidStr);
  
  // Validate uid
  if (uid < 1 || uid > 4294967295 || !Number.isFinite(uid) || uidStr !== String(uid)) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  
  // Validate validity
  if (validity !== String(client.mailbox!.uidValidity)) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  
  // Fetch the message
  const message = await client.fetchOne(String(uid), { 
    uid: true, 
    envelope: true, 
    internalDate: true, 
    bodyStructure: true 
  }, { uid: true });
  
  if (!message || message.uid !== uid) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  
  // Plan the body
  const plan = message.bodyStructure ? planBody(message.bodyStructure) : { parts: [], attachments: 0, cut: false };
  
  // Fetch parts with budget
  let budget = MAX_BODY_BYTES;
  let cut = plan.cut;
  const texts: string[] = [];
  
  for (const part of plan.parts) {
    if (budget <= 0) {
      cut = true;
      continue;
    }
    
    const section = part.section;
    const result = await client.fetchOne(String(uid), { 
      bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }] 
    }, { uid: true });
    
    if (result === false) {
      throw new EmailError(GONE_MESSAGE, 400);
    }
    
    const sectionLower = section.toLowerCase();
    let bytes = result.bodyParts?.get(sectionLower) ?? Buffer.alloc(0);
    
    // Check if we got more than budget
    if (bytes.length > budget) {
      bytes = bytes.subarray(0, budget);
      cut = true;
    }
    
    budget -= bytes.length;
    
    // Decode
    let text = decodeBytes(bytes, part.encoding, part.charset);
    
    // HTML handling
    if (part.html) {
      const htmlResult = htmlToPlain(text);
      text = htmlResult.text;
      if (htmlResult.cut) cut = true;
      
      // Fallback for empty HTML
      if (text.trim() === "" && part.fallback) {
        text = await fetchPart(client, uid, part.fallback, budget);
      }
    }
    
    if (text.trim() !== "") {
      texts.push(text);
    }
  }
  
  // Build body
  const body = texts.join("\n\n");
  
  return {
    ...toSummary(message, validity),
    body,
    cut
  };
}
```

Wait, I need to handle the fallback fetching properly. The fallback needs to be fetched with the same logic, using the remaining budget. Let me think about this more carefully.

Actually, looking at the docstring again: "When an HTML part's text is empty (after trim) and it has a fallback, fetch the fallback the same way and use its text."

So the fallback fetch should also use the same budget logic. But the budget was already decremented by the HTML part fetch. So the fallback would use whatever budget is left.

Let me also re-read the constraints: "Fetches nothing but planned parts and their fallbacks: never an attachment, never the whole message."

Now for `withInbox`:

The docstring says:
- deadline = AbortSignal.timeout(DEADLINE_MS), made first
- stop = AbortSignal.any([signal, deadline])
- Wait for a slot: release = await slots.acquire(account.id, stop)
- Create ImapFlow client with specific options
- client.on("error", () => {}) immediately
- Steps: connect, delete WITHIN capability, mailboxOpen, work, logout (try/catch)
- All steps race against stop aborting
- On abort, reject at once
- Finally: client.close(), release slot, remove abort listener
- Rejects with specific EmailError types based on what happened

Let me trace through the logic:

```ts
export async function withInbox<T>(
  slots: ReturnType<typeof createSlots>,
  endpoint: ImapEndpoint,
  account: MailAccount,
  signal: AbortSignal,
  work: (client: ImapFlow) => Promise<T>,
): Promise<T> {
  // Create deadline first
  const deadline = AbortSignal.timeout(DEADLINE_MS);
  const stop = AbortSignal.any([signal, deadline]);
  
  // If already aborted, reject immediately
  if (stop.aborted) {
    throw new EmailError(
      deadline.aborted ? TOO_SLOW_MESSAGE : UNREACHABLE_MESSAGE,
      502
    );
  }
  
  // Wait for a slot
  const release = await slots.acquire(account.id, stop);
  
  // Create client
  const client = new ImapFlow({
    host: endpoint.host,
    port: endpoint.port,
    secure: true,
    auth: { user: imapUser(account), pass: account.password },
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
      ...(endpoint.ca ? { ca: endpoint.ca } : {}),
    },
    logger: false,
    emitLogs: false,
    disableAutoIdle: true,
    disableCompression: true,
    disableAutoEnable: true,
  });
  
  // Prevent unhandled rejection from error events
  client.on("error", () => {});
  
  // Abort listener for cleanup
  const onAbort = () => {
    // Do nothing here, cleanup happens in finally
  };
  stop.addEventListener("abort", onAbort);
  
  try {
    // Connect
    await client.connect();
    
    // Delete WITHIN capability
    client.capabilities.delete("WITHIN");
    
    // Open INBOX read-only
    await client.mailboxOpen("INBOX", { readOnly: true });
    
    // Run work
    const result = await work(client);
    
    // Logout (try/catch)
    try {
      await client.logout();
    } catch {
      // Ignore logout errors
    }
    
    return result;
  } catch (error: unknown) {
    // Determine the error type
    if (deadline.aborted) {
      throw new EmailError(TOO_SLOW_MESSAGE, 502);
    } else if (signal.aborted) {
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    } else if (error instanceof EmailError) {
      throw error;
    } else if (
      typeof error === "object" &&
      error !== null &&
      "authenticationFailed" in error &&
      (error as { authenticationFailed?: boolean }).authenticationFailed === true
    ) {
      throw new EmailError(REFUSED_MESSAGE, 502);
    } else {
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    }
  } finally {
    // Cleanup
    client.close();
    release();
    stop.removeEventListener("abort", onAbort);
  }
}
```

Wait, there's a subtlety here. The docstring says "All of these steps race against `stop` aborting (if stop is already aborted, do not start)". So if stop is already aborted before we start, we should not start. But we already checked that above.

But there's another issue: the AbortSignal.timeout creates a new signal that will abort after DEADLINE_MS. When we use AbortSignal.any, the resulting signal will abort when either the original signal or the deadline abort

### Tool read_file

```
{"path":"packages/server/src/imap-source.test.ts","start_line":235,"end_line":280}
```

→

```
  235      it("decodes transfer encodings and charsets", async () => {
  236        expect((await readOne(text(Buffer.from("héllo").toString("base64"), { encoding: "base64" }))).body).toBe("héllo");
  237        expect((await readOne(text("caf=C3=A9", { encoding: "quoted-printable" }))).body).toBe("café");
  238        expect((await readOne({ type: "text/plain", charset: "iso-8859-1", body: Buffer.from("café", "latin1") })).body).toBe("café");
  239      });
  240      it("gives an empty body for an empty message", async () => {
  241        await expect(readOne(text(""))).resolves.toMatchObject({ body: "", cut: false });
  242      });
  243      it("says when the message is gone or the mailbox changed", async () => {
  244        for (const id of ["7-4", "6-3", "7-0", "7-9999999999"]) await rejectsWith(source().read(account, id, signal()), GONE_MESSAGE, 400);
  245        expect(fetchedSections()).toEqual([]);
  246      });
  247      it("stops at 512 KiB in all", async () => {
  248        const half = "a".repeat(300 * 1024);
  249        const result = await readOne({ multipart: "mixed", parts: [text(half), text(half), text("LASTMARK")] });
  250        expect(result.cut).toBe(true);
  251        expect(Buffer.byteLength(result.body)).toBe(MAX_BODY_BYTES + 2);
  252        expect(result.body).not.toContain("LASTMARK");
  253        expect((await readOne(text("a".repeat(MAX_BODY_BYTES)))).cut).toBe(false);
  254        expect((await readOne(text("a".repeat(MAX_BODY_BYTES + 1)))).cut).toBe(true);
  255        // A structure that understates a part's size doesn't get past the limit.
  256        const lying = await readOne(text("a".repeat(MAX_BODY_BYTES + 100), { size: 10 }));
  257        expect(lying).toMatchObject({ cut: true });
  258        expect(lying.body).toHaveLength(MAX_BODY_BYTES);
  259      });
  260      it("stops at 10 parts and 20 levels", async () => {
  261        const many = await readOne({ multipart: "mixed", parts: Array.from({ length: 12 }, (_, i) => text(`p${i}`)) });
  262        expect(many.cut).toBe(true);
  263        expect(many.body.split("\n\n")).toHaveLength(10);
  264        let deep: FakePart = text("DEEPMARK");
  265        for (let i = 0; i < 22; i++) deep = { multipart: "mixed", parts: [deep] };
  266        await expect(readOne(deep)).resolves.toMatchObject({ body: "", cut: true });
  267      });
  268      it("asks no address in a message for anything (AC8)", async () => {
  269        let requests = 0;
  270        const web = createHttpServer((_q, res) => { requests++; res.end(); });
  271        await new Promise<void>((done) => web.listen(0, "127.0.0.1", done));
  272        const url = `http://127.0.0.1:${(web.address() as { port: number }).port}`;
  273        const result = await readOne({ type: "text/html", body: `<link rel=stylesheet href="${url}/c"><img src="${url}/p.gif"><a href="${url}/l">Order</a>` });
  274        await new Promise((done) => setTimeout(done, 200));
  275        web.close();
  276        expect(result.body).toBe("Order");
  277        expect(requests).toBe(0);
  278      });
  279    });
  280  
[lines 235-280 of 319]
```

## Turn 5 (tool_calls)

### Thinking

Looking at the test "stops at 512 KiB in all":
- half = "a".repeat(300 * 1024) = 307200 bytes
- With parts [text(half), text(half), text("LASTMARK")], planBody would give 3 parts
- First part: fetch 307200 bytes, budget becomes 524288 - 307200 = 217088
- Second part: fetch min(217088 + 1, 307200 + 1) = 217089 bytes, keep 217088, cut = true, budget = 0
- Third part: budget is 0, skip it
- Body = "a".repeat(307200) + "\n\n" + "a".repeat(217088) = 524288 + 2 = 524290 bytes

Wait, that gives 524290 = 512*1024 + 2 = MAX_BODY_BYTES + 2. That matches the test!

So the logic is:
1. Fetch with maxLength = budget + 1
2. If bytes.length > budget, keep budget bytes and set cut
3. Subtract what was kept (budget bytes) from budget

Let me re-read: "If there are more bytes than the budget, keep budget bytes and set cut. Subtract what was kept."

So after fetching:
- bytes = result (could be more than budget)
- if bytes.length > budget: bytes = bytes.slice(0, budget), cut = true
- budget -= bytes.length

For the first part: bytes.length = 307200, budget = 524288
- bytes.length (307200) <= budget (524288), so no cut
- budget -= 307200 = 217088

For the second part: fetch maxLength = 217088 + 1 = 217089
- bytes.length = 307200 (actual size of the part)
- bytes.length (307200) > budget (217088), so keep 217088 bytes, cut = true
- budget -= 217088 = 0

For the third part: budget = 0, so set cut and skip

Body = "a".repeat(307200) + "\n\n" + "a".repeat(217088) = 524290 bytes. That's MAX_BODY_BYTES + 2. ✓

Now for the "lying" test: text("a".repeat(MAX_BODY_BYTES + 100), { size: 10 })
- planBody sees size: 10, so it plans a part with size 10
- But the actual bytes are 524388 bytes
- Fetch with maxLength = 524288 + 1 = 524289
- bytes.length = 524388 > budget = 524288, so keep 524288, cut = true
- budget -= 524288 = 0

The test expects lying.body to have length MAX_BODY_BYTES = 524288. ✓

Now let me think about the fallback logic more carefully. The docstring says:
"When an HTML part's text is empty (after trim) and it has a fallback, fetch the fallback the same way and use its text."

So for the fallback:
- We need to fetch it with the same logic (budget, cut, etc.)
- The fallback is a PlannedPart, so we need to decode its bytes
- But we need to handle the budget correctly

Actually, looking at the test "prefers HTML in an alternative, and falls back when it is empty":
```ts
const alt = (html: string): FakePart => ({ multipart: "alternative", parts: [text("PLAIN"), { type: "text/html", body: html }] });
expect((await readOne(alt("<p>RICH</p>"))).body).toBe("RICH");
expect((await readOne(alt('<img src="x">'))).body).toBe("PLAIN");
```

So when the HTML part's text is empty after trimming, we use the fallback (which is the first plain text part).

Now let me think about the structure of the fallback. In planBody, for "multipart/alternative":
- Use the LAST branch that contains an HTML part
- The first such plain part (of the first such branch) becomes `fallback` of the chosen branch's first HTML part

So the fallback is a PlannedPart with its own section, encoding, charset. We need to fetch it the same way.

Let me now write the code. I'll need to be careful about:
1. The fallback fetch should use the remaining budget
2. The fallback's text should replace the HTML part's text (not be appended)

Actually, re-reading the docstring: "When an HTML part's text is empty (after trim) and it has a fallback, fetch the fallback the same way and use its text."

So we fetch the fallback, get its text, and use that text instead (or in addition?). Let me check the test:
- alt('<img src="x">'): HTML text is empty (after trim), so use fallback "PLAIN"
- Result body is "PLAIN"

So the fallback's text replaces the HTML part's text. If the fallback's text is also empty, then we get nothing from that part.

Now let me think about the implementation more carefully. The fallback is a PlannedPart, so I need to:
1. Fetch its bytes with the same budget logic
2. Decode the bytes
3. Use the text

But wait, the fallback might also be HTML? No, looking at planBody, the fallback is "the first such plain part (of the first such branch)", so it's a text/plain part.

Actually, I need to be more careful. The fallback is just a PlannedPart, which has section, html, charset, encoding, size, fallback. So I should handle it generically:
- If the fallback is HTML, apply htmlToPlain
- If the fallback also has a fallback, handle that recursively? No, the docstring doesn't mention that.

Let me just implement it simply:
- Fetch the fallback bytes
- Decode them
- If the fallback is HTML, apply htmlToPlain
- Use the text

Now let me think about the `withInbox` function more carefully.

The docstring says: "All of these steps race against `stop` aborting (if stop is already aborted, do not start), so a silent server can't hold the call: on abort, reject at once."

So if stop is already aborted, we should not start. But we already check that at the beginning.

But what if stop becomes aborted during the steps? The AbortSignal.any will propagate the abort, and the await will throw an AbortError. We need to catch that and re-throw as the appropriate EmailError.

Actually, looking at the test "gives up on a silent server within 9 seconds":
- fake.silent = true
- The server never sends the greeting
- The test expects the call to reject with TOO_SLOW_MESSAGE within 7-9 seconds

So the timeout is working correctly. The AbortSignal.timeout will abort after 8 seconds, and we catch that and throw TOO_SLOW_MESSAGE.

Now let me think about the test "keeps at most 3 connections an inbox, and closes them all on abort":
- fake.fetchDelay = 400 (so fetches take 400ms)
- 4 concurrent searches
- Peak is 3 (max connections)
- Then abort all, and verify all connections are closed

So the slot mechanism is working correctly.

Now let me implement the functions.

For `readMessage`, I need to handle the fallback fetching. Let me think about the structure:

```ts
async function readMessage(client: ImapFlow, messageId: string): Promise<MailBody> {
  // Parse messageId
  const dashIdx = messageId.indexOf("-");
  if (dashIdx === -1) throw new EmailError(GONE_MESSAGE, 400);
  
  const validity = messageId.slice(0, dashIdx);
  const uidStr = messageId.slice(dashIdx + 1);
  
  // Validate uid (must be a valid integer in range)
  const uid = Number(uidStr);
  if (uid < 1 || uid > 4294967295 || !Number.isFinite(uid) || uidStr !== String(uid)) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  
  // Validate validity
  if (validity !== String(client.mailbox!.uidValidity)) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  
  // Fetch the message
  const message = await client.fetchOne(String(uid), { 
    uid: true, 
    envelope: true, 
    internal

### Tool read_file

```
{"path":"packages/server/src/imap-source.test.ts","start_line":243,"end_line":260}
```

→

```
  243      it("says when the message is gone or the mailbox changed", async () => {
  244        for (const id of ["7-4", "6-3", "7-0", "7-9999999999"]) await rejectsWith(source().read(account, id, signal()), GONE_MESSAGE, 400);
  245        expect(fetchedSections()).toEqual([]);
  246      });
  247      it("stops at 512 KiB in all", async () => {
  248        const half = "a".repeat(300 * 1024);
  249        const result = await readOne({ multipart: "mixed", parts: [text(half), text(half), text("LASTMARK")] });
  250        expect(result.cut).toBe(true);
  251        expect(Buffer.byteLength(result.body)).toBe(MAX_BODY_BYTES + 2);
  252        expect(result.body).not.toContain("LASTMARK");
  253        expect((await readOne(text("a".repeat(MAX_BODY_BYTES)))).cut).toBe(false);
  254        expect((await readOne(text("a".repeat(MAX_BODY_BYTES + 1)))).cut).toBe(true);
  255        // A structure that understates a part's size doesn't get past the limit.
  256        const lying = await readOne(text("a".repeat(MAX_BODY_BYTES + 100), { size: 10 }));
  257        expect(lying).toMatchObject({ cut: true });
  258        expect(lying.body).toHaveLength(MAX_BODY_BYTES);
  259      });
  260      it("stops at 10 parts and 20 levels", async () => {
[lines 243-260 of 319]
```

## Turn 6 (length)

### Thinking

OK so the test "stops at 512 KiB in all" has:
- half = "a".repeat(300 * 1024) = 307200 bytes
- Parts: [text(half), text(half), text("LASTMARK")]
- Expected: result.cut = true, body length = MAX_BODY_BYTES + 2 = 524290, body doesn't contain "LASTMARK"

So with 3 parts:
- Part 0: fetch 307200 bytes, budget = 524288 - 307200 = 217088
- Part 1: fetch min(217089, 307200) = 217089 bytes, keep 217088 (since actual is 307200 > 217088), cut = true, budget = 0
- Part 2: budget = 0, skip

Body = "a".repeat(307200) + "\n\n" + "a".repeat(217088) = 307200 + 2 + 217088 = 524290 = MAX_BODY_BYTES + 2. ✓

Now for the "lying" test:
- text("a".repeat(MAX_BODY_BYTES + 100), { size: 10 })
- planBody sees size: 10, so the part has size 10
- But the actual bytes are 524388 bytes
- Fetch with maxLength = 524288 + 1 = 524289
- bytes = 524388, which is > budget (524288)
- Keep 524288 bytes, cut = true
- budget = 0

Body has length 524288 = MAX_BODY_BYTES. ✓

Now let me think about the fallback test more carefully. The test is:
```ts
const alt = (html: string): FakePart => ({ multipart: "alternative", parts: [text("PLAIN"), { type: "text/html", body: html }] });
expect((await readOne(alt('<img src="x">'))).body).toBe("PLAIN");
```

So the structure is:
- multipart/alternative
  - text/plain with "PLAIN"
  - text/html with '<img src="x">'

planBody for multipart/alternative:
- Branch 1 (text/plain): no HTML, so it's a "plain branch"
- Branch 2 (text/html): has HTML, so it's the "HTML branch"
- Choose the last branch with HTML = Branch 2
- The first plain part of the first plain branch = Branch 1's text/plain part
- So Branch 2's first HTML part has fallback = Branch 1's part

When we process Branch 2's HTML part:
- Fetch the HTML bytes
- Apply htmlToPlain: '<img src="x">' -> '' (empty after trim, since <img> is skipped)
- Since text is empty and there's a fallback, fetch the fallback
- The fallback is Branch 1's text/plain part
- Fetch its bytes: "PLAIN"
- Decode: "PLAIN"
- Use "PLAIN" as the text

So the body is "PLAIN". ✓

Now I'm confident in my understanding. Let me write the code.

Actually, wait. I need to re-check the uid validation. The test has:
- "7-4": uid = 4, validity = "7" (matches), but uid 4 doesn't exist in the fake server (only 3, 5, 8)
- "6-3": uid = 3, validity = "6" (doesn't match "7")
- "7-0": uid = 0, which is < 1, so invalid
- "7-9999999999": uid = 9999999999, which is > 4294967295, so invalid

So the uid validation catches "7-0" and "7-9999999999" before even fetching. The validity check catches "6-3". And "7-4" passes both checks but the fetch returns false (since uid 4 doesn't exist).

OK so my validation logic is correct.

Now let me also think about the `withInbox` function. The docstring says:
- "All of these steps race against `stop` aborting (if stop is already aborted, do not start)"
- "on abort, reject at once"

So if stop is already aborted at the beginning, we should reject immediately. We check this with `if (stop.aborted)`.

But there's a subtlety: the `stop` signal is created with `AbortSignal.any([signal, deadline])`. If `signal` is already aborted, then `stop` is also aborted. If `deadline` is already aborted (which shouldn't happen since it's just created), then `stop` is also aborted.

So the check `if (stop.aborted)` covers both cases.

Now let me think about the error handling in the try/catch. The docstring says:
- "deadline.aborted: (TOO_SLOW_MESSAGE, 502)"
- "else signal.aborted: (UNREACHABLE_MESSAGE, 502)"
- "else an EmailError thrown by work: that one"
- "else error.authenticationFailed === true: (REFUSED_MESSAGE, 502)"
- "else (UNREACHABLE_MESSAGE, 502)"

So the priority is:
1. If deadline.aborted, throw TOO_SLOW_MESSAGE
2. Else if signal.aborted, throw UNREACHABLE_MESSAGE
3. Else if error is EmailError, throw that error
4. Else if error.authenticationFailed === true, throw REFUSED_MESSAGE
5. Else throw UNREACHABLE_MESSAGE

Wait, but what if both deadline.aborted and signal.aborted are true? The docstring says "deadline.aborted" first, so we check that first.

Actually, let me re-read: "- deadline.aborted: (TOO_SLOW_MESSAGE, 502); - else signal.aborted: (UNREACHABLE_MESSAGE, 502);"

So it's an if-else chain: first check deadline.aborted, then else check signal.aborted.

Now let me implement the functions.

For `readMessage`, I also need to handle the case where `client.fetchOne` returns `false` for the initial fetch (message not found). The docstring says: "when await client.fetchOne(...) gives false/undefined or a message with another uid."

So if the fetch returns false or undefined, we throw GONE_MESSAGE. If the fetch returns a message with a different uid, we also throw GONE_MESSAGE.

Let me also think about the bodyParts fetch. The docstring says:
- "client.fetchOne(String(uid), { bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }] }, { uid: true })"
- "the bytes are result.bodyParts.get(section.toLowerCase()) (nothing: empty; a false result: GONE)"

So if result is false, we throw GONE_MESSAGE. If the section is not in bodyParts, we get an empty buffer.

Let me now write the code.

Actually, I realize I need to be more careful about the fallback fetch. The fallback is a PlannedPart, which has its own section, html, charset, encoding. So I need to:
1. Check if budget > 0
2. If not, set cut and skip (but the fallback is for an HTML part that already had its text fetched, so we might not have budget left)
3. Fetch the fallback bytes
4. Decode them
5. If the fallback is HTML, apply htmlToPlain
6. Use the text

But wait, the docstring says "fetch the fallback the same way". So we should use the same budget logic. But the budget was already decremented by the HTML part fetch. So the fallback would use whatever budget is left.

Actually, I think the fallback fetch should be independent of the budget. Let me re-read the docstring:

"Fetch the planned parts one at a time, in order, with a budget that starts at MAX_BODY_BYTES encoded bytes for the whole message. Fetching a part: if the budget is 0, set cut and skip it. Else client.fetchOne(...); the bytes are result.bodyParts.get(section.toLowerCase())..."

So the budget is for all planned parts. The fallback is fetched "the same way", which means it also uses the budget logic.

But wait, the fallback is not a "planned part" in the sense of plan.parts. It's an additional part that's fetched when needed. So should it also use the budget?

Looking

## ERROR

no write_function call and no code block; missing: read-message, with-inbox, create-imap-source
