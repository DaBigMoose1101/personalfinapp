# implement server-receipts-2

target: packages/server/src/receipts.ts
markers: submit-receipt, approve-receipt, reject-receipt, attach-receipt, unmatch-receipt

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, constants, and helper functions.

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

Let me look at the shared types and helpers to understand the types better.

### Tool read_file

```
{"path":"packages/shared/src/receipts.ts"}
```

→

```
    1  // Matching email receipts to bank transactions. Pure functions; no zod reaches the web bundle
    2  // (only types come from schemas.ts). Every function leaves its inputs unchanged.
    3  import { dayNumber } from "./forecast.ts";
    4  import type { DataSet } from "./reports.ts";
    5  import type { Label, Receipt, Transaction } from "./schemas.ts";
    6  
    7  /** A receipt matches a transaction dated at most this many days before it... */
    8  export const DAYS_BEFORE = 5;
    9  /** ...and at most this many days after it. */
   10  export const DAYS_AFTER = 10;
   11  /** The accountId of the transactions made from approved receipts. No account has it. */
   12  export const EMAIL_ACCOUNT_ID = "email-receipts";
   13  /** A receipt's transaction and label id is this followed by the receipt's id. */
   14  export const EMAIL_EXPENSE_PREFIX = "email-expense-";
   15  /** How many receipts may be open at once. */
   16  export const MAX_OPEN_RECEIPTS = 100;
   17  
   18  // FACTORY:BEGIN candidates-for
   19  /**
   20   * The bank transactions this receipt could belong to: amountCents === -receipt.amountCents, dated
   21   * from DAYS_BEFORE days before to DAYS_AFTER days after receipt.date (both inclusive, compare with
   22   * dayNumber), id not in `taken`, and neither id nor pendingTransactionId in receipt.declinedIds.
   23   * Pending transactions and transfers count. A new array sorted by date, then id (plain <).
   24   */
   25  export function candidatesFor(receipt: Receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[] {
   26    const receiptDay = dayNumber(receipt.date);
   27    const minDay = receiptDay - DAYS_BEFORE;
   28    const maxDay = receiptDay + DAYS_AFTER;
   29  
   30    return bank
   31      .filter((tx) => {
   32        if (tx.amountCents !== -receipt.amountCents) return false;
   33        const txDay = dayNumber(tx.date);
   34        if (txDay < minDay || txDay > maxDay) return false;
   35        if (taken.has(tx.id)) return false;
   36        if (receipt.declinedIds.includes(tx.id)) return false;
   37        if (tx.pendingTransactionId !== null && receipt.declinedIds.includes(tx.pendingTransactionId)) return false;
   38        return true;
   39      })
   40      .sort((a, b) => {
   41        if (a.date < b.date) return -1;
   42        if (a.date > b.date) return 1;
   43        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
   44      });
   45  }
   46  // FACTORY:END candidates-for
   47  
   48  // FACTORY:BEGIN settle-receipts
   49  /**
   50   * Brings the receipts up to date with the bank transactions. A new array in the same order, with
   51   * changed receipts copied (inputs are never mutated). Running it again on its result changes
   52   * nothing.
   53   * 1. An "attached" receipt whose transactionId is no bank transaction's id: if a bank transaction
   54   *    has pendingTransactionId equal to it, and no receipt has that transaction's id as
   55   *    transactionId, the receipt moves there (stays "attached"); else it becomes "open" with
   56   *    transactionId null.
   57   * 2. Repeat until a whole pass changes nothing: first the "approved" receipts in array order, then
   58   *    the "open" ones in array order. For each, taken = the transactionIds of all attached receipts
   59   *    at that moment, and candidates = candidatesFor(receipt, bank, taken):
   60   *    exactly one: status "attached", transactionId its id;
   61   *    two or more and the receipt is "approved": status "open";
   62   *    otherwise unchanged.
   63   * "rejected" receipts are never changed.
   64   */
   65  export function settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[] {
   66    let current = receipts.map((r) => ({ ...r }));
   67  
   68    const bankById = new Map<string, Transaction>();
   69    for (const tx of bank) {
   70      bankById.set(tx.id, tx);
   71    }
   72  
   73    for (const r of current) {
   7
```

### Tool read_file

```
{"path":"packages/shared/src/receipt-check.ts"}
```

