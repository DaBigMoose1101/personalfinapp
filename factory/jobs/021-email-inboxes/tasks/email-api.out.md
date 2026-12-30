# implement email-api

target: packages/server/src/email-api.ts
markers: email-inboxes-report, search-email-report, read-email-report, apply-email-request, read-agent-email

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the context needed to implement these functions.

I need to:
1. Read the target file `packages/server/src/email-api.ts` to see existing imports and types
2. Read related files for type definitions and helper functions
3. Implement each function according to the specs

Let me start by reading the target file and the related context files.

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
   61    throw new Error("not implemented");
   62  }
   63  // FACTORY:END email-inboxes-report
   64  
   65  // FACTORY:BEGIN search-email-report
   66  /**
   67   * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
   68   * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
   69   * and the page is not empty, else null. senderName, senderAddress and subject go through
   70   * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
   71   * body) are never copied.
   72   */
   73  export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
   74    throw new Error("not implemented");
   75  }
   76  // FACTORY:END search-email-report
   77  
   78  // FACTORY:BEGIN read-email-report
   79  /**
   80   * The cleaned message, with exactly the keys of ReadEmailReport. body is
   81   * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's
   82   * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts
   83   * appear only inside `untrusted`.
   84   */
   85  export function readEmailReport(message: MailBody): ReadEmailReport {
   86    throw new Error("not implemented");
   87  }
   88  // FACTORY:END read-email-report
   89  
   90  // FACTORY:BEGIN apply-email-request
   91  /**
   92   * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is

```

### Tool read_file

```
{"path":"packages/shared/src/agent-inputs.ts"}
```

→

```
    1  // The inputs of the tools and of the dashboard's changes. The MCP server and the local server
    2  // check the tools' inputs with the same schemas.
    3  import { z } from "zod";
    4  import { cleanBankText } from "./bank-text.ts";
    5  import { CHAT_AGENTS, MAX_CHAT_TEXT, type ChatAgentId } from "./chat.ts";
    6  import { EMAIL_PROVIDERS, type EmailProviderId } from "./email.ts";
    7  import { EXPORT_DATA_SETS, EXPORT_FORMATS } from "./export.ts";
    8  import { parseDollars, parseDollarsOrZero, parsePercent } from "./money.ts";
    9  import { MAX_IMPORT_ROWS } from "./statement.ts";
   10  import { budgetCategorySchema, categorySchema, chartFields, checkChartFields, checkMetricFields, goalNameSchema, metricFields, metricSpecSchema } from "./schemas.ts";
   11  
   12  const date = z.iso.date();
   13  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
   14  
   15  const fromNotAfterTo = (value: { from?: string; to?: string }) =>
   16    value.from === undefined || value.to === undefined || value.from <= value.to;
   17  const FROM_AFTER_TO = { path: ["from"], message: "from must not be later than to" };
   18  
   19  export const accountsInput = z.strictObject({});
   20  
   21  export const transactionsInput = z
   22    .strictObject({
   23      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   24      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   25      accountId: z.string().min(1).max(200).optional().describe("An account id from get_accounts"),
   26      category: z.union([z.literal("unlabeled"), categorySchema]).optional().describe('A category name from get_categories, or "unlabeled"'),
   27      search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
   28      limit: z.int().min(1).max(100).default(25),
   29      offset: z.int().min(0).max(1_000_000).default(0),
   30    })
   31    .refine(fromNotAfterTo, FROM_AFTER_TO);
   32  
   33  export const categoriesInput = z.strictObject({
   34    merchant: z.string().min(1).max(240).optional().describe("Only the user's choices for this merchant, copied exactly"),
   35  });
   36  
   37  export const cashFlowInput = z.strictObject({
   38    toMonth: month.optional().describe("Newest month to include, YYYY-MM"),
   39    months: z.int().min(1).max(36).default(12),
   40  });
   41  
   42  export const moneyFlowInput = z
   43    .strictObject({
   44      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   45      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   46      groupBy: z.enum(["category", "merchant"]).default("category").describe("How to group money going out"),
   47      limit: z.int().min(1).max(100).default(20).describe("Most groups to list on each side"),
   48    })
   49    .refine(fromNotAfterTo, FROM_AFTER_TO);
   50  
   51  /** A name that can't be used as an object key without surprises. */
   52  const notProto = (value: string) => value !== "__proto__";
   53  const transactionId = z.string().min(1).max(200).refine(notProto).describe("A transaction id from list_transactions");
   54  const merchant = z.string().min(1).max(240).refine(notProto).describe("A merchant, copied exactly from list_transactions");
   55  const oneLabel = z.strictObject({ transactionId, category: categorySchema });
   56  
   57  export const labelTransactionsInput = z.strictObject({
   58    labels: z
   59      .array(oneLabel)
   60      .min(1)
   61      .max(100)
   62      .refine((items) => new Set(items.map((item) => item.transactionId)).size === items.length, {
   63        message: "Each transactionId may appear only once",
   64      }),
   65  });
   66  export const proposeRuleInput = z.strictObject({ merchant, category: categorySchema });
   67  export const setLabelInput = oneLabel;
   68  /** The name is checked further by addCategory, which can say what is wrong with it. */
   69  expo
