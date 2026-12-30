# implement server

target: packages/server/src/server.ts
markers: respond-to-email, respond-to-agent-email

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing patterns and helpers available.

### Tool read_file

```
{"path":"packages/server/src/server.ts"}
```

→

```
    1  import { readFile, stat } from "node:fs/promises";
    2  import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
    3  import { join } from "node:path";
    4  import { SERVER_HOST } from "@finapp/shared";
    5  import { exportInput } from "@finapp/shared/agent-inputs";
    6  import { parseQuery, readAgentReport } from "./agent-api.ts";
    7  import {
    8    AGENT_BANK_ROUTES,
    9    applyBankRequest,
   10    BANK_ROUTES,
   11    bankConnectionsReport,
   12  } from "./bank-api.ts";
   13  import type { Banks } from "./banks.ts";
   14  import { applyChange, CHANGE_PATHS } from "./change-api.ts";
   15  import { applyChatRequest, CHAT_ROUTES } from "./chat-api.ts";
   16  import type { Chat } from "./chat.ts";
   17  import { buildExport } from "./exports.ts";
   18  import { AGENT_EMAIL_ROUTES, applyEmailRequest, EMAIL_ROUTES, readAgentEmail } from "./email-api.ts";
   19  import type { Email } from "./email.ts";
   20  import { ChangeError } from "./labeling.ts";
   21  import { readPdfLines } from "./pdf-text.ts";
   22  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
   23  import { readOverview } from "./overview.ts";
   24  import { currentRevision } from "./queue.ts";
   25  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   26  import { DataFileError } from "./storage.ts";
   27  
   28  export type RunningServer = {
   29    host: string;
   30    port: number;
   31    url: string;
   32    close(): Promise<void>;
   33  };
   34  
   35  /**
   36   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   37   * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
   38   * behind /api/chat, and with a Plaid set the banks behind /api/banks.
   39   */
   40  export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat; banks?: Banks; email?: Email };
   41  
   42  const SECURITY_HEADERS = {
   43    "Content-Security-Policy":
   44      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   45    "X-Content-Type-Options": "nosniff",
   46    "Referrer-Policy": "no-referrer",
   47    "Cache-Control": "no-cache",
   48  };
   49  
   50  /** The largest request body a change may send. */
   51  const MAX_BODY_BYTES = 256 * 1024;
   52  /** The same for /api/import/save, which carries a whole statement's rows. */
   53  const MAX_IMPORT_BODY_BYTES = 2 * 1024 * 1024;
   54  /** The route that reads an uploaded PDF, and the largest file it takes. */
   55  const PDF_PATH = "/api/import/pdf";
   56  const MAX_PDF_BYTES = 10 * 1024 * 1024;
   57  
   58  const TEXT_PLAIN = "text/plain; charset=utf-8";
   59  const JSON_TYPE = "application/json; charset=utf-8";
   60  
   61  /**
   62   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   63   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   64   * then ends the response with `body`. Never adds CORS headers. No special case for
   65   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   66   */
   67  function respond(
   68    res: ServerResponse,
   69    status: number,
   70    contentType: string,
   71    body: string | Buffer,
   72    extraHeaders: Record<string, string> = {},
   73  ): void {
   74    const headers = {
   75      ...SECURITY_HEADERS,
   76      "Content-Type": contentType,
   77      "Content-Length": Buffer.byteLength(body),
   78      ...extraHeaders,
   79    };
   80    res.writeHead(status, headers);
   81    res.end(body);
   82  }
   83  
   84  /**
   85   * Answers GET or HEAD /api/export, after the token check. `query` is the text after "?", or "".
   86   * Every reply is sent with respond() and "Cache-Control": "no-store"; errors are TEXT_PLAIN.
   87   * In order:
   88   * - parseQuery(query) is null (a repea
```

### Tool read_file

```
{"path":"packages/server/src/email-http.test.ts"}
```

→

