target: packages/server/src/receipts.ts
markers: commit-receipts, settle

## Functions
```ts
/**
 * The settling step, and the only writer. `before` is what was read; `changed` is the receipts
 * after the caller's change. settled = settleReceipts(changed, before.bank); labels =
 * settleLabels(before.labels, settled). Write LABELS_FILE only if labels differ from
 * before.labels, THEN RECEIPTS_FILE only if settled differs from before.receipts (compare with
 * isDeepStrictEqual). Resolves to settled. Must be called inside an enqueued task.
 */
export async function commitReceipts(dir: string, before: ReceiptState, changed: Receipt[]): Promise<Receipt[]> {
  throw new Error("not implemented");
}

/**
 * The settling step alone: readReceiptState, then commitReceipts with the receipts unchanged.
 * NOT enqueued: callers already run inside an enqueued task (calling enqueue here would deadlock).
 */
export async function settle(dir: string): Promise<void> {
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
