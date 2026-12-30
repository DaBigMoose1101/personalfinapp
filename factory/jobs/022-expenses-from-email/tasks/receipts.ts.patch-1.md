target: packages/server/src/receipts.ts
markers: attach-receipt, unmatch-receipt

## Functions (current code)
```ts
/**
 * The user picks the transaction. Enqueued. The receipt must be "open" (else ChangeError(404,
 * NOT_WAITING)) and input.transactionId one of candidatesFor(receipt, bank, attached
 * transactionIds) (else ChangeError(404, NOT_CANDIDATE)). It becomes "attached" with that
 * transactionId; then commitReceipts.
 */
export function attachReceipt(dir: string, input: AttachReceiptInput): Promise<void> {
  return enqueue(async () => {
    const data = await readDataFile(dir, RECEIPTS_FILE);
    const receipts: Receipt[] = data;

    const receipt = receipts.find(r => r.id === input.id);
    if (!receipt || receipt.status !== "open") {
      throw new ChangeError(404, NOT_WAITING);
    }

    const bank = await readBankSources(dir);
    const attachedTransactionIds = new Set<string>(
      receipts
        .filter(r => r.status === "attached" && r.transactionId)
        .map(r => r.transactionId!)
    );

    const candidates = candidatesFor(receipt, bank.transactions, attachedTransactionIds);
    const isCandidate = candidates.some(c => c.id === input.transactionId);

    if (!isCandidate) {
      throw new ChangeError(404, NOT_CANDIDATE);
    }

    receipt.status = "attached";
    receipt.transactionId = input.transactionId;

    await writeDataFile(dir, RECEIPTS_FILE, receipts);

    const settled = settleReceipts(receipts, bank.transactions);
    await writeDataFile(dir, RECEIPTS_FILE, settled);
  });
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
  return enqueue(async () => {
    const data = await readDataFile(dir, RECEIPTS_FILE);
    const receipts: Receipt[] = data;

    const receipt = receipts.find(r => r.id === id);
    if (!receipt || (receipt.status !== "attached" && receipt.status !== "open")) {
      throw new ChangeError(404, NOT_WAITING);
    }

    const bank = await readBankSources(dir);
    const attachedTransactionIds = new Set<string>(
      receipts
        .filter(r => r.status === "attached" && r.transactionId)
        .map(r => r.transactionId!)
    );

    if (receipt.status === "attached") {
      if (receipt.transactionId && !receipt.declinedIds.includes(receipt.transactionId)) {
        receipt.declinedIds.push(receipt.transactionId);
      }
      receipt.status = "open";
      receipt.transactionId = null;
    } else {
      const candidates = candidatesFor(receipt, bank.transactions, attachedTransactionIds);
      for (const candidate of candidates) {
        if (!receipt.declinedIds.includes(candidate.id)) {
          receipt.declinedIds.push(candidate.id);
        }
      }
    }

    await writeDataFile(dir, RECEIPTS_FILE, receipts);

    const settled = settleReceipts(receipts, bank.transactions);
    await writeDataFile(dir, RECEIPTS_FILE, settled);
  });
}

```
## Output
Test "moves an approved expense's label to the transaction the user picks": after attachReceipt the label is still under "email-expense-<id>".

## Diagnosis and fixes
1. Both functions write RECEIPTS_FILE themselves (twice) and never settle labels. Use instead: const state = await readReceiptState(dir); (all reads), change a COPY of the receipts, then `await commitReceipts(dir, state, receipts);` which settles and writes labels and receipts. commitReceipts compares with state.receipts, so never mutate the objects in state (no push on declinedIds, no assignment to receipt fields; use spread copies). Remove every writeDataFile and settleReceipts call.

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
- readReceiptState(dir): Promise<ReceiptState>; commitReceipts(dir, before: ReceiptState, changed: Receipt[]): Promise<Receipt[]> (same file)

## Tests
packages/server/src/receipts.test.ts: "the user's choices"

## Constraints
Use only what is listed. No new top-level functions or imports. No `any`. noUncheckedIndexedAccess is on. Pass write_function the code only, WITHOUT the // FACTORY marker lines. Write one function per write_function call.
