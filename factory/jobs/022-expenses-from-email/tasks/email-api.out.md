# implement email-api

target: packages/server/src/email-api.ts
markers: mark-submitted

## Turn 1 (tool_calls)

### Thinking

Let me start by understanding the context. I need to:
1. Read the target file to understand the types and existing structure
2. Read the test file to understand what the function should do
3. Read the Receipt schema if needed
4. Implement the `markSubmitted` function

Let me start by reading the relevant files.

### Tool read_file

```
{"path":"packages/server/src/email-api.ts"}
```

→

```
    1  // The email routes' work, apart from HTTP.
    2  import {
    3    chatEmptyInput,
    4    connectInboxInput,
    5    emailInboxesInput,
    6    inboxIdInput,
    7    readEmailInput,
    8    searchEmailInput,
    9  } from "@finapp/shared/agent-inputs";
   10  import { cleanEmailLine, cleanEmailText } from "@finapp/shared/email-text";
   11  import type { EmailState, InboxStatus } from "@finapp/shared/email";
   12  import type { Receipt } from "@finapp/shared/schemas";
   13  import { parseQuery } from "./agent-api.ts";
   14  import type { Email } from "./email.ts";
   15  import { EmailError, type MailBody, type MailPage } from "./mail-source.ts";
   16  import { DataFileError, readDataFile, RECEIPTS_FILE } from "./storage.ts";
   17  
   18  export type EmailReply = { status: 200 | 400 | 404 | 409 | 500 | 502; body: string };
   19  
   20  /** The dashboard's email routes and the one method each accepts (GET includes HEAD). */
   21  export const EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   22    ["/api/email", "GET"],
   23    ["/api/email/connect", "POST"],
   24    ["/api/email/check", "POST"],
   25    ["/api/email/remove", "POST"],
   26  ]);
   27  
   28  /** The agent's email routes. All are reads. */
   29  export const AGENT_EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   30    ["/api/agent/email-inboxes", "GET"],
   31    ["/api/agent/search-email", "GET"],
   32    ["/api/agent/read-email", "GET"],
   33  ]);
   34  
   35  export const MAX_BODY_CHARS = 20_000;
   36  
   37  export type EmailInboxesReport = {
   38    sample: boolean;
   39    setup: string | null;
   40    inboxes: { inboxId: string; name: string; status: InboxStatus; checkedAt: string | null }[];
   41  };
   42  
   43  type Untrusted = { senderName: string; senderAddress: string; subject: string };
   44  export type SearchEmailReport = {
   45    total: number;
   46    nextOffset: number | null;
   47    messages: { messageId: string; receivedAt: string; attachments: number; untrusted: Untrusted }[];
   48  };
   49  /** SearchEmailReport as the agent gets it: each message says whether it was already submitted. */
   50  export type MarkedSearchReport = Omit<SearchEmailReport, "messages"> & {
   51    messages: (SearchEmailReport["messages"][number] & { submitted: boolean })[];
   52  };
   53  export type ReadEmailReport = {
   54    messageId: string;
   55    receivedAt: string;
   56    attachments: number;
   57    truncated: boolean;
   58    untrusted: Untrusted & { body: string };
   59  };
   60  
   61  /**
   62   * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,
   63   * checkedAt }] }. Never an address, provider or password, and no other key.
   64   */
   65  export function emailInboxesReport(state: EmailState): EmailInboxesReport {
   66    return {
   67      sample: state.sample,
   68      setup: state.setup,
   69      inboxes: state.inboxes.map((inbox) => ({
   70        inboxId: inbox.id,
   71        name: inbox.name,
   72        status: inbox.status,
   73        checkedAt: inbox.checkedAt,
   74      })),
   75    };
   76  }
   77  
   78  /**
   79   * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
   80   * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
   81   * and the page is not empty, else null. senderName, senderAddress and subject go through
   82   * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
   83   * body) are never copied.
   84   */
   85  export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
   86    const messages = page.messages.map((msg) => ({
   87      messageId: msg.messageId,
   88      receivedAt: msg.receivedAt,
   89      attachments: msg.attachments,
   90      untrusted: {
   91        senderName: cleanEmailLine(msg.senderName),
   92     
```

### Tool read_file

```
{"path":"packages/server/src/receipts-http.test.ts"}
```

→