→

```
    1  // Checks a receipt's amount against the cleaned email text. Pure, no zod, linear time: never use a
    2  // pattern that can backtrack quadratically, and never rescan the whole text once per match.
    3  
    4  /** Uppercase currency codes that are not US dollars. */
    5  export const FOREIGN_CODES: readonly string[] = [
    6    "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CNY", "INR", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK",
    7    "HUF", "MXN", "BRL", "SGD", "HKD", "TWD", "KRW", "THB", "ILS", "ZAR", "AED", "TRY", "PHP",
    8  ];
    9  /** Letters that, run onto "$", make it another country's dollar. */
   10  export const FOREIGN_DOLLAR_PREFIXES: readonly string[] = [
   11    "C", "CA", "CAD", "A", "AU", "AUD", "NZ", "NZD", "HK", "HKD", "S", "SG", "SGD", "R", "MX", "MXN", "NT",
   12  ];
   13  /** Codes of other dollars: any of them in the text makes a bare "$" unclear. */
   14  export const DOLLAR_CODES: readonly string[] = ["CAD", "AUD", "NZD", "HKD", "SGD", "TWD", "MXN"];
   15  
   16  export type AmountCheck = "ok" | "missing" | "not-usd" | "refund";
   17  /** A number found in text. `start` and `end` are string indexes, `end` exclusive. */
   18  export type FoundNumber = { cents: number; start: number; end: number; twoDecimals: boolean };
   19  /** A currency marker next to a number. "dollar" is a bare "$". */
   20  export type Currency = "usd" | "dollar" | "foreign";
   21  /** What the whole email says about currencies. */
   22  export type TextCurrencies = { bareDollarIsUsd: boolean; unmarkedIsUsd: boolean };
   23  /** One place in a text where the amount stands. */
   24  export type Occurrence = { start: number; usd: boolean; foreign: boolean; credit: boolean };
   25  
   26  // FACTORY:BEGIN find-numbers
   27  /**
   28   * Every number in `text`, in order. A candidate is a maximal run matched by the
   29   * pattern \d+(?:[.,]\d+)* with the g flag (ASCII digits). It is a number only if the WHOLE run matches
   30   * ^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$ (plain digits or correct comma groups, then
   31   * optionally "." and exactly two digits); otherwise the whole run is skipped, so "22,50",
   32   * "1.234,56", "12.345" and "1.5" give nothing (never a part of them).
   33   * cents: whole numbers are dollars ("45" is 4500, "1,234.56" is 123456). Use integer arithmetic:
   34   * remove "," and ".", append "00" when there are no decimals, then Number(). Skip a run whose
   35   * value is not a safe integer. twoDecimals says whether it had the "." and two digits.
   36   */
   37  export function findNumbers(text: string): FoundNumber[] {
   38    const results: FoundNumber[] = [];
   39    const candidateRe = /\d+(?:[.,]\d+)*/g;
   40    const validRe = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/;
   41    let match: RegExpExecArray | null;
   42    while ((match = candidateRe.exec(text)) !== null) {
   43      const run = match[0];
   44      const start = match.index;
   45      const end = start + run.length;
   46      if (!validRe.test(run)) continue;
   47      const hasDot = run.includes('.');
   48      const clean = run.replace(/[,.]/g, '');
   49      const numStr = hasDot ? clean : clean + '00';
   50      const cents = Number(numStr);
   51      if (!Number.isSafeInteger(cents)) continue;
   52      results.push({ cents, start, end, twoDecimals: hasDot });
   53    }
   54    return results;
   55  }
   56  // FACTORY:END find-numbers
   57  
   58  // FACTORY:BEGIN marker-before
   59  /**
   60   * The currency marker just before the number that starts at `start`, and whether the amount is
   61   * written as a credit. Returns { currency: Currency | null, credit: boolean }.
   62   * A minus is "-" or "\u2212". Steps, with i = start:
   63   * 1. if text[i-1] is a minus: credit = true, i -= 1.
   64   * 2. if text[i-1] is one whitespace character (/\s/): i -= 1. Only one.
   65   * 3. Now look at what ends at index i:
   66   *    - "$": look at the run of ASCII 
```

### Tool read_file

```
{"path":"packages/server/src/storage.ts"}
```

→