```
    1  // AC5, AC10 and AC11: the email routes, over a hand-made Email and then the sample one.
    2  import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { EmailState } from "@finapp/shared/email";
    7  import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { applyEmailRequest, emailInboxesReport, readAgentEmail, readEmailReport, searchEmailReport } from "./email-api.ts";
    9  import { createEmail, type Email } from "./email.ts";
   10  import { EmailError, GONE_MESSAGE, REFUSED_MESSAGE, type MailBody } from "./mail-source.ts";
   11  import { createSampleSource } from "./sample-mail.ts";
   12  import { startServer, type RunningServer } from "./server.ts";
   13  
   14  const TOKEN = "a1".repeat(32);
   15  const AGENT_TOKEN = "b2".repeat(32);
   16  const ID = "00000000-0000-4000-8000-000000000001";
   17  const STATE: EmailState = {
   18    sample: false, checking: false, setup: null,
   19    inboxes: [{ id: ID, name: "Gmail", provider: "gmail", address: "MARKaddress@example.com", status: "ok", checkedAt: "2026-01-01T00:00:00.000Z" }],
   20  };
   21  const MESSAGE: MailBody = {
   22    messageId: "1-2", receivedAt: "2026-01-02T00:00:00.000Z", attachments: 1, senderName: "Shop 12345678",
   23    senderAddress: "a@shop.example", subject: "see https://x.example/a", body: "Total $5\nref 87654321 www.x.example", cut: false,
   24  };
   25  const { body: _body, cut: _cut, ...SUMMARY } = MESSAGE;
   26  
   27  const email = {
   28    state: vi.fn(() => STATE),
   29    connect: vi.fn(async () => STATE),
   30    check: vi.fn(() => STATE),
   31    remove: vi.fn(async () => STATE),
   32    search: vi.fn(async () => ({ total: 3, messages: [SUMMARY] })),
   33    read: vi.fn(async () => MESSAGE),
   34    close: vi.fn(async () => {}),
   35  } satisfies Email;
   36  
   37  const CONNECT = { provider: "gmail", address: " me@example.com ", password: "abcd efgh\tijkl mnop" };
   38  
   39  describe("emailInboxesReport", () => {
   40    it("never holds an address or provider", () => {
   41      expect(emailInboxesReport(STATE)).toStrictEqual({
   42        sample: false, setup: null, inboxes: [{ inboxId: ID, name: "Gmail", status: "ok", checkedAt: "2026-01-01T00:00:00.000Z" }],
   43      });
   44    });
   45  });
   46  
   47  const untrusted = { senderName: "Shop [number]", senderAddress: "a@shop.example", subject: "see [link]" };
   48  
   49  describe("searchEmailReport", () => {
   50    it("cleans and marks the text as untrusted, and gives the next offset", () => {
   51      expect(searchEmailReport({ total: 3, messages: [MESSAGE] }, 0)).toStrictEqual({
   52        total: 3, nextOffset: 1, messages: [{ messageId: "1-2", receivedAt: MESSAGE.receivedAt, attachments: 1, untrusted }],
   53      });
   54      expect(searchEmailReport({ total: 3, messages: [SUMMARY] }, 2).nextOffset).toBeNull();
   55      expect(searchEmailReport({ total: 3, messages: [] }, 9)).toStrictEqual({ total: 3, nextOffset: null, messages: [] });
   56    });
   57  });
   58  
   59  describe("readEmailReport", () => {
   60    it("cleans the body and says when anything was cut", () => {
   61      expect(readEmailReport(MESSAGE)).toStrictEqual({
   62        messageId: "1-2", receivedAt: MESSAGE.receivedAt, attachments: 1, truncated: false,
   63        untrusted: { ...untrusted, body: "Total $5\nref [number] [link]" },
   64      });
   65      expect(readEmailReport({ ...MESSAGE, cut: true }).truncated).toBe(true);
   66      const long = readEmailReport({ ...MESSAGE, body: "é".repeat(20_001) });
   67      expect(long.truncated).toBe(true);
   68      expect(Array.from(long.untrusted.body)).toHaveLength(20_000);
   69    });
   70  });
   71  
   72  describe("applyEmailRequest", () => {
   73    beforeEa
```

## Turn 2 (tool_calls)

### Thinking

Let me continue reading the server.ts file to see the respondToBanks and respondToAgentBanks functions that I need to copy the pattern from.

### Tool read_file

```
{"path":"packages/server/src/server.ts","start_line":400}
```

→

