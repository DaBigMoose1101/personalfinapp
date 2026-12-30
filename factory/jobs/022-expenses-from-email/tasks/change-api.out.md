# implement change-api

target: packages/server/src/change-api.ts
markers: apply-receipt-change

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing patterns and imports, then look at the schemas and helper functions I need to use.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's eight changes and the dashboard's twenty-three.
    2  import {
    3    addCategoryInput,
    4    addMetricInput,
    5    metricIdInput,
    6    proposeMetricInput,
    7    approveBudgetInput,
    8    approveGoalInput,
    9    chartIdInput,
   10    approveReceiptInput,
   11    attachReceiptInput,
   12    receiptIdInput,
   13    submitReceiptInput,
   14    exportInput,
   15    labelTransactionsInput,
   16    proposalIdInput,
   17    proposeBudgetInput,
   18    proposeGoalInput,
   19    proposeRuleInput,
   20    removeBudgetInput,
   21    removeGoalInput,
   22    removeImportInput,
   23    removeRuleInput,
   24    saveChartInput,
   25    saveImportInput,
   26    setDebtTermsInput,
   27    setExtraPaymentInput,
   28    setLabelInput,
   29  } from "@finapp/shared/agent-inputs";
   30  import { removeChart, saveChart } from "./charts.ts";
   31  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   32  import type { Email } from "./email.ts";
   33  import { saveExport } from "./exports.ts";
   34  import { EmailError } from "./mail-source.ts";
   35  import { approveReceipt, attachReceipt, rejectReceipt, submitReceipt, unmatchReceipt } from "./receipts.ts";
   36  import { removeImport, saveImport } from "./imports.ts";
   37  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   38  import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
   39  import { readOverview } from "./overview.ts";
   40  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   41  
   42  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   43  
   44  /** The only paths that accept POST (and only POST). */
   45  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   46    "/api/agent/label-transactions",
   47    "/api/agent/propose-rule",
   48    "/api/agent/save-chart",
   49    "/api/agent/remove-chart",
   50    "/api/label",
   51    "/api/categories/add",
   52    "/api/rules/approve",
   53    "/api/rules/reject",
   54    "/api/rules/remove",
   55    "/api/charts/remove",
   56    "/api/agent/propose-budget",
   57    "/api/agent/propose-goal",
   58    "/api/budgets/approve",
   59    "/api/goals/approve",
   60    "/api/plans/reject",
   61    "/api/budgets/remove",
   62    "/api/goals/remove",
   63    "/api/debts/extra",
   64    "/api/debts/terms",
   65    "/api/agent/propose-metric",
   66    "/api/agent/export-data",
   67    "/api/metrics/add",
   68    "/api/metrics/approve",
   69    "/api/metrics/reject",
   70    "/api/metrics/remove",
   71    "/api/import/save",
   72    "/api/import/remove",
   73    "/api/agent/submit-receipt",
   74    "/api/receipts/approve",
   75    "/api/receipts/reject",
   76    "/api/receipts/unmatch",
   77    "/api/receipts/attach",
   78  ]);
   79  
   80  /**
   81   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   82   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   83   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   84   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   85   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   86   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   87   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   88   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   89   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   90   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   91   * the others JSON.stringify of 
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
   10  import { budgetCategorySchema, categorySchema, chartFields, checkChartFields, checkMetricFields, goalNameSchema, metricFields, metricSpecSchema, receiptMerchantSchema } from "./schemas.ts";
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
   68  /** The name is checked further by addCategory, which can say what is wrong 
```

### Tool read_file

```
{"path":"packages/server/src/receipts.ts"}
```

→

```
    1  // Email receipts: submitting, approving, rejecting, matching and settling. Every change runs as one
    2  // enqueue() task and reads everything before its first write. Bank files are never written here.
    3  import { createHash, randomUUID } from "node:crypto";
    4  import { isDeepStrictEqual } from "node:util";
    5  import type { ApproveReceiptInput, AttachReceiptInput, SubmitReceiptInput } from "@finapp/shared/agent-inputs";
    6  import { cleanEmailLine, cleanEmailText } from "@finapp/shared/email-text";
    7  import { parseDollars } from "@finapp/shared/money";
    8  import { checkReceiptAmount, mentionsRefund } from "@finapp/shared/receipt-check";
    9  import {
   10    candidatesFor,
   11    EMAIL_ACCOUNT_ID,
   12    MAX_OPEN_RECEIPTS,
   13    possibleDuplicate,
   14    settleLabels,
   15    settleReceipts,
   16  } from "@finapp/shared/receipts";
   17  import type { Label, Receipt, Transaction } from "@finapp/shared/schemas";
   18  import { MAX_BODY_CHARS } from "./email-api.ts";
   19  import type { Email } from "./email.ts";
   20  import { ChangeError } from "./labeling.ts";
   21  import type { MailBody } from "./mail-source.ts";
   22  import { readBankSources } from "./overview.ts";
   23  import { enqueue } from "./queue.ts";
   24  import { localDate } from "./sample.ts";
   25  import { LABELS_FILE, readDataFile, RECEIPTS_FILE, writeDataFile } from "./storage.ts";
   26  
   27  export const KNOWN_EMAIL = "That email was already submitted. Don't submit it again.";
   28  export const AMOUNT_MISSING = "That amount isn't in the email. Use the total charged, exactly as written.";
   29  export const NOT_USD = "That amount isn't clearly in US dollars, so it can't be recorded.";
   30  export const IS_REFUND = "That looks like a refund, so it can't be recorded as an expense.";
   31  export const FUTURE_DATE = "That date is in the future. Submit it once it has been paid.";
   32  export const BEFORE_BANK_DATA = "That date is before your bank data starts.";
   33  export const TOO_MANY_RECEIPTS = "100 receipts are waiting. Ask the user to review them in the dashboard first.";
   34  export const NOT_WAITING = "That receipt is no longer waiting.";
   35  export const NOT_CANDIDATE = "That transaction no longer matches. Pick again.";
   36  
   37  export type SubmitResult = {
   38    result: "attached" | "user-picks" | "suggested";
   39    mentionsRefund: boolean;
   40    possibleDuplicate: boolean;
   41  };
   42  
   43  /** What a change reads before it writes. `bank` holds no email expense. */
   44  export type ReceiptState = { receipts: Receipt[]; labels: Record<string, Label>; bank: Transaction[] };
   45  
   46  // FACTORY:BEGIN fingerprint-of
   47  /**
   48   * The 64-hex sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw,
   49   * uncleaned message.
   50   */
   51  export function fingerprintOf(message: MailBody): string {
   52    const payload = JSON.stringify([message.receivedAt, message.senderAddress, message.subject, message.body]);
   53    const hash = createHash("sha256").update(payload).digest("hex");
   54    return hash;
   55  }
   56  // FACTORY:END fingerprint-of
   57  
   58  // FACTORY:BEGIN check-receipt-date
   59  /**
   60   * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if
   61   * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.
   62   */
   63  export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {
   64    if (date > today) {
   65      throw new ChangeError(400, FUTURE_DATE);
   66    }
   67    if (bank.length === 0) {
   68      throw new ChangeError(400, BEFORE_BANK_DATA);
   69    }
   70    const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0]!.date);
   71    if (date < earliest) {
   72      throw new ChangeError(400, BEFORE_BANK_DATA);
   73    }
   74 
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
   32  export const REMOVED_MESSAGE = "That inbox was removed while it was connecting";
   33  export const UNKNOWN_INBOX_MESSAGE = "That inbox isn't connected.";
   34  export const TOO_MANY_INBOXES_MESSAGE = "You can connect up to 5 inboxes.";
   35  export const SAMPLE_MODE_MESSAGE =
   36    "Sample mode uses made-up mail. Start the app with your real banks or the Plaid sandbox to connect an inbox.";
   37  
   38  /** Always one of the fixed messages above (or a setup message): never a cause, never server text. */
   39  export class EmailError extends Error {
   40    override name = "EmailError";
   41    status: 400 | 404 | 409 | 502;
   42    constructor(message: string, status: 400 | 404 | 409 | 502) {
   43      super(message);
   44      this.status = status;
   45    }
   46  }
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what exactly needs to pass:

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