```
    1  // The one way to read and write the data directory. Every file is validated in both directions.
    2  import { randomUUID } from "node:crypto";
    3  import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
    4  import { dirname, join } from "node:path";
    5  import {
    6    accountsSchema,
    7    categoriesSchema,
    8    debtInputsSchema,
    9    receiptsSchema,
   10    type Receipt,
   11    type DebtInputs,
   12    labelsSchema,
   13    liabilitiesSchema,
   14    chartSpecSchema,
   15    metricSpecSchema,
   16    type MetricSpec,
   17    budgetsSchema,
   18    goalsSchema,
   19    proposalSchema,
   20    rulesSchema,
   21    transactionSchema,
   22    type Account,
   23    type Category,
   24    type Label,
   25    type Liability,
   26    type Goal,
   27    type Proposal,
   28    type RuleProposal,
   29    type Transaction,
   30    type ChartSpec,
   31  } from "@finapp/shared/schemas";
   32  import type { z } from "zod";
   33  
   34  export type DataSet = "sample" | "sandbox" | "production";
   35  
   36  /** A data file that is damaged or would be. Never carries file contents or values. */
   37  export class DataFileError extends Error {
   38    override name = "DataFileError";
   39  }
   40  
   41  export interface DataFile<T> {
   42    name: string;
   43    schema: z.ZodType<T>;
   44    empty: () => T;
   45  }
   46  
   47  export const ACCOUNTS_FILE: DataFile<Account[]> = {
   48    name: "accounts.json",
   49    schema: accountsSchema,
   50    empty: () => [],
   51  };
   52  
   53  export const LIABILITIES_FILE: DataFile<Liability[]> = {
   54    name: "liabilities.json",
   55    schema: liabilitiesSchema,
   56    empty: () => [],
   57  };
   58  
   59  export const LABELS_FILE: DataFile<Record<string, Label>> = {
   60    name: "labels.json",
   61    schema: labelsSchema,
   62    empty: () => ({}),
   63  };
   64  
   65  export const CATEGORIES_FILE: DataFile<Category[]> = {
   66    name: "categories.json",
   67    schema: categoriesSchema,
   68    empty: () => [],
   69  };
   70  
   71  export const RULES_FILE: DataFile<Record<string, Category>> = {
   72    name: "rules.json",
   73    schema: rulesSchema,
   74    empty: () => ({}),
   75  };
   76  
   77  /** Category to monthly limit in cents. */
   78  export const BUDGETS_FILE: DataFile<Record<string, number>> = {
   79    name: "budgets.json",
   80    schema: budgetsSchema,
   81    empty: () => ({}),
   82  };
   83  
   84  export const GOALS_FILE: DataFile<Record<string, Goal>> = {
   85    name: "goals.json",
   86    schema: goalsSchema,
   87    empty: () => ({}),
   88  };
   89  
   90  /** The extra payment and missing terms the user typed. Apart from LIABILITIES_FILE, which a sync rewrites. */
   91  export const DEBT_INPUTS_FILE: DataFile<DebtInputs> = {
   92    name: "debt-inputs.json",
   93    schema: debtInputsSchema,
   94    empty: () => ({ extraCents: 0, terms: [] }),
   95  };
   96  
   97  /** The receipts the agent submitted from email, in submission order. */
   98  export const RECEIPTS_FILE: DataFile<Receipt[]> = {
   99    name: "email-receipts.json",
  100    schema: receiptsSchema,
  101    empty: () => [],
  102  };
  103  
  104  /** A proposal id: a UUID in lowercase. */
  105  const PROPOSAL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  106  
  107  /** A month, 01 to 12. */
  108  const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
  109  
  110  /**
  111   * The directory of one data set: <dataDir>/<set> (use path.join).
  112   */
  113  export function dataSetDir(dataDir: string, set: DataSet): string {
  114    return join(dataDir, set);
  115  }
  116  
  117  /**
  118   * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
  119   * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
  120   * a string, it is a record key (a merch
```

## Turn 3 (tool_calls)

### Thinking

Now let me look at the remaining parts of the file to understand all the helper functions, and also the test file.

### Tool read_file

```
{"path":"packages/server/src/receipts.ts","start_line":400}
```

→

```

[lines 400-175 of 175]
```

### Tool read_file