```
  400    if (routeMethod === "GET") {
  401      if (method !== "GET" && method !== "HEAD") {
  402        respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
  403        return;
  404      }
  405    } else if (routeMethod === "POST") {
  406      if (method !== "POST") {
  407        respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
  408        return;
  409      }
  410    }
  411  
  412    if (api === undefined) {
  413      respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  414      return;
  415    }
  416  
  417    if (!isAllowedToken(req.headers.authorization, api.token)) {
  418      respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
  419      return;
  420    }
  421  
  422    if (api.chat === undefined) {
  423      respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  424      return;
  425    }
  426  
  427    let body = "";
  428    if (routeMethod === "POST") {
  429      let read: string | null;
  430      try {
  431        read = await readBody(req, MAX_BODY_BYTES);
  432      } catch {
  433        respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  434        return;
  435      }
  436      if (read === null) {
  437        respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
  438        return;
  439      }
  440      body = read;
  441    }
  442  
  443    try {
  444      const result = await applyChatRequest(api.chat, path, body);
  445      const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
  446      respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  447    } catch {
  448      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  449    }
  450  }
  451  
  452  /**
  453   * Answers a request to one of BANK_ROUTES that has passed the Host and Origin checks, exactly like
  454   * respondToChat above (same order, limits, headers and error forms), with BANK_ROUTES, api.banks in
  455   * place of api.chat, and applyBankRequest(api.banks, path, body): method (405 with Allow "GET, HEAD"
  456   * or "POST"); api undefined: 404; the dashboard token api.token (the agent's is refused): 401;
  457   * api.banks undefined: 404 "Not found"; POST only: readBody(req, MAX_BODY_BYTES), null: 413
  458   * "Request too large"; reply with applyBankRequest's status and body (JSON_TYPE for 200, else
  459   * TEXT_PLAIN); any failure: 500 "Internal error". Every reply has "Cache-Control": "no-store".
  460   * Never rejects. Logs nothing.
  461   */
  462  async function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  463    const method = req.method;
  464    const routeMethod = BANK_ROUTES.get(path);
  465  
  466    if (routeMethod === "GET") {
  467      if (method !== "GET" && method !== "HEAD") {
  468        respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
  469        return;
  470      }
  471    } else if (routeMethod === "POST") {
  472      if (method !== "POST") {
  473        respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
  474        return;
  475      }
  476    }
  477  
  478    if (api === undefined) {
  479      respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  480      return;
  481    }
  482  
  483    if (!isAllowedToken(req.headers.authorization, api.token)) {
  484      respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
  485      return;
  486    }
  487  
  488    if (api.banks === undefined) {
  489      respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  490      return;
  491    }
  4
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture of the patterns. Let me also check the email-api.ts to understand the types returned by applyEmailRequest and readAgentEmail.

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
   12  import { parseQuery } from "./agent-api.ts";
   13  import type { Email } from "./email.ts";
   14  import { EmailError, type MailBody, type MailPage } from "./mail-source.ts";
   15  
   16  export type EmailReply = { status: 200 | 400 | 404 | 409 | 502; body: string };
   17  
   18  /** The dashboard's email routes and the one method each accepts (GET includes HEAD). */
   19  export const EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   20    ["/api/email", "GET"],
   21    ["/api/email/connect", "POST"],
   22    ["/api/email/check", "POST"],
   23    ["/api/email/remove", "POST"],
   24  ]);
   25  
   26  /** The agent's email routes. All are reads. */
   27  export const AGENT_EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
   28    ["/api/agent/email-inboxes", "GET"],
   29    ["/api/agent/search-email", "GET"],
   30    ["/api/agent/read-email", "GET"],
   31  ]);
   32  
   33  export const MAX_BODY_CHARS = 20_000;
   34  
   35  export type EmailInboxesReport = {
   36    sample: boolean;
   37    setup: string | null;
   38    inboxes: { inboxId: string; name: string; status: InboxStatus; checkedAt: string | null }[];
   39  };
   40  
   41  type Untrusted = { senderName: string; senderAddress: string; subject: string };
   42  export type SearchEmailReport = {
   43    total: number;
   44    nextOffset: number | null;
   45    messages: { messageId: string; receivedAt: string; attachments: number; untrusted: Untrusted }[];
   46  };
   47  export type ReadEmailReport = {
   48    messageId: string;
   49    receivedAt: string;
   50    attachments: number;
   51    truncated: boolean;
   52    untrusted: Untrusted & { body: string };
   53  };
   54  
   55  // FACTORY:BEGIN email-inboxes-report
   56  /**
   57   * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,
   58   * checkedAt }] }. Never an address, provider or password, and no other key.
   59   */
   60  export function emailInboxesReport(state: EmailState): EmailInboxesReport {
   61    return {
   62      sample: state.sample,
   63      setup: state.setup,
   64      inboxes: state.inboxes.map((inbox) => ({
   65        inboxId: inbox.id,
   66        name: inbox.name,
   67        status: inbox.status,
   68        checkedAt: inbox.checkedAt,
   69      })),
   70    };
   71  }
   72  // FACTORY:END email-inboxes-report
   73  
   74  // FACTORY:BEGIN search-email-report
   75  /**
   76   * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
   77   * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
   78   * and the page is not empty, else null. senderName, senderAddress and subject go through
   79   * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
   80   * body) are never copied.
   81   */
   82  export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
   83    const messages = page.messages.map((msg) => ({
   84      messageId: msg.messageId,
   85      receivedAt: msg.receivedAt,
   86      attachments: msg.attachments,
   87      untrusted: {
   88        senderName: cleanEmailLine(msg.senderName),
   89        senderAddress: cleanEmailLine(msg.senderAddress),
   90        subject: cleanEmailLine(msg.subject),
   91      },
   92    }));
   93  
   94    const nextOffset =
   95      page.messages.length > 0 && offset + page.messages.length < page.total
   96        ? offset + page.messages.length
   97 
```

