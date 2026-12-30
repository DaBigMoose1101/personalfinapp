target: packages/server/src/receipts.ts
markers: fingerprint-of, check-receipt-date, read-receipt-state, commit-receipts, settle

## Functions
```ts
/**
 * The 64-hex sha256 of JSON.stringify([receivedAt, senderAddress, subject, body]) of the raw,
 * uncleaned message.
 */
export function fingerprintOf(message: MailBody): string {
  throw new Error("not implemented");
}

/**
 * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if
 * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.
 */
export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {
  throw new Error("not implemented");
}

/**
 * { receipts: RECEIPTS_FILE, labels, bank: transactions }, the last two from readBankSources(dir).
 * Writes nothing. A damaged file rejects with DataFileError.
 */
export async function readReceiptState(dir: string): Promise<ReceiptState> {
  throw new Error("not implemented");
}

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
Imports, message constants and types are at the top of packages/server/src/receipts.ts. enqueue: packages/server/src/queue.ts. ChangeError(status, message): packages/server/src/labeling.ts:32. readBankSources: packages/server/src/overview.ts. readDataFile/writeDataFile(dir, FILE, value): packages/server/src/storage.ts. candidatesFor, settleReceipts, settleLabels, possibleDuplicate: packages/shared/src/receipts.ts. checkReceiptAmount, mentionsRefund: packages/shared/src/receipt-check.ts. MailBody: packages/server/src/mail-source.ts. Email type: packages/server/src/email.ts. localDate: packages/server/src/sample.ts.

## Tests
packages/server/src/receipts.test.ts: describes fingerprintOf, checkReceiptDate, readReceiptState and commitReceipts.

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