```
{"path":"packages/server/src/receipts.test.ts"}
```

→

```
    1  // Spec 022, AC3, AC4 and AC6 to AC12: the receipt changes over a real data directory.
    2  import { createHash } from "node:crypto";
    3  import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { Receipt, Transaction } from "@finapp/shared/schemas";
    7  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { newestTransactionDate } from "./app-email.ts";
    9  import { readAgentReport } from "./agent-api.ts";
   10  import { applyBankUpdate } from "./bank-sync.ts";
   11  import type { Email } from "./email.ts";
   12  import { buildExport } from "./exports.ts";
   13  import { removeImport, saveImport } from "./imports.ts";
   14  import { ChangeError, setUserLabel } from "./labeling.ts";
   15  import { EmailError, GONE_MESSAGE, type MailBody } from "./mail-source.ts";
   16  import { readOverview } from "./overview.ts";
   17  import {
   18    approveReceipt,
   19    attachReceipt,
   20    checkReceiptDate,
   21    commitReceipts,
   22    fingerprintOf,
   23    readReceiptState,
   24    rejectReceipt,
   25    settle,
   26    submitReceipt,
   27    unmatchReceipt,
   28  } from "./receipts.ts";
   29  import { writeSampleData } from "./sample.ts";
   30  import {
   31    ACCOUNTS_FILE,
   32    DataFileError,
   33    LABELS_FILE,
   34    listTransactionMonths,
   35    readDataFile,
   36    readTransactions,
   37    RECEIPTS_FILE,
   38    writeDataFile,
   39    writeTransactions,
   40  } from "./storage.ts";
   41  
   42  vi.mock("./storage.ts", async (original) => {
   43    const actual = await original<typeof import("./storage.ts")>();
   44    return { ...actual, writeDataFile: vi.fn(actual.writeDataFile) };
   45  });
   46  const actual = await vi.importActual<typeof import("./storage.ts")>("./storage.ts");
   47  
   48  const TODAY = "2026-04-01";
   49  const INBOX = "00000000-0000-4000-8000-000000000001";
   50  const INBOX2 = "00000000-0000-4000-8000-000000000002";
   51  const IMPORT = "11111111-1111-4111-8111-111111111111";
   52  const checking = { id: "a1", name: "Checking", institution: "Test Bank", type: "checking" as const, balanceCents: 500000, creditLimitCents: null };
   53  const card = { id: "c1", name: "Card", institution: "Test Bank", type: "credit" as const, balanceCents: -40000, creditLimitCents: 100000 };
   54  const bankTx = (id: string, date: string, amountCents: number, fields: Partial<Transaction> = {}): Transaction => ({
   55    id, accountId: "a1", date, amountCents, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null, ...fields,
   56  });
   57  const OLD = bankTx("old", "2026-03-01", -100);
   58  const NEWEST = bankTx("newest", "2026-03-25", -200);
   59  
   60  let dir: string;
   61  let messages: Map<string, MailBody>;
   62  const read = vi.fn(async ({ messageId }: { inboxId: string; messageId: string }) => {
   63    const found = messages.get(messageId);
   64    if (!found) throw new EmailError(GONE_MESSAGE, 400);
   65    return found;
   66  });
   67  const email = { read } as unknown as Email;
   68  
   69  beforeEach(async () => {
   70    dir = await mkdtemp(join(tmpdir(), "finapp-receipts-"));
   71    vi.mocked(writeDataFile).mockReset().mockImplementation(actual.writeDataFile);
   72    read.mockClear();
   73    messages = new Map();
   74    await writeDataFile(dir, ACCOUNTS_FILE, [checking, card]);
   75    await writeTransactions(dir, "2026-03", [OLD, NEWEST]);
   76  });
   77  afterEach(() => rm(dir, { recursive: true, force: true }));
   78  
   79  function mail(messageId: string, body = "Total $22.50", subject = "Your receipt", fields: Partial<MailBody> = {}): string {
   80    messages.set(messageId, {
   81      messageId, receivedAt: "2026-03-10T12:00:00.000Z", attachments: 0, senderName: "Shop",
   82      senderAddress: `${messageId}@sh