```

### Tool read_file

```
{"path":"packages/shared/src/email-text.ts"}
```

→

```
    1  // Makes email text safe to hand to an agent. No zod.
    2  // Every function here runs in linear time, and none ever catches an error to return its input.
    3  
    4  // FACTORY:BEGIN normalize-email-space
    5  /**
    6   * Step 1 of cleanEmailText. In order:
    7   * - "\r\n" and "\r" become "\n";
    8   * - every other control, format, surrogate, line separator or paragraph separator character
    9   *   (\p{Cc} \p{Cf} \p{Cs} \p{Zl} \p{Zp}, but NOT "\n") becomes one space each;
   10   * - each run of whitespace other than "\n" becomes one space;
   11   * - every line is trimmed (no space just before or after a "\n");
   12   * - 3 or more "\n" in a row become 2;
   13   * - the whole result is trimmed.
   14   * Use regular expressions that cannot backtrack quadratically: collapse the runs first
   15   * (/[^\S\n]+/g), then remove the single spaces around "\n" (/ ?\n ?/g).
   16   */
   17  export function normalizeEmailSpace(text: string): string {
   18    // 1. \r\n and \r become \n
   19    let result = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
   20  
   21    // 2. Other control, format, surrogate, line/paragraph separator chars become spaces (but NOT \n)
   22    result = result.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, (m) => (m === "\n" ? m : " "));
   23  
   24    // 3. Each run of whitespace other than \n becomes one space
   25    result = result.replace(/[^\S\n]+/g, " ");
   26  
   27    // 4. Trim every line (no space just before or after a \n)
   28    result = result.replace(/ ?\n ?/g, "\n");
   29  
   30    // 5. 3 or more \n in a row become 2
   31    result = result.replace(/\n{3,}/g, "\n\n");
   32  
   33    // 6. Trim the whole result
   34    result = result.trim();
   35  
   36    return result;
   37  }
   38  // FACTORY:END normalize-email-space
   39  
   40  // FACTORY:BEGIN mask-links
   41  /**
   42   * Step 2: link addresses become "[link]". Work token by token, where a token is a maximal run
   43   * of characters that are not whitespace, "<", ">" or '"' (text.replace(/[^\s<>"]+/g, ...)).
   44   * In a token, find the earliest index where a link starts; the token from there to its end
   45   * becomes "[link]" and what is before stays. A link starts at:
   46   * a) a scheme followed by "://": /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//
   47   * b) "www.", "mailto:" or "tel:" (any case), not preceded by a letter or digit (\p{L} \p{N})
   48   *    and followed by at least one more character;
   49   * c) a bare domain directly followed by "/", "?" or "#", optionally with a port (":" and 1 to
   50   *    5 digits) in between. To find it, take each maximal run of [\p{L}\p{M}\p{N}_.-] (use the
   51   *    lookbehind (?<![\p{L}\p{M}\p{N}_.-]) so the scan stays linear), check what follows the run,
   52   *    split the run on ".", and require a last label of 2 or more letters (\p{L}) with a
   53   *    non-empty label before it. The link starts where the run's last unbroken chain of
   54   *    non-empty labels starts.
   55   * "Total $12.00<https://a.co/x>" gives "Total $12.00<[link]>". "Amazon.com", "and/or",
   56   * "$12.00/month", "Tel: 555" and "Hotel:Ritz" stay as they are. Never a regular expression with
   57   * nested quantifiers that can backtrack: the input can be 512 KiB.
   58   */
   59  export function maskLinks(text: string): string {
   60    // Split into tokens: maximal runs of non-whitespace, <, >, "
   61    const tokens = text.split(/([^\s<>"]+)/g);
   62  
   63    return tokens.map((token) => {
   64      if (!token) return token;
   65  
   66      // Check for scheme://
   67      const schemeMatch = token.match(
   68        /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//,
   69      );
   70      if (schemeMatch) {
   71        return token.slice(0, schemeMatch.index) + "[link]";
   72      }
   73  
   74      // Check for www., mailto:, tel: (case insensitive)
   75      const prefixMatch = token.match(
   76        /(?<![\p{L
```

## Turn 2 (tool_calls)

### Thinking

Now I need to read the mail-source.ts to understand the types and Email class, and also check the bank-api.ts for reference patterns.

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

## Turn 3 (tool_calls)

### Thinking

Now let me read the email.ts file to understand the Email class interface:

### Tool read_file

```
{"path":"packages/server/src/email.ts"}
```

→

```
    1  // The connected inboxes of one data set: connecting, checking, removing, searching and reading.
    2  import { randomUUID } from "node:crypto";
    3  import type { ConnectInboxInput, ReadEmailInput, SearchEmailInput } from "@finapp/shared/agent-inputs";
    4  import { EMAIL_PROVIDERS, type EmailState, type InboxStatus } from "@finapp/shared/email";
    5  import { emailInboxesFile, loadEmailInboxes } from "./email-files.ts";
    6  import {
    7    EmailError,
    8    MAX_INBOXES,
    9    REFUSED_MESSAGE,
   10    SAMPLE_MODE_MESSAGE,
   11    TOO_MANY_INBOXES_MESSAGE,
   12    UNKNOWN_INBOX_MESSAGE,
   13    UNREACHABLE_MESSAGE,
   14    type MailAccount,
   15    type MailBody,
   16    type MailPage,
   17    type MailSource,
   18  } from "./mail-source.ts";
   19  import { enqueue } from "./queue.ts";
   20  import { SAMPLE_ACCOUNT } from "./sample-mail.ts";
   21  import { writeDataFile } from "./storage.ts";
   22  
   23  export type Email = {
   24    state(): EmailState;
   25    connect(input: ConnectInboxInput): Promise<EmailState>;
   26    check(): EmailState;
   27    remove(inboxId: string): Promise<EmailState>;
   28    search(input: SearchEmailInput): Promise<MailPage>;
   29    read(input: ReadEmailInput): Promise<MailBody>;
   30    close(): Promise<void>;
   31  };
   32  
   33  export type EmailOptions = {
   34    source: MailSource;
   35    sample: boolean;
   36    configDir: string;
   37    /** The inbox file's name; not used in sample mode. */
   38    fileName: string;
   39    now?: () => Date;
   40  };
   41  
   42  export class EmailManager implements Email {
   43    private options: EmailOptions;
   44    private accounts: MailAccount[];
   45    private setup: string | null;
   46    private checking = false;
   47    private closed = false;
   48    /** Inbox id to its last result. An inbox without one is "unchecked". */
   49    private statuses = new Map<string, { status: InboxStatus; checkedAt: string }>();
   50    /** Inbox id to the controller that aborts its operations. */
   51    private aborts = new Map<string, AbortController>();
   52    /** Aborts every operation, including a connect still signing in. */
   53    private closing = new AbortController();
   54    /** Operations on the source that have not settled. */
   55    private running = new Set<Promise<unknown>>();
   56  
   57    constructor(options: EmailOptions, accounts: MailAccount[], setup: string | null) {
   58      this.options = options;
   59      this.accounts = accounts;
   60      this.setup = setup;
   61    }
   62  
   63    // FACTORY:BEGIN email-state
   64    /**
   65     * A fresh copy: { sample, checking, setup, inboxes }, one inbox per this.accounts in order:
   66     * { id, name, provider, address, status, checkedAt }. name is the provider's label from
   67     * EMAIL_PROVIDERS, with " 2", " 3", ... for later accounts of the same provider. status and
   68     * checkedAt come from this.statuses, else "unchecked" and null. Never the password.
   69     */
   70    state(): EmailState {
   71      throw new Error("not implemented");
   72    }
   73    // FACTORY:END email-state
   74  
   75    // FACTORY:BEGIN email-run
   76    /**
   77     * Runs one source operation for an inbox and records how it went. The signal given to `work`
   78     * is AbortSignal.any([this.closing.signal, the controller of account.id in this.aborts
   79     * (created if missing)]). The promise is kept in this.running until it settles. If already
   80     * closed, reject with new EmailError(UNREACHABLE_MESSAGE, 502) without calling `work`.
   81     * Afterwards, only if the signal is not aborted and the account id is still in this.accounts,
   82     * set this.statuses: success -> "ok"; EmailError with REFUSED_MESSAGE -> "refused"; EmailError
   83     * with status 502 otherwise -> "unreachable"; any other EmailError (the inbox answered) ->
   84     * "ok"; any other error -> "unreachabl
```

### Tool read_file

```
{"path":"packages/server/src/agent-api.ts","start_line":1,"end_line":60}
```

→

```
    1  // The reports behind /api/agent/<name>. Read-only.
    2  import { accountsInput, cashFlowInput, categoriesInput, costCutsInput, debtPayoffInput, forecastInput, listChartsInput, metricsInput, moneyFlowInput, plansInput, spendingLimitInput, transactionsInput } from "@finapp/shared/agent-inputs";
    3  import {
    4    accountsReport,
    5    cashFlowReport,
    6    categoriesReport,
    7    forecastReport,
    8    moneyFlowReport,
    9    ReportInputError,
   10    spendingLimitReport,
   11    costCutsReport,
   12    debtPayoffReport,
   13    transactionsReport,
   14  } from "@finapp/shared/reports";
   15  import { metricsReport } from "./metrics.ts";
   16  import { readDataSet, readDebtPayoff, readLabelSources, sortCharts } from "./overview.ts";
   17  import { plansReport } from "./plans.ts";
   18  import { CATEGORIES_FILE, listCharts, readDataFile } from "./storage.ts";
   19  
   20  export type AgentReply = { status: 200 | 400 | 404; body: string };
   21  
   22  /** Query keys whose values are numbers. */
   23  const NUMBER_KEYS = new Set(["limit", "offset", "months"]);
   24  
   25  /**
   26   * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
   27   * if any key appears more than once, or if any key is "__proto__". The value of a key in NUMBER_KEYS becomes a number only if
   28   * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
   29   * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
   30   */
   31  export function parseQuery(query: string): Record<string, unknown> | null {
   32    const params = new URLSearchParams(query);
   33    const entries: [string, string][] = [];
   34  
   35    for (const [key, value] of params.entries()) {
   36      entries.push([key, value]);
   37    }
   38  
   39    // Check for duplicate keys and "__proto__"
   40    const keyCount = new Map<string, number>();
   41    for (const [key] of entries) {
   42      if (key === "__proto__") return null;
   43      keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
   44    }
   45    for (const count of keyCount.values()) {
   46      if (count > 1) return null;
   47    }
   48  
   49    // Build pairs with number conversion
   50    const pairs: [string, unknown][] = [];
   51    for (const [key, value] of entries) {
   52      if (NUMBER_KEYS.has(key)) {
   53        if (/^\d{1,7}$/.test(value)) {
   54          pairs.push([key, Number(value)]);
   55        } else {
   56          pairs.push([key, value]);
   57        }
   58      } else {
   59        pairs.push([key, value]);
   60      }
[lines 1-60 of 246]
```

## Turn 4 (tool_calls)

### Thinking

Now let me read the test file to understand what's expected:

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

## Turn 5 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me also check the EmailState type from the shared email module:

### Tool grep

```
{"pattern":"export (type|interface) EmailState","path":"packages/shared/src/email.ts"}
```

→

```
packages/shared/src/email.ts:24: export type EmailState = { sample: boolean; checking: boolean; setup: string | null; inboxes: EmailInbox[] };
```

## Turn 6 (tool_calls)

### Thinking

Good. Now let me understand the structure better. Let me look at the EmailInbox type:

### Tool grep

```
{"pattern":"type EmailInbox","path":"packages/shared/src/email.ts"}
```

→

```
packages/shared/src/email.ts:14: export type EmailInbox = {
```

## Turn 7 (tool_calls)

### Thinking

Let me read the email.ts shared file to see the types:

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

## Turn 8 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement the 5 functions:

1. **emailInboxesReport**: Takes `EmailState` and returns `EmailInboxesReport` with only `{ sample, setup, inboxes: [{ inboxId, name, status, checkedAt }] }`. No address, provider, or password.

2. **searchEmailReport**: Takes `MailPage` and `offset`, returns `SearchEmailReport`. Each message's senderName, senderAddress, subject go through `cleanEmailLine` and appear only inside `untrusted`. Extra properties (like body) are never copied. `nextOffset` is `offset + page.messages.length` when that is less than `total` and the page is not empty, else `null`.

3. **readEmailReport**: Takes `MailBody`, returns `ReadEmailReport`. `body` is `cleanEmailText(message.body, MAX_BODY_CHARS)`. `truncated` is `message.cut` or the cleaning's `truncated`. senderName, senderAddress, subject go through `cleanEmailLine`.

4. **applyEmailRequest**: Handles EMAIL_ROUTES. For POST routes, parse JSON, validate with zod schemas, then call email methods. EmailError gets its status.

5. **readAgentEmail**: Handles AGENT_EMAIL_ROUTES. Parse query, validate with zod schemas, call appropriate methods.

Let me implement them one by one.

### Reply

Now I have all the context needed. Let me implement each function:

### Tool write_function

```
{"marker":"email-inboxes-report","code":"// FACTORY:BEGIN email-inboxes-report\n/**\n * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,\n * checkedAt }] }. Never an address, provider or password, and no other key.\n */\nexport function emailInboxesReport(state: EmailState): EmailInboxesReport {\n  return {\n    sample: state.sample,\n    setup: state.setup,\n    inboxes: state.inboxes.map((inbox) => ({\n      inboxId: inbox.id,\n      name: inbox.name,\n      status: inbox.status,\n      checkedAt: inbox.checkedAt,\n    })),\n  };\n}\n// FACTORY:END email-inboxes-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"search-email-report","code":"// FACTORY:BEGIN search-email-report\n/**\n * The cleaned page: { total, nextOffset, messages }, with exactly the keys of\n * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total\n * and the page is not empty, else null. senderName, senderAddress and subject go through\n * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a\n * body) are never copied.\n */\nexport function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {\n  const messages = page.messages.map((msg) => ({\n    messageId: msg.messageId,\n    receivedAt: msg.receivedAt,\n    attachments: msg.attachments,\n    untrusted: {\n      senderName: cleanEmailLine(msg.senderName),\n      senderAddress: cleanEmailLine(msg.senderAddress),\n      subject: cleanEmailLine(msg.subject),\n    },\n  }));\n\n  const nextOffset =\n    page.messages.length > 0 && offset + page.messages.length < page.total\n      ? offset + page.messages.length\n      : null;\n\n  return {\n    total: page.total,\n    nextOffset,\n    messages,\n  };\n}\n// FACTORY:END search-email-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"read-email-report","code":"// FACTORY:BEGIN read-email-report\n/**\n * The cleaned message, with exactly the keys of ReadEmailReport. body is\n * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's\n * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts\n * appear only inside `untrusted`.\n */\nexport function readEmailReport(message: MailBody): ReadEmailReport {\n  const cleaned = cleanEmailText(message.body, MAX_BODY_CHARS);\n\n  return {\n    messageId: message.messageId,\n    receivedAt: message.receivedAt,\n    attachments: message.attachments,\n    truncated: message.cut || cleaned.truncated,\n    untrusted: {\n      senderName: cleanEmailLine(message.senderName),\n      senderAddress: cleanEmailLine(message.senderAddress),\n      subject: cleanEmailLine(message.subject),\n      body: cleaned.text,\n    },\n  };\n}\n// FACTORY:END read-email-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"apply-email-request","code":"// FACTORY:BEGIN apply-email-request\n/**\n * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is\n * JSON.stringify of the EmailState.\n * - \"/api/email\": email.state() (`text` is ignored).\n * - POST routes: JSON.parse(text) fails: 400 \"Invalid input\". Then safeParse with\n *   connectInboxInput (\"/connect\"), chatEmptyInput (\"/check\", only {}), inboxIdInput\n *   (\"/remove\"). Failure: 400 `Invalid input: <path of the first issue joined with \".\">`, or\n *   \"Invalid input\" when the path is empty. NEVER any value, unknown key or zod message (the\n *   body holds a password).\n *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).\n * - an EmailError: its status, and its message as the body. Other errors are not caught.\n * - any other path: 404 \"Not found\".\n */\nexport async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {\n  if (path === \"/api/email\") {\n    return { status: 200, body: JSON.stringify(email.state()) };\n  }\n\n  if (path === \"/api/email/connect\" || path === \"/api/email/check\" || path === \"/api/email/remove\") {\n    let parsed: unknown;\n    try {\n      parsed = JSON.parse(text);\n    } catch {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    let schema: typeof connectInboxInput | typeof chatEmptyInput | typeof inboxIdInput;\n    if (path === \"/api/email/connect\") {\n      schema = connectInboxInput;\n    } else if (path === \"/api/email/check\") {\n      schema = chatEmptyInput;\n    } else {\n      schema = inboxIdInput;\n    }\n\n    const result = schema.safeParse(parsed);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      if (path === \"/api/email/connect\") {\n        return { status: 200, body: JSON.stringify(await email.connect(result.data)) };\n      }\n      if (path === \"/api/email/check\") {\n        return { status: 200, body: JSON.stringify(email.check()) };\n      }\n      // path === \"/api/email/remove\"\n      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: error.status, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}\n// FACTORY:END apply-email-request"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"read-agent-email","code":"// FACTORY:BEGIN read-agent-email\n/**\n * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after\n * \"?\". parseQuery(query) null: 400 \"Invalid input\" (it already turns \"limit\" and \"offset\" into\n * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:\n * 400 \"Invalid input: <path>\" (or \"Invalid input\"), never a value.\n * - \"/api/agent/email-inboxes\": 200, emailInboxesReport(email.state())\n * - \"/api/agent/search-email\": 200, searchEmailReport(await email.search(data), data.offset)\n * - \"/api/agent/read-email\": 200, readEmailReport(await email.read(data))\n * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and\n * 500). Other errors are not caught. Any other path: 404 \"Not found\".\n */\nexport async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {\n  if (path === \"/api/agent/email-inboxes\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = emailInboxesInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/search-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = searchEmailInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      const page = await email.search(result.data);\n      return { status: 200, body: JSON.stringify(searchEmailReport(page, result.data.offset)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/read-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = readEmailInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      const body = await email.read(result.data);\n      return { status: 200, body: JSON.stringify(readEmailReport(body)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}\n// FACTORY:END read-agent-email"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 9 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"email-inboxes-report","code":"/**\n * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,\n * checkedAt }] }. Never an address, provider or password, and no other key.\n */\nexport function emailInboxesReport(state: EmailState): EmailInboxesReport {\n  return {\n    sample: state.sample,\n    setup: state.setup,\n    inboxes: state.inboxes.map((inbox) => ({\n      inboxId: inbox.id,\n      name: inbox.name,\n      status: inbox.status,\n      checkedAt: inbox.checkedAt,\n    })),\n  };\n}"}
```

→

```
OK: wrote 16 lines between the email-inboxes-report markers; still to write: search-email-report, read-email-report, apply-email-request, read-agent-email
```

### Tool write_function

```
{"marker":"search-email-report","code":"/**\n * The cleaned page: { total, nextOffset, messages }, with exactly the keys of\n * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total\n * and the page is not empty, else null. senderName, senderAddress and subject go through\n * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a\n * body) are never copied.\n */\nexport function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {\n  const messages = page.messages.map((msg) => ({\n    messageId: msg.messageId,\n    receivedAt: msg.receivedAt,\n    attachments: msg.attachments,\n    untrusted: {\n      senderName: cleanEmailLine(msg.senderName),\n      senderAddress: cleanEmailLine(msg.senderAddress),\n      subject: cleanEmailLine(msg.subject),\n    },\n  }));\n\n  const nextOffset =\n    page.messages.length > 0 && offset + page.messages.length < page.total\n      ? offset + page.messages.length\n      : null;\n\n  return {\n    total: page.total,\n    nextOffset,\n    messages,\n  };\n}"}
```

→

```
OK: wrote 30 lines between the search-email-report markers; still to write: read-email-report, apply-email-request, read-agent-email
```

### Tool write_function

```
{"marker":"read-email-report","code":"/**\n * The cleaned message, with exactly the keys of ReadEmailReport. body is\n * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's\n * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts\n * appear only inside `untrusted`.\n */\nexport function readEmailReport(message: MailBody): ReadEmailReport {\n  const cleaned = cleanEmailText(message.body, MAX_BODY_CHARS);\n\n  return {\n    messageId: message.messageId,\n    receivedAt: message.receivedAt,\n    attachments: message.attachments,\n    truncated: message.cut || cleaned.truncated,\n    untrusted: {\n      senderName: cleanEmailLine(message.senderName),\n      senderAddress: cleanEmailLine(message.senderAddress),\n      subject: cleanEmailLine(message.subject),\n      body: cleaned.text,\n    },\n  };\n}"}
```

→

```
OK: wrote 22 lines between the read-email-report markers; still to write: apply-email-request, read-agent-email
```

### Tool write_function

```
{"marker":"apply-email-request","code":"/**\n * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is\n * JSON.stringify of the EmailState.\n * - \"/api/email\": email.state() (`text` is ignored).\n * - POST routes: JSON.parse(text) fails: 400 \"Invalid input\". Then safeParse with\n *   connectInboxInput (\"/connect\"), chatEmptyInput (\"/check\", only {}), inboxIdInput\n *   (\"/remove\"). Failure: 400 `Invalid input: <path of the first issue joined with \".\">`, or\n *   \"Invalid input\" when the path is empty. NEVER any value, unknown key or zod message (the\n *   body holds a password).\n *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).\n * - an EmailError: its status, and its message as the body. Other errors are not caught.\n * - any other path: 404 \"Not found\".\n */\nexport async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {\n  if (path === \"/api/email\") {\n    return { status: 200, body: JSON.stringify(email.state()) };\n  }\n\n  if (path === \"/api/email/connect\" || path === \"/api/email/check\" || path === \"/api/email/remove\") {\n    let parsed: unknown;\n    try {\n      parsed = JSON.parse(text);\n    } catch {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    let schema: typeof connectInboxInput | typeof chatEmptyInput | typeof inboxIdInput;\n    if (path === \"/api/email/connect\") {\n      schema = connectInboxInput;\n    } else if (path === \"/api/email/check\") {\n      schema = chatEmptyInput;\n    } else {\n      schema = inboxIdInput;\n    }\n\n    const result = schema.safeParse(parsed);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      if (path === \"/api/email/connect\") {\n        return { status: 200, body: JSON.stringify(await email.connect(result.data)) };\n      }\n      if (path === \"/api/email/check\") {\n        return { status: 200, body: JSON.stringify(email.check()) };\n      }\n      // path === \"/api/email/remove\"\n      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: error.status, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}"}
```

→

```
OK: wrote 64 lines between the apply-email-request markers; still to write: read-agent-email
```

### Tool write_function

```
{"marker":"read-agent-email","code":"/**\n * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after\n * \"?\". parseQuery(query) null: 400 \"Invalid input\" (it already turns \"limit\" and \"offset\" into\n * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:\n * 400 \"Invalid input: <path>\" (or \"Invalid input\"), never a value.\n * - \"/api/agent/email-inboxes\": 200, emailInboxesReport(email.state())\n * - \"/api/agent/search-email\": 200, searchEmailReport(await email.search(data), data.offset)\n * - \"/api/agent/read-email\": 200, readEmailReport(await email.read(data))\n * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and\n * 500). Other errors are not caught. Any other path: 404 \"Not found\".\n */\nexport async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {\n  if (path === \"/api/agent/email-inboxes\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = emailInboxesInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/search-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = searchEmailInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      const page = await email.search(result.data);\n      return { status: 200, body: JSON.stringify(searchEmailReport(page, result.data.offset)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/read-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    const result = readEmailInput.safeParse(queryData);\n    if (!result.success) {\n      const firstIssue = result.error.issues[0];\n      const issuePath = firstIssue.path.join(\".\");\n      return {\n        status: 400,\n        body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n      };\n    }\n\n    try {\n      const body = await email.read(result.data);\n      return { status: 200, body: JSON.stringify(readEmailReport(body)) };\n    } catch (error) {\n      if (error instanceof EmailError) {\n        return { status: 400, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}"}
```

→

```
OK: wrote 94 lines between the read-agent-email markers; all functions written
```

## Stopped: every marker written
