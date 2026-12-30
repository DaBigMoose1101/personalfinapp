target: packages/server/src/overview.ts
markers: read-label-sources, receipt-lists, receipt-refs

## Functions
```ts
/**
 * readBankSources(dir) with the transactions of approved email receipts added at the end of
 * `transactions`: receiptTransactions(await readDataFile(dir, RECEIPTS_FILE)). Everything else is
 * passed on unchanged. Writes nothing; storage errors pass through.
 */
export async function readLabelSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
  throw new Error("not implemented");
}

/**
 * The dashboard's two lists, from every stored receipt and the BANK transactions (no email
 * expenses). Only receipts with status "open" are listed. taken = the transactionIds of the
 * attached receipts; candidates = candidatesFor(receipt, bank, taken). Each entry has exactly
 * { id, merchant, amountCents, date, subject, receivedAt, mentionsRefund, possibleDuplicate }
 * (possibleDuplicate(receipt, receipts)). No candidates: it goes in receiptSuggestions. Otherwise
 * in receiptChoices, with candidateIds: the candidates' ids in candidatesFor order. Both lists are
 * sorted by date descending (newest first), then id ascending (plain < and >).
 */
export function receiptLists(receipts: Receipt[], bank: Transaction[]): Pick<Overview, "receiptSuggestions" | "receiptChoices"> {
  throw new Error("not implemented");
}

/**
 * Transaction id to the receipt behind it, each value exactly { id, merchant, date, subject }:
 * an "attached" receipt is under its transactionId; an "approved" one under EMAIL_EXPENSE_PREFIX
 * + id. Open and rejected receipts are left out.
 */
export function receiptRefs(receipts: Receipt[]): Map<string, OverviewReceiptRef> {
  throw new Error("not implemented");
}

```
## Context
readBankSources and the imports are in packages/server/src/overview.ts. readDataFile, RECEIPTS_FILE: packages/server/src/storage.ts. candidatesFor, possibleDuplicate, receiptTransactions, EMAIL_EXPENSE_PREFIX: packages/shared/src/receipts.ts. Overview, OverviewReceiptRef types: packages/shared/src/overview.ts.

## Tests
packages/server/src/receipts-reading.test.ts

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