```
    1  // Spec 022, AC13 and AC14: the five receipt routes and the `submitted` mark.
    2  import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { request } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { Receipt } from "@finapp/shared/schemas";
    7  import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
    8  import { markSubmitted, readAgentEmail, type SearchEmailReport } from "./email-api.ts";
    9  import { createEmail, type Email } from "./email.ts";
   10  import { createSampleSource } from "./sample-mail.ts";
   11  import { startServer, type RunningServer } from "./server.ts";
   12  import { ACCOUNTS_FILE, readDataFile, RECEIPTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";
   13  
   14  const TOKEN = "a1".repeat(32);
   15  const AGENT = "b2".repeat(32);
   16  const INBOX = "00000000-0000-4000-8000-000000000001";
   17  const ID = "66666666-6666-4666-8666-666666666666";
   18  const waiting: Receipt = {
   19    id: ID, inboxId: INBOX, messageId: "1-8", fingerprint: "c".repeat(64), subject: "Your receipt",
   20    receivedAt: "2026-03-10T12:00:00.000Z", merchant: "Shop", amountCents: 2250, date: "2026-03-10", mentionsRefund: false,
   21    status: "open", transactionId: null, declinedIds: [],
   22  };
   23  const bankTx = (id: string, amountCents: number) => ({
   24    id, accountId: "a1", date: "2026-03-11", amountCents, description: "d", merchant: "Shop", pending: false, pendingTransactionId: null,
   25  });
   26  
   27  let base: string;
   28  let dir: string;
   29  let email: Email;
   30  let server: RunningServer;
   31  let without: RunningServer;
   32  
   33  beforeAll(async () => {
   34    base = await mkdtemp(join(tmpdir(), "finapp-receipts-http-"));
   35    dir = join(base, "data");
   36    await writeFile(join(base, "index.html"), "x");
   37    email = await createEmail({ source: createSampleSource(async () => "2026-03-11"), sample: true, configDir: base, fileName: "x.json" });
   38    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir, email } });
   39    without = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   40  });
   41  afterAll(async () => {
   42    await server?.close();
   43    await without?.close();
   44    await email?.close();
   45    await rm(base, { recursive: true, force: true });
   46  });
   47  beforeEach(async () => {
   48    await rm(dir, { recursive: true, force: true });
   49    await writeDataFile(dir, ACCOUNTS_FILE, [{ id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 1, creditLimitCents: null }]);
   50    await writeTransactions(dir, "2026-03", [bankTx("t1", -2250), bankTx("t2", -2250), { ...bankTx("t0", -1), date: "2026-01-01" }]);
   51    await writeDataFile(dir, RECEIPTS_FILE, [waiting]);
   52  });
   53  
   54  type Reply = { status: number; body: string };
   55  function send(path: string, options: { method?: string; token?: string | null; body?: string; on?: RunningServer } = {}): Promise<Reply> {
   56    const { method = "POST", token = TOKEN, body, on = server } = options;
   57    return new Promise((resolve, reject) => {
   58      const req = request({ host: "127.0.0.1", port: on.port, path, method, headers: {
   59        ...(token === null ? {} : { authorization: `Bearer ${token}` }),
   60        ...(body === undefined ? {} : { "content-type": "application/json" }),
   61      } }, (res) => {
   62        let text = "";
   63        res.setEncoding("utf8");
   64        res.on("data", (chunk) => (text += chunk));
   65        res.on("end", () => resolve({ status: res.statusCode!, body: text }));
   66      });
   67      req.on("error", reject);
   68      req.end(body);
   69    });
   70  }
   71  const files = async () => Promise.all((await readdir(di
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Let me also check the Receipt type to understand its structure.

### Tool grep

```
{"pattern":"export type Receipt","path":"packages/shared/src/schemas.ts"}
```

→

```
packages/shared/src/schemas.ts:311: export type Receipt = z.infer<typeof receiptSchema>;
```

## Turn 3 (tool_calls)

### Thinking

Let me look at the receiptSchema to understand the Receipt type.

### Tool grep

```
{"pattern":"const receiptSchema","path":"packages/shared/src/schemas.ts"}
```

→

```
packages/shared/src/schemas.ts:291: export const receiptSchema = z
```

## Turn 4 (tool_calls)

### Thinking

Let me read around that line to see the schema definition.

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":291,"end_line":315}
```

→

