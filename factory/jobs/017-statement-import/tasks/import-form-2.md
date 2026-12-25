target: packages/web/src/import-form.ts
markers: use-import-file, summary-text, skipped-text, balance-cents, save-request

## Functions

```ts
/**
 * A React hook holding the chosen statement. file starts null, loading false, error "".
 * choose(f): first clears file and error; with null, nothing more. Else loading is true while:
 * - isPdfFile(f): await loadPdfLines(token, f). "loaded": file = { importId, kind: "pdf", lines };
 *   "locked": onLocked(); "error": error = the message.
 * - else (CSV): over MAX_CSV_BYTES: error "That file is over 10 MB." (and no reading). Else file =
 *   { importId, kind: "csv", records: parseCsv(await f.text()) }.
 * A failure to read the file: error "Couldn't read that file.". importId is crypto.randomUUID(),
 * made once per choose. A result that arrives after a later choose or clear is ignored (count
 * calls in a useRef). No request is made for a CSV.
 * clear(): back to the start, and ignores anything still loading.
 */
export function useImportFile(token: string, onLocked: () => void): ImportFile {
  throw new Error("not implemented");
}

/**
 * "<n> transactions, <in> in, <out> out" for the ticked rows ("1 transaction" for one), where in
 * is formatCents of the sum of positive amounts and out of the positive sum of negative ones.
 */
export function summaryText(rows: PreviewRow[]): string {
  throw new Error("not implemented");
}

/**
 * "" for none. Else "Skipped lines: 3, 7" with the first SHOWN_SKIPPED numbers, followed by
 * " and <n> more" when there are more.
 */
export function skippedText(lines: number[]): string {
  throw new Error("not implemented");
}

/**
 * The stored balance for what the user typed, or null if it is not an amount. The value is
 * parseStatementAmount(text).cents; for "credit" and "loan" (the text is the amount owed) it is
 * reversed. Never -0 (use 0 - cents).
 */
export function balanceCents(text: string, type: Account["type"]): number | null {
  throw new Error("not implemented");
}

/**
 * The body to POST to /api/import/save, or the message saying why not. `account` is the selected
 * existing account, or null for a new one. Rows are the ticked ones, as {date, description,
 * amountCents} only. Checked in this order, returning { error }:
 * 1. no ticked row: "Tick at least one transaction."
 * 2. new: name or bank (both trimmed) empty: "Enter a name and bank for the new account."
 * 3. new: name or bank over 60 characters, or changed by cleanBankText: "Use a name and bank of up
 *    to 60 characters, without long numbers."
 * 4. new with a blank balance: "Enter the balance now.", or for "credit" and "loan" "Enter the
 *    amount owed now."
 * 5. a non-blank balance for which balanceCents (with the account's type, or draft.type when new)
 *    is null: "Enter the balance as an amount, like 1234.56."
 * An existing account with a blank balance sends balanceCents null. New: name and institution are
 * the trimmed name and bank.
 */
export function saveRequest(importId: string, draft: AccountDraft, account: Account | null, rows: PreviewRow[]): { body: SaveRequest } | { error: string } {
  throw new Error("not implemented");
}
```

## Context

Types and constants are at the top of the target. loadPdfLines(token, file) -> PdfResult is in packages/web/src/load.ts. formatCents (packages/shared/src/money.ts), cleanBankText (packages/shared/src/bank-text.ts), parseStatementAmount and parseCsv (packages/shared/src/statement.ts) are imported. isPdfFile is in this file.

## Tests

packages/web/src/import.test.tsx: describe block 'import-form' for the pure functions; the component tests use the hook (its `choose` is called from the file input).

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. No zod. React hooks from the existing import (useState, useRef). The functions returned by the hook may be recreated on each render.
