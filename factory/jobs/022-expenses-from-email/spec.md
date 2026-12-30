# 022: Expenses from email

## Goal

The agent submits receipts it found in email. The app checks each one and either attaches it to the bank transaction it
belongs to, asks the user which one it belongs to, or suggests an expense that counts only once the user approves it.
This adds receipt details to transactions and captures spending the bank data lacks, without counting anything twice.

## Scope

**In:** one agent tool (`submit_receipt`), a `submitted` mark in email search results, one data file, amount, currency
and refund checks, matching, settling after syncs and imports, four dashboard changes, docs.

**Out:** line items, attachments, several expenses from one email, background scanning, recording refunds or income,
currency conversion, matching by merchant or by a different amount (such as a tip added later), an agent tool that
approves, rejects, picks or unmatches, receipts as an export data set.

## Approach

### Data: `email-receipts.json` in the data set directory

`receiptsSchema` in `shared/src/schemas.ts`, `RECEIPTS_FILE` in `storage.ts` (empty: `[]`), in submission order:

```ts
type Receipt = {
  id: string;                 // lowercase uuid
  inboxId: string; messageId: string;
  fingerprint: string;        // 64 hex: sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]), raw
  subject: string;            // cleanEmailLine
  receivedAt: string;
  merchant: string;           // 1 to 80 characters, unchanged by cleanBankText, not "__proto__"
  amountCents: number;        // positive, 1 to MAX_PLAN_CENTS
  date: string;
  mentionsRefund: boolean;
  status: "open" | "approved" | "attached" | "rejected";
  transactionId: string | null;   // set exactly when attached
  declinedIds: string[];          // transactions the user said it isn't
};
```

Strict. `id`, `inboxId` plus `messageId`, `fingerprint` and non-null `transactionId` are each unique. An `open` receipt with
two or more candidates is a choice for the user; with none it is a suggestion. That is computed on read, not stored. Bank
files in `transactions/` are never written by this feature.

### `shared/src/receipt-check.ts` (pure, no zod, linear time)

`checkReceiptAmount(subject: string, body: string, cents: number): "ok" | "missing" | "not-usd" | "refund"` and
`mentionsRefund(text: string): boolean`. Both take the cleaned text the agent saw.

- **Numbers:** plain digits or correct comma groups, then optionally `.` and exactly two digits. No digit, `.digit` or
  `,digit` may touch either end (`22,50`, `1.234,56` and `12.345` are not numbers). `45` means 4500 cents, but only counts
  with a currency marker. A minus sign (`-` or U+2212) touching the number or its symbol makes it a credit.
- **Markers**, touching the number or one whitespace away. Before: `$`, `US$`, `USD` are USD; letters run onto `$` that are
  one of `C CA CAD A AU AUD NZ NZD HK HKD S SG SGD R MX MXN NT` are foreign (other letters are ignored: `Total$5.00` is
  USD); any other `\p{Sc}` symbol, or an uppercase code from a fixed `FOREIGN_CODES` list (at least EUR GBP CAD AUD NZD JPY
  CNY INR CHF SEK NOK DKK PLN CZK HUF MXN BRL SGD HKD TWD KRW THB ILS ZAR AED TRY PHP), is foreign. After: `USD`, a
  foreign symbol or a foreign code, unless a digit follows it (it then belongs to the next number). Foreign beats USD
  (`$22.50 CAD`).
- **Without a clear marker:** a bare `$` is not USD if the text has a foreign dollar prefix or a dollar code (CAD, AUD, NZD,
  HKD, SGD, TWD, MXN) as a whole word anywhere. An unmarked number counts as USD only if it has two decimals and the text
  has a USD marker and no foreign marker anywhere.
- **Refund words**, any case, whole words: `refund`, `refunds`, `refunded`, `refunding`, `reversal`, `chargeback`,
  `money back`, `credited`; ignoring `refund policy`, `refund policies`, `returns and refunds`, `returns & refunds`.
  (`refundable` and `non-refundable` are not refund words.)
- **Result**, over the occurrences of `cents` in subject and body, first that applies: none, `missing`; any is foreign, or none
  is USD, `not-usd`; the subject has a refund word, every occurrence is a credit, or any occurrence has a refund word on its
  own line or the nearest non-blank line above, `refund`; else `ok`.