```

## Turn 4 (tool_calls)

### Thinking

Let me continue reading the test file to understand all the test cases.

### Tool read_file

```
{"path":"packages/server/src/receipts.test.ts","start_line":400}
```

→

```
  400      expect(await statuses()).toEqual([["1-1", "attached", transactionId]]);
  401      expect(await readDataFile(dir, LABELS_FILE)).toEqual({ [transactionId]: { category: "dining", setBy: "user" } });
  402      expect((await everyStored()).filter((id) => id.startsWith("email-expense-"))).toEqual([]);
  403    };
  404  
  405    it("counts an approved expense once after a sync (AC9, AC11)", async () => {
  406      await approvedExpense();
  407      await sync([bankTx("t1", "2026-03-11", -2250)]);
  408      await countsOnce("t1");
  409    });
  410  
  411    it("counts it once after a statement import (AC9, AC11)", async () => {
  412      await approvedExpense();
  413      await saveImport(dir, rows(-2250));
  414      await countsOnce(`import-${IMPORT}-0`);
  415    });
  416  
  417    it("turns it into a choice with two matches (AC9)", async () => {
  418      await approvedExpense();
  419      await sync([bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250)]);
  420      expect(await statuses()).toEqual([["1-1", "open", null]]);
  421      const overview = await readOverview(dir);
  422      expect(overview.transactions.filter((t) => t.amountCents === -2250).map((t) => t.id).sort()).toEqual(["t1", "t2"]);
  423      expect(overview.receiptChoices).toHaveLength(1);
  424    });
  425  
  426    it("ends the same when a sync is interrupted before the sync state and repeated (AC9)", async () => {
  427      await approvedExpense();
  428      vi.mocked(writeDataFile).mockImplementation(async (d, file, value) => {
  429        if (file.name === "sync-state.json") throw new Error("interrupted");
  430        return actual.writeDataFile(d, file, value);
  431      });
  432      await expect(sync([bankTx("t1", "2026-03-11", -2250)])).rejects.toThrow("interrupted");
  433      vi.mocked(writeDataFile).mockImplementation(actual.writeDataFile);
  434      await sync([bankTx("t1", "2026-03-11", -2250)]);
  435      await countsOnce("t1");
  436    });
  437  
  438    it("keeps the receipt from pending to posted, even with another amount (AC10)", async () => {
  439      await sync([bankTx("p", "2026-03-11", -2250, { pending: true })]);
  440      mail("1-1");
  441      await submit("1-1");
  442      await sync([bankTx("q", "2026-03-12", -2900, { pendingTransactionId: "p" })], ["p"]);
  443      expect(await statuses()).toEqual([["1-1", "attached", "q"]]);
  444    });
  445  
  446    it("does not match a declined pending transaction again once posted (AC10)", async () => {
  447      await sync([bankTx("p", "2026-03-11", -2250, { pending: true })]);
  448      mail("1-1");
  449      await submit("1-1");
  450      await unmatchReceipt(dir, (await one()).id);
  451      await sync([bankTx("q", "2026-03-12", -2250, { pendingTransactionId: "p" })], ["p"]);
  452      expect(await statuses()).toEqual([["1-1", "open", null]]);
  453    });
  454  
  455    it("reopens a removed import's receipts (AC10, AC11)", async () => {
  456      await saveImport(dir, rows(-2250));
  457      mail("1-1");
  458      await submit("1-1");
  459      expect(await statuses()).toEqual([["1-1", "attached", `import-${IMPORT}-0`]]);
  460      await removeImport(dir, IMPORT);
  461      expect(await statuses()).toEqual([["1-1", "open", null]]);
  462      expect(await everyStored()).toEqual(["old", "newest"]);
  463    });
  464  
  465    it("stops a sync and an import before any write when the receipts are damaged", async () => {
  466      await writeFile(join(dir, RECEIPTS_FILE.name), "{");
  467      const before = await snapshot();
  468      await expect(sync([bankTx("t1", "2026-03-11", -2250)])).rejects.toBeInstanceOf(DataFileError);
  469      await expect(saveImport(dir, rows(-2250))).rejects.toBeInstanceOf(DataFileError);
  470      expect(await snapshot()).toEqual(before);
  471    });
  472  });
  473  
  474  describe("today stays the bank's (AC12)", () => {
  475    it("leaves asOf alone for an approved exp
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (33415 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":33415,"n_ctx":32768}}
