# implement server-receipts-3

target: packages/server/src/receipts.ts
markers: fingerprint-of, check-receipt-date, read-receipt-state

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to implement:

1. `fingerprintOf(message: MailBody): string` - SHA256 hash of JSON.stringify([receivedAt, senderAddress, subject, body])
2. `checkReceiptDate(date: string, today: string, bank: Transaction[]): void` - Validates date against today and bank data
3. `readReceiptState(dir: string): Promise<ReceiptState>` - Reads receipts file and bank sources

Let me implement each function:

### 1. fingerprintOf
- Takes a MailBody object
- Creates SHA256 hash of JSON.stringify([receivedAt, senderAddress, subject, body])
- Returns 64-hex string

### 2. checkReceiptDate
- Takes date (YYYY-MM-DD), today (YYYY-MM-DD), and bank transactions
- Throws ChangeError(400, FUTURE_DATE) if date > today
- Throws ChangeError(400, BEFORE_BANK_DATA) if bank is empty or date is before earliest transaction date
- Date comparison: YYYY-MM-DD strings can be compared lexicographically

### 3. readReceiptState
- Reads RECEIPTS_FILE from dir
- Reads bank sources using readBankSources(dir)
- Returns { receipts: RECEIPTS_FILE, labels, bank: transactions }
- Damaged file rejects with DataFileError

Wait, I need to check what DataFileError is. It's not listed in the imports. Let me check if it's imported in the target file... The brief says "Already imported in the target file" but doesn't list DataFileError. Let me assume it's available.

Actually, looking more carefully at the brief, it says "Already imported in the target file, with these signatures:" and lists various things. DataFileError is not in that list. But the function description says "A damaged file rejects with DataFileError." So it must be available somehow.

Let me look at the target file to understand the context better.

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
   52    throw new Error("not implemented");
   53  }
   54  // FACTORY:END fingerprint-of
   55  
   56  // FACTORY:BEGIN check-receipt-date
   57  /**
   58   * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if
   59   * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.
   60   */
   61  export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {
   62    throw new Error("not implemented");
   63  }
   64  // FACTORY:END check-receipt-date
   65  
   66  // FACTORY:BEGIN read-receipt-state
   67  /**
   68   * { receipts: RECEIPTS_FILE, labels, bank: transactions }, the last two from readBankSources(dir).
   69   * Writes nothing. A damaged file rejects with DataFileError.
   70   */
   71  export async function readReceiptState(dir: string): Promise<ReceiptState> {
   72    throw new Error("not implemented");
   73  }
   74  // FACTORY:END read-receipt-state
   75  
   76  // FACTORY:BEGIN commit-rec
