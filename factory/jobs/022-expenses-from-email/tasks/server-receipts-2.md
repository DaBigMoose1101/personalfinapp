target: packages/server/src/receipts.ts
markers: submit-receipt, approve-receipt, reject-receipt, attach-receipt, unmatch-receipt

## Functions
```ts
/**
 * Records a receipt the agent found. A refused submission stores nothing.
 * 1. Read RECEIPTS_FILE; if one has this inboxId AND messageId: ChangeError(400, KNOWN_EMAIL),
 *    without reading the email.
 * 2. message = await email.read({ inboxId, messageId }) (its EmailError passes through).
 * 3. cents = parseDollars(input.amount); subject = cleanEmailLine(message.subject); body =
 *    cleanEmailText(message.body, MAX_BODY_CHARS).text. checkReceiptAmount(subject, body, cents):
 *    "missing" AMOUNT_MISSING, "not-usd" NOT_USD, "refund" IS_REFUND, each ChangeError 400.
 * 4. In one enqueue() task: state = readReceiptState(dir). A receipt with this inboxId and
 *    messageId, or with fingerprintOf(message) as fingerprint (any status): KNOWN_EMAIL.
 *    checkReceiptDate(input.date, today, state.bank). MAX_OPEN_RECEIPTS or more receipts already
 *    "open": TOO_MANY_RECEIPTS (400). Append { id: randomUUID(), inboxId, messageId, fingerprint,
 *    subject, receivedAt: message.receivedAt, merchant, amountCents: cents, date, mentionsRefund:
 *    mentionsRefund(subject + "\n" + body), status: "open", transactionId: null, declinedIds: [] }
 *    and commitReceipts(dir, state, [...state.receipts, receipt]).
 * Resolves, from the settled receipt, to exactly { result, mentionsRefund, possibleDuplicate:
 * possibleDuplicate(receipt, settled) }. result: "attached" if attached; else "user-picks" if
 * candidatesFor(receipt, state.bank, attached transactionIds) is not empty; else "suggested".
 */
export async function submitReceipt(
  dir: string,
  email: Email,
  input: SubmitReceiptInput,
  today: string = localDate(new Date()),
): Promise<SubmitResult> {
  throw new Error("not implemented");
}

/**
 * The user approves a waiting receipt, perhaps corrected. Enqueued. The receipt with input.id must
 * be "open", else ChangeError(404, NOT_WAITING). checkReceiptDate(input.date, today, bank). It
 * takes merchant, amountCents (parseDollars(input.amount)) and date from input and becomes
 * "approved"; commitReceipts may then attach it. The amount need not be in the email.
 */
export function approveReceipt(dir: string, input: ApproveReceiptInput, today: string = localDate(new Date())): Promise<void> {
  throw new Error("not implemented");
}

/**
 * Enqueued. An "open" or "approved" receipt becomes "rejected", for good; then commitReceipts.
 * Unknown id or another status: ChangeError(404, NOT_WAITING).
 */
export function rejectReceipt(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}

/**
 * The user picks the transaction. Enqueued. The receipt must be "open" (else ChangeError(404,
 * NOT_WAITING)) and input.transactionId one of candidatesFor(receipt, bank, attached
 * transactionIds) (else ChangeError(404, NOT_CANDIDATE)). It becomes "attached" with that
 * transactionId; then commitReceipts.
 */
export function attachReceipt(dir: string, input: AttachReceiptInput): Promise<void> {
  throw new Error("not implemented");
}

/**
 * "Not this receipt" and "None of these". Enqueued.
 * - "attached": add its transactionId to declinedIds, make it "open" with transactionId null;
 * - "open": add the id of every current candidate (candidatesFor with the attached
 *   transactionIds as taken) to declinedIds;
 * - unknown id or another status: ChangeError(404, NOT_WAITING).
 * declinedIds gets no duplicates. Then commitReceipts, which may match it elsewhere.
 */
export function unmatchReceipt(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}

```
## Context
Imports, message constants and types are at the top of packages/server/src/receipts.ts. enqueue: packages/server/src/queue.ts. ChangeError(status, message): packages/server/src/labeling.ts:32. readBankSources: packages/server/src/overview.ts. readDataFile/writeDataFile(dir, FILE, value): packages/server/src/storage.ts. candidatesFor, settleReceipts, settleLabels, possibleDuplicate: packages/shared/src/receipts.ts. checkReceiptAmount, mentionsRefund: packages/shared/src/receipt-check.ts. MailBody: packages/server/src/mail-source.ts. Email type: packages/server/src/email.ts. localDate: packages/server/src/sample.ts. fingerprintOf, checkReceiptDate, readReceiptState, commitReceipts are implemented in the same file. Functions declared to return Promise<void> return the enqueue() promise.

## Tests
packages/server/src/receipts.test.ts: describes submitReceipt, "the user's choices", "settling after syncs and imports".

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