## Turn 3 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement the `applyReceiptChange` function following the same pattern as the other change functions.

The function needs to:
1. Handle 5 routes: submit-receipt, approve, reject, unmatch, attach
2. For submit-receipt: if email is undefined, return 404 "Not found"; otherwise call submitReceipt(dir, email, result.data)
3. For other routes: call the respective function
4. Schema validation first, then route handling
5. For submit-receipt: return JSON.stringify of the function's result
6. For others: return JSON.stringify of await readOverview(dir)
7. EmailError becomes { status: 400, body: its message }

Let me write the function:

### Tool write_function

```
{"marker":"apply-receipt-change","code":"async function applyReceiptChange(dir: string, path: string, data: unknown, email: Email | undefined): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/submit-receipt\") {\n    if (email === undefined) return { status: 404, body: \"Not found\" };\n    const result = submitReceiptInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    try {\n      const reply = await submitReceipt(dir, email, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    } catch (err) {\n      if (err instanceof EmailError) {\n        return { status: 400, body: err.message };\n      }\n      throw err;\n    }\n  }\n  if (path === \"/api/receipts/approve\") {\n    const result = approveReceiptInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveReceipt(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/receipts/reject\") {\n    const result = receiptIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await rejectReceipt(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/receipts/unmatch\") {\n    const result = receiptIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await unmatchReceipt(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/receipts/attach\") {\n    const result = attachReceiptInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await attachReceipt(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 59 lines between the apply-receipt-change markers; all functions written
```

## Stopped: every marker written