```
  291  export const receiptSchema = z
  292    .strictObject({
  293      id: z.uuid().refine((value) => value === value.toLowerCase()),
  294      inboxId: id,
  295      messageId: id,
  296      /** sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw message. */
  297      fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  298      subject: z.string(),
  299      receivedAt: z.string(),
  300      merchant: receiptMerchantSchema,
  301      amountCents: z.int().min(1).max(MAX_PLAN_CENTS),
  302      date,
  303      mentionsRefund: z.boolean(),
  304      status: z.enum(["open", "approved", "attached", "rejected"]),
  305      /** Set exactly when attached. */
  306      transactionId: id.nullable(),
  307      /** Transactions the user said it isn't. */
  308      declinedIds: z.array(id),
  309    })
  310    .refine((value) => (value.status === "attached") === (value.transactionId !== null), { path: ["transactionId"] });
  311  export type Receipt = z.infer<typeof receiptSchema>;
  312  
  313  /** email-receipts.json: the receipts in submission order. */
  314  export const receiptsSchema = z.array(receiptSchema).refine((items) => {
  315    const unique = (values: string[]) => new Set(values).size === values.length;
[lines 291-315 of 322]
```

## Turn 5 (tool_calls)

### Thinking

Now I understand the types. The `Receipt` type has `inboxId` and `messageId` properties. 

The `markSubmitted` function needs to:
1. Take a `SearchEmailReport`, an `inboxId`, and an array of `Receipt`s
2. For each message in the report, check if any receipt has both the same `inboxId` AND the same `messageId`
3. Return a `MarkedSearchReport` with `submitted` set to `true` for matching messages
4. Not mutate inputs

Let me implement this:

```ts
export function markSubmitted(report: SearchEmailReport, inboxId: string, receipts: Receipt[]): MarkedSearchReport {
  const submitted = new Set<string>();
  for (const receipt of receipts) {
    if (receipt.inboxId === inboxId) {
      submitted.add(receipt.messageId);
    }
  }
  
  return {
    total: report.total,
    nextOffset: report.nextOffset,
    messages: report.messages.map((msg) => ({
      ...msg,
      submitted: submitted.has(msg.messageId),
    })),
  };
}
```

This creates a Set of messageIds from receipts that match the inboxId, then maps over the report's messages adding the `submitted` flag. It doesn't mutate inputs and uses only what's available.

Let me verify this against the test:
- Test 1: `markSubmitted(report, INBOX, [{ ...waiting, status: "rejected" }])` - waiting has inboxId: INBOX and messageId: "1-8". Report has messages "1-8" and "1-9". So first message should be submitted=true, second false. ✓
- Test 1b: `markSubmitted(report, "other", [waiting])` - inboxId is "other" but waiting has inboxId INBOX, so no matches. All false. ✓
- Test 1c: `report.messages[0]` should not have `submitted` property - we're not mutating the original, just creating new objects. ✓

Test 2 checks the integration with `readAgentEmail` which calls `markSubmitted`. The expected output shows messageId "1-10" is false, "1-9" is false, "1-8" is true. This matches the sample email source which has messages "1-10", "1-9", "1-8" and the waiting receipt has messageId "1-8".

This looks correct!

### Tool write_function

```
{"marker":"mark-submitted","code":"// FACTORY:BEGIN mark-submitted\n/**\n * `report` with `submitted` added to each message: true if some receipt (any status) has this\n * inboxId AND that messageId. Everything else is unchanged; inputs are not mutated.\n */\nexport function markSubmitted(report: SearchEmailReport, inboxId: string, receipts: Receipt[]): MarkedSearchReport {\n  const submitted = new Set<string>();\n  for (const receipt of receipts) {\n    if (receipt.inboxId === inboxId) {\n      submitted.add(receipt.messageId);\n    }\n  }\n\n  return {\n    total: report.total,\n    nextOffset: report.nextOffset,\n    messages: report.messages.map((msg) => ({\n      ...msg,\n      submitted: submitted.has(msg.messageId),\n    })),\n  };\n}\n// FACTORY:END mark-submitted"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 6 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write just the function.

### Tool write_function

```
{"marker":"mark-submitted","code":"/**\n * `report` with `submitted` added to each message: true if some receipt (any status) has this\n * inboxId AND that messageId. Everything else is unchanged; inputs are not mutated.\n */\nexport function markSubmitted(report: SearchEmailReport, inboxId: string, receipts: Receipt[]): MarkedSearchReport {\n  const submitted = new Set<string>();\n  for (const receipt of receipts) {\n    if (receipt.inboxId === inboxId) {\n      submitted.add(receipt.messageId);\n    }\n  }\n\n  return {\n    total: report.total,\n    nextOffset: report.nextOffset,\n    messages: report.messages.map((msg) => ({\n      ...msg,\n      submitted: submitted.has(msg.messageId),\n    })),\n  };\n}"}
```

→

```
OK: wrote 21 lines between the mark-submitted markers; all functions written
```

## Stopped: every marker written
