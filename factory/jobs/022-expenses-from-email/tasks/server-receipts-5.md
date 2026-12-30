target: packages/server/src/receipts.ts
markers: submit-receipt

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

```
## Context
Do NOT read any file: everything needed is below. Your first action is write_function. Think briefly.
Already imported in the target file, with these signatures:
- createHash, randomUUID (node:crypto); isDeepStrictEqual(a, b): boolean (node:util)
- readDataFile(dir, FILE): Promise<value>; writeDataFile(dir, FILE, value): Promise<void>; files RECEIPTS_FILE (Receipt[]), LABELS_FILE (Record<string, Label>)
- readBankSources(dir): Promise<{ accounts; labels: Record<string, Label>; rules; transactions: Transaction[] }>
- settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[]; settleLabels(labels, receipts): Record<string, Label>
- candidatesFor(receipt: Receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[]; possibleDuplicate(receipt, receipts): boolean; MAX_OPEN_RECEIPTS = 100
- enqueue<T>(task: () => Promise<T>): Promise<T>
- new ChangeError(status: number, message: string)
- email.read({ inboxId, messageId }): Promise<MailBody>; MailBody = { messageId, receivedAt, senderAddress, senderName, subject, body: string, ... }
- cleanEmailLine(text): string; cleanEmailText(text, max): { text: string; truncated: boolean }; MAX_BODY_CHARS
- parseDollars(text): number | null (the schema already checked input.amount, so use !)
- checkReceiptAmount(subject, body, cents): "ok" | "missing" | "not-usd" | "refund"; mentionsRefund(text): boolean
- Receipt = { id, inboxId, messageId, fingerprint, subject, receivedAt, merchant: string; amountCents: number; date: string; mentionsRefund: boolean; status: "open"|"approved"|"attached"|"rejected"; transactionId: string | null; declinedIds: string[] }
- ReceiptState = { receipts: Receipt[]; labels: Record<string, Label>; bank: Transaction[] }
- Inputs: SubmitReceiptInput = { inboxId, messageId, merchant, amount, date }; ApproveReceiptInput = { id, merchant, amount, date }; AttachReceiptInput = { id, transactionId }
- Message constants: KNOWN_EMAIL, AMOUNT_MISSING, NOT_USD, IS_REFUND, FUTURE_DATE, BEFORE_BANK_DATA, TOO_MANY_RECEIPTS, NOT_WAITING, NOT_CANDIDATE

## Tests
packages/server/src/receipts.test.ts

## Constraints
Use only what is listed. No new top-level functions or imports. No `any`. noUncheckedIndexedAccess is on. Pass write_function the code only, WITHOUT the // FACTORY marker lines. Write one function per write_function call.