```

## Turn 2 (tool_calls)

### Thinking

Now I can see the file structure. I need to implement three functions:

1. `fingerprintOf` - SHA256 hash of JSON.stringify([receivedAt, senderAddress, subject, body])
2. `checkReceiptDate` - Date validation
3. `readReceiptState` - Read receipts and bank sources

For `readReceiptState`, I need to check what `DataFileError` is. Let me look at the storage.ts file to understand the error handling.

Actually, looking at the imports, I don't see DataFileError imported. Let me check the storage.ts file to see if it exports DataFileError.

### Tool grep

```
{"pattern":"DataFileError","path":"packages/server/src"}
```

→

```
packages/server/src/agent-api.test.ts:8: import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, writeDataFile, writeTransactions } from "./storage.ts";
packages/server/src/agent-api.test.ts:121: await expect(readAgentReport(dir, "transactions", "")).rejects.toThrow(DataFileError);
packages/server/src/agent-api.ts:113: * Storage errors (DataFileError and others) are not caught; they pass through.
packages/server/src/banks.test.ts:12: import { DataFileError, readDataFile, writeDataFile } from "./storage.ts";
packages/server/src/banks.test.ts:84: [new DataFileError("accounts.json is damaged: not valid JSON"), "accounts.json is damaged: not valid JSON"],
packages/server/src/banks.ts:13: import { DataFileError, readDataFile, writeDataFile, type DataFile } from "./storage.ts";
packages/server/src/banks.ts:74: * A DataFileError: its message. Anything else: "Couldn't save the bank's data."
packages/server/src/banks.ts:89: if (error instanceof DataFileError) {
packages/server/src/banks.ts:763: * A PlaidSetupError or DataFileError from a try makes its message the setup message and leaves
packages/server/src/banks.ts:778: if (error instanceof PlaidSetupError || error instanceof DataFileError) {
packages/server/src/banks.ts:792: if (error instanceof PlaidSetupError || error instanceof DataFileError) {
packages/server/src/banks.ts:805: if (error instanceof DataFileError) {
packages/server/src/change-api.ts:314: * Any other error (DataFileError and file system errors) is not caught.
packages/server/src/chart-storage.test.ts:7: import { DataFileError, deleteChart, listChartIds, listCharts, writeChart } from "./storage.ts";
packages/server/src/chart-storage.test.ts:57: await expect(writeChart(dir, A, { ...SPEC, months: 99 })).rejects.toThrow(DataFileError);
packages/server/src/chart-storage.test.ts:66: expect(error).toBeInstanceOf(DataFileError);
packages/server/src/debts-http.test.ts:161: ])("gives a DataFileError without its contents and is left alone (%#)", async (text) => {
packages/server/src/debts-http.test.ts:165: expect(error?.name).toBe("DataFileError");
packages/server/src/debts.ts:14: * A damaged file rejects with its DataFileError and is left as it is.
packages/server/src/email-api.ts:16: import { DataFileError, readDataFile, RECEIPTS_FILE } from "./storage.ts";
packages/server/src/email-api.ts:218: *   data.offset), data.inboxId, RECEIPTS_FILE of `dir`); a DataFileError: 500 with its message
packages/server/src/email-api.ts:256: if (error instanceof DataFileError) return { status: 500, body: error.message };
packages/server/src/exports.test.ts:10: import { ACCOUNTS_FILE, BUDGETS_FILE, DataFileError, GOALS_FILE, LABELS_FILE, RULES_FILE, writeDataFile, writeTransactions } from "./storage.ts";
packages/server/src/exports.test.ts:76: await expect(buildExport(dir, { dataSet: "transactions", format: "csv" })).rejects.toBeInstanceOf(DataFileError);
packages/server/src/exports.ts:41: * Writes and creates nothing. Storage errors (DataFileError) pass through.
packages/server/src/imports.test.ts:12: import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, readDataFile, readTransactions, RULES_FILE, writeDataFile, writeTransactions } from "./storage.ts";
packages/server/src/imports.test.ts:112: await expect(saveImport(dir, fresh())).rejects.toBeInstanceOf(DataFileError);
packages/server/src/imports.test.ts:172: await expect(removeImport(dir, ID)).rejects.toBeInstanceOf(DataFileError);
packages/server/src/labeling.test.ts:11: ACCOUNTS_FILE, CATEGORIES_FILE, DataFileError, LABELS_FILE, listRuleProposals, readDataFile, RULES_FILE, writeDataFile, writeProposal,
packages/server/src/labeling.test.ts:326: await expect(change()).rejects.toThrow(new DataFileError("categories.json is damaged: not valid JSON"));
packages/server/src/metric-storage.test.ts:8: import { DataFileError, deleteMetric, listMetricIds, listMetrics, writeMetric } from "./storage.ts";
packages/server/src/metric-storage.test.ts:60: expect(error).toBeInstanceOf(DataFileError);
packages/serv
```

## Turn 3 (tool_calls)

### Thinking

So `DataFileError` is exported from `storage.ts`. Looking at the imports in receipts.ts, I see `readDataFile, RECEIPTS_FILE, writeDataFile` are imported from `./storage.ts`. But `DataFileError` is not imported. However, the function description says "A damaged file rejects with DataFileError." 

Since `readDataFile` is already imported and likely throws `DataFileError` when the file is damaged, I don't need to import `DataFileError` explicitly - the error will just pass through.

Let me now implement the three functions:

1. `fingerprintOf`: Use createHash to compute SHA256 of JSON.stringify([receivedAt, senderAddress, subject, body])
2. `checkReceiptDate`: Compare date strings lexicographically (YYYY-MM-DD format allows this)
3. `readReceiptState`: Read RECEIPTS_FILE and call readBankSources

Let me write them one at a time.

### Tool write_function

```
{"marker":"fingerprint-of","code":"// FACTORY:BEGIN fingerprint-of\n/**\n * The 64-hex sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw,\n * uncleaned message.\n */\nexport function fingerprintOf(message: MailBody): string {\n  const payload = JSON.stringify([message.receivedAt, message.senderAddress, message.subject, message.body]);\n  const hash = createHash(\"sha256\").update(payload).digest(\"hex\");\n  return hash;\n}\n// FACTORY:END fingerprint-of"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"check-receipt-date","code":"// FACTORY:BEGIN check-receipt-date\n/**\n * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if\n * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.\n */\nexport function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {\n  if (date > today) {\n    throw new ChangeError(400, FUTURE_DATE);\n  }\n  if (bank.length === 0) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0].date);\n  if (date < earliest) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n}\n// FACTORY:END check-receipt-date"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"read-receipt-state","code":"// FACTORY:BEGIN read-receipt-state\n/**\n * { receipts: RECEIPTS_FILE, labels, bank: transactions }, the last two from readBankSources(dir).\n * Writes nothing. A damaged file rejects with DataFileError.\n */\nexport async function readReceiptState(dir: string): Promise<ReceiptState> {\n  const receipts = await readDataFile<Receipt[]>(dir, RECEIPTS_FILE);\n  const { labels, transactions } = await readBankSources(dir);\n  return { receipts, labels, bank: transactions };\n}\n// FACTORY:END read-receipt-state"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to write the functions without the FACTORY marker lines. Let me redo them.

### Tool write_function

```
{"marker":"fingerprint-of","code":"export function fingerprintOf(message: MailBody): string {\n  const payload = JSON.stringify([message.receivedAt, message.senderAddress, message.subject, message.body]);\n  const hash = createHash(\"sha256\").update(payload).digest(\"hex\");\n  return hash;\n}"}
```

→

```
OK: wrote 9 lines between the fingerprint-of markers; still to write: check-receipt-date, read-receipt-state
```

### Tool write_function

```
{"marker":"check-receipt-date","code":"export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {\n  if (date > today) {\n    throw new ChangeError(400, FUTURE_DATE);\n  }\n  if (bank.length === 0) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0].date);\n  if (date < earliest) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n}"}
```

→

```
OK: wrote 16 lines between the check-receipt-date markers; still to write: read-receipt-state
```

### Tool write_function

```
{"marker":"read-receipt-state","code":"export async function readReceiptState(dir: string): Promise<ReceiptState> {\n  const receipts = await readDataFile<Receipt[]>(dir, RECEIPTS_FILE);\n  const { labels, transactions } = await readBankSources(dir);\n  return { receipts, labels, bank: transactions };\n}"}
```

→

```
OK: wrote 9 lines between the read-receipt-state markers; all functions written
```

## Stopped: every marker written