## Turn 4 (tool_calls)

### Thinking

Now I have a complete understanding of both functions. Let me implement them:

1. `respondToEmail` - follows the pattern of `respondToBanks`:
   - Method check (GET/HEAD for GET routes, POST for POST routes) → 405 with Allow header
   - api undefined → 404
   - Token check with api.token (agent's refused) → 401
   - api.email undefined → 404
   - POST only: readBody(req, MAX_BODY_BYTES), null → 413
   - applyEmailRequest(api.email, path, body) → reply with status and body (JSON_TYPE for 200, TEXT_PLAIN otherwise)
   - any failure → 500 "Internal error"
   - Every reply has "Cache-Control": "no-store"
   - Never rejects. Logs nothing.

2. `respondToAgentEmail` - follows the pattern of `respondToAgentBanks`:
   - Method other than GET or HEAD → 405 with "Allow: GET, HEAD"
   - api undefined → 404
   - Token must be api.agentToken (when api.agentToken is undefined the path is not an agent path: the dashboard token is checked and the answer is then 404) → 401
   - api.email undefined → 404
   - readAgentEmail(api.email, path, query) → reply with status and body (JSON_TYPE for 200, TEXT_PLAIN otherwise)
   - any failure → 500 "Internal error"
   - Every reply has "Cache-Control": "no-store"
   - Never rejects. Logs nothing.

Let me write both functions.

### Tool write_function

```
{"marker":"respond-to-email","code":"async function respondToEmail(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {\n  const method = req.method;\n  const routeMethod = EMAIL_ROUTES.get(path);\n\n  if (routeMethod === \"GET\") {\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  } else if (routeMethod === \"POST\") {\n    if (method !== \"POST\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.email === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let body = \"\";\n  if (routeMethod === \"POST\") {\n    let read: string | null;\n    try {\n      read = await readBody(req, MAX_BODY_BYTES);\n    } catch {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    if (read === null) {\n      respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    body = read;\n  }\n\n  try {\n    const result = await applyEmailRequest(api.email, path, body);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}"}
```

→

```
OK: wrote 64 lines between the respond-to-email markers; still to write: respond-to-agent-email
```

### Tool write_function

```
{"marker":"respond-to-agent-email","code":"async function respondToAgentEmail(req: IncomingMessage, res: ServerResponse, path: string, query: string, api: ApiOptions | undefined): Promise<void> {\n  if (req.method !== \"GET\" && req.method !== \"HEAD\") {\n    respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  const tokenToUse = api.agentToken !== undefined ? api.agentToken : api.token;\n  if (!isAllowedToken(req.headers.authorization, tokenToUse)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.agentToken === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.email === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  try {\n    const result = await readAgentEmail(api.email, path, query);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}"}
```

→

```
OK: wrote 44 lines between the respond-to-agent-email markers; all functions written
```

## Stopped: every marker written