### `shared/src/receipts.ts` (pure, types only)

Constants: `DAYS_BEFORE = 5`, `DAYS_AFTER = 10`, `EMAIL_ACCOUNT_ID = "email-receipts"`, `MAX_OPEN_RECEIPTS = 100`.

- `candidatesFor(receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[]`: transactions with
  `amountCents === -receipt.amountCents`, a date from 5 days before to 10 days after the receipt's (inclusive, `dayNumber`),
  whose id is not in `taken`, and whose id and `pendingTransactionId` are not in `declinedIds`. Pending ones and transfers
  count. Sorted by date, then id.
- `settleReceipts(receipts, bank): Receipt[]`, order kept, inputs unchanged, idempotent:
  1. An attached receipt whose transaction is gone moves to the transaction whose `pendingTransactionId` is that id, if it
     exists and no receipt has it; else it becomes `open`.
  2. Repeat until nothing changes: for approved receipts, then open ones, each in file order, with `taken` = all attached
     ids: exactly one candidate, `attached`; two or more and approved, `open`.
- `settleLabels(labels, receipts)`: for a label under `email-expense-<id>`: attached, move it to the transaction if that has no
  label, or has an agent's label and this one is the user's (never replacing a user's label), and drop the old key;
  rejected, drop it; otherwise keep it.
- `receiptTransactions(receipts): Transaction[]`: per approved receipt `{ id: "email-expense-<id>", accountId:
  EMAIL_ACCOUNT_ID, date, amountCents: -amountCents, description: "Email receipt", merchant, pending: false,
  pendingTransactionId: null }`.
- `possibleDuplicate(receipt, receipts): boolean`: another receipt that isn't rejected has the same amount and a date within 10
  days either way.
- `withinBankDates(data: DataSet): DataSet`: without the email expenses dated before the earliest or after the newest bank
  transaction (all of them if there is none).

### `server/src`

- **`overview.ts`:** the current body of `readLabelSources` becomes `readBankSources`. `readLabelSources` adds
  `receiptTransactions(...)`, so labels, rules, lists, cash flow, spending, budgets, charts, metrics and exports include
  approved expenses. **`imports.ts` must use `readBankSources`**, or expenses would be written into bank files; so must
  `newestTransactionDate` in `app-email.ts`. Forecast, spending limit, cost cuts (also in `agent-api.ts`) and
  `readDebtPayoff` get `withinBankDates(data)`, because they treat the newest transaction as "today".
  `Overview` gains:
  - `receiptSuggestions: { id, merchant, amountCents, date, subject, receivedAt, mentionsRefund, possibleDuplicate }[]`
  - `receiptChoices`: the same plus `candidateIds: string[]`. Both newest date first, then id.
  - on each `OverviewTransaction`, `receipt: { id, merchant, date, subject } | null`, for attached ones and email expenses.
- **`receipts.ts`:** every change runs in `enqueue`, reads everything before the first write, applies its change, calls the
  settling step, and writes labels first, then receipts, each only if changed. `today` is `localDate(new Date())`, passed as an
  optional last argument for tests.
  - `settle(dir)`: the settling step alone, **not** enqueued. Called inside the existing tasks by `applyBankUpdate` (after
    accounts and liabilities, before the sync state, so an interrupted sync repairs it), `saveImport` and `removeImport`
    (last). They read `RECEIPTS_FILE` before their first write, so a damaged one stops them.
  - `submitReceipt(dir, email, input)`: refuse a known email (before reading it), `email.read`, then the checks below on
    `cleanEmailLine(subject)` and `cleanEmailText(body, MAX_BODY_CHARS).text`, then in the queue check known email and
    fingerprint again and the limit, append as `open`, settle. Resolves to `{ result: "attached" | "user-picks" |
    "suggested", mentionsRefund, possibleDuplicate }`. A refused submission stores nothing.
  - `approveReceipt(dir, { id, merchant, amount, date })`: an `open` receipt takes these values and becomes `approved`; settling
    may then attach it. The edited amount need not be in the email.
  - `rejectReceipt(dir, id)`: `open` or `approved` becomes `rejected`, for good.
  - `attachReceipt(dir, { id, transactionId })`: `open`, and the transaction must be a current candidate.
  - `unmatchReceipt(dir, id)`: `attached`: adds that transaction to `declinedIds`; `open`: adds every current candidate. It is
    then `open`, and settled.

  Messages (`ChangeError`, 400 unless noted):

  | Case | Message |
  |---|---|
  | known email | `That email was already submitted. Don't submit it again.` |
  | `missing` | `That amount isn't in the email. Use the total charged, exactly as written.` |
  | `not-usd` | `That amount isn't clearly in US dollars, so it can't be recorded.` |
  | `refund` | `That looks like a refund, so it can't be recorded as an expense.` |
  | date after today | `That date is in the future. Submit it once it has been paid.` |
  | date before the earliest bank transaction, or no bank transactions | `That date is before your bank data starts.` |
  | already 100 open | `100 receipts are waiting. Ask the user to review them in the dashboard first.` |
  | wrong or missing id or status (404) | `That receipt is no longer waiting.` |
  | not a candidate (404) | `That transaction no longer matches. Pick again.` |

  Approving makes the same two date checks.
- **Routes** in `change-api.ts` (`applyChange` gets an optional fourth argument `email`, passed by `server.ts`; without it
  the agent route is 404; an `EmailError` becomes 400 with its message):

  | Route | Token | Body | Reply |
  |---|---|---|---|
  | `POST /api/agent/submit-receipt` | agent | `submitReceiptInput`: `{ inboxId, messageId, merchant, amount, date }` | the result |
  | `POST /api/receipts/approve` | dashboard | `{ id, merchant, amount, date }` | overview |
  | `POST /api/receipts/reject`, `/unmatch` | dashboard | `{ id }` | overview |
  | `POST /api/receipts/attach` | dashboard | `{ id, transactionId }` | overview |

  Schemas go in `agent-inputs.ts`, strict; `amount` is dollar text as in `proposeBudgetInput`.
- **`email-api.ts`:** each `search_email` message gets `submitted: boolean`, by `inboxId` and `messageId`. `readAgentEmail` gets
  `dir`; a `DataFileError` there is 500 with its message.
- **`sample.ts`:** `writeSampleData` empties `RECEIPTS_FILE`.

### `mcp/src/server.ts`

`submit_receipt` (`CHANGES`, `sendChange`), making 25 tools; add it wherever `search_email` is listed. Its description says: read
the email first and skip those with `submitted: true`; `amount` is the total charged, not a subtotal; `date` is the day it was
paid, or a bill's due date once that has come; take merchant and date from the body, as receipts may be forwarded; never submit
refunds, non-USD amounts, marketing, or a card or loan payment; one submission per email; a suggested expense doesn't count
until the user approves it in the dashboard, so never say it was recorded.

### `web/src`

- **`ReceiptsSection.tsx`**, after the chat, hidden when both lists are empty, titled "Receipts to review". Follow
  `GoalSuggestion` for editing, focus, errors and `saving`.
  - Suggestion: merchant, amount, date, `From the email "<subject>"`, `It doesn't count until you approve it.`, and when set
    `This email mentions a refund. Approve only if you were charged.` and `Another receipt has this amount and a nearby date.
    It may be the same purchase.` Buttons: Approve, Edit (merchant, amount, date), Reject.
  - Choice: the same details, `Which transaction is this?`, one "This one" button per candidate with its date, name and
    account, then "None of these" (`/unmatch`) and "Reject".
- **`TransactionsSection.tsx`:** an attached receipt shows `Receipt: <merchant>, <date>, "<subject>"` and "Not this receipt"
  (`/unmatch`). An email expense shows `From the email "<subject>"`, the account "Email receipt" and "Remove" (`/reject`).
- `ChatSection.tsx`: a phrase for the new tool. All email text is React text.

### Docs

README (email section, which now says expenses can't be recorded and nothing of the mail is saved; tool counts; a "Receipts"
section with the matching rule and its limits; the `sample-data` note), `docs/architecture.md` (data directory, routes, tools,
storage decision, security rule 6), `docs/security-check.md` (a new row: what a hostile email could get suggested or attached,
and what is stored of it), `agent/AGENTS.md`.

## Acceptance criteria

- **AC1** `npm test` exits 0, with no new dependency and no zod in the web bundle.
- **AC2** `checkReceiptAmount` tests cover every rule and example above, plus: `USD 25.50`, `25.50 USD`, `EUR 22.50`, `€22.50`,
  `C$5.00`, a `$` total in an email that says CAD, an amount only in the subject, a refund, a receipt with a refund policy line
  (`ok`), a discount line of the same amount as the total (`ok`), and 512 KiB hostile text in under 2 seconds.
- **AC3** An amount not in the email, a non-USD amount, a refund, a future date and a date before the bank data are each refused
  with their message, and no file changes. The sample refund and EUR emails are among the tests.
- **AC4** One match: the receipt is attached; the transaction files and the user's label are byte-identical before and after.
- **AC5** Matching tests: both window edges and one day past each, an inflow, another amount, a pending transaction, one already
  taken, two receipts for two identical transactions (picking one attaches the other).
- **AC6** Several matches: nothing is attached; the overview lists them; picking attaches; "None of these" makes it a suggestion.
- **AC7** No match: every report is unchanged until approval. After it, cash flow, spending, budgets, transactions and export
  include the expense once. Editing changes merchant, amount and date. Rejecting changes no report.
- **AC8** The same email is refused again in every status, also after the inbox was removed and reconnected (new inbox id), and
  when two submissions run at once. A rejected one never reappears after later syncs.
- **AC9** An approved expense followed by a sync with its bank transaction counts once, as the bank's, with the receipt attached and
  the user's label on the expense carried over. The same for a statement import. With two matching bank transactions it stops
  counting and becomes a choice. A sync interrupted before the sync state and repeated ends the same.
- **AC10** Pending to posted keeps the receipt, even if the amount changed. A declined pending transaction isn't matched again once
  posted. Removing an import reopens its receipts.
- **AC11** Saving or removing an import, and a sync, never write an `email-expense-` transaction to `transactions/`.
- **AC12** An approved expense dated after the newest bank transaction doesn't change the `asOf` of the forecast, spending limit,
  cost cuts or debt payoff.
- **AC13** HTTP tests per route: success, wrong method, no token, the other token (401), bad input without the value echoed. The
  agent's token can't approve, reject, attach or unmatch.
- **AC14** Exactly 25 tools, also in the Claude and Gemini restriction tests, where scripted `approve_receipt` and `reject_receipt`
  calls fail. `search_email` shows `submitted` correctly.
- **AC15** Dashboard tests: every action sends the right request, both warnings, edit errors, the saving state, and a subject and
  merchant with HTML shown as text.
- **AC16** `npm run sample-data` empties the receipts, and the docs contain what is listed under Docs.

## Test command

`npm test`

## Assumptions

- **"Nearby" is 5 days before to 10 days after** the receipt's date, for bills paid early and orders charged on shipping. A bill
  paid outside that window isn't matched, so an approved one could count twice until the user removes it.
- **"One clear match" is exactly one transaction** with that exact amount in the window. The merchant isn't compared, because bank
  names often differ. A wrong match can be undone with "Not this receipt".
- **Each transaction takes one receipt.** An order confirmation and a receipt for one purchase are different emails, so the second
  becomes a suggestion with a duplicate warning.
- **One email gives one expense**, the total charged.
- **Refunds are recognized by wording.** Clear ones are refused. If a refund is only mentioned elsewhere in the email, the user sees
  a warning, and nothing counts without approval.
- **When currency is unclear, the receipt is refused**, even if it was really in USD.
- **An approved expense that then matches several bank transactions stops counting at once**, since the bank's are counted.
- **Email expenses belong to no account** and change no balance. The user labels them in the transaction list or by rule.
- **Removing an approved expense rejects its email**, so it isn't suggested again.
- **The subject and arrival time are saved** with the merchant, amount and date, so the user can find the email. The body isn't.
- **`submitted` in search results** was added so the agent needn't read, and send to its provider, the same receipts again.
