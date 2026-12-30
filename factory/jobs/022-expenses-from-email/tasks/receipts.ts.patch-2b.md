target: packages/server/src/receipts.ts
markers: approve-receipt, reject-receipt

## Functions (current code)
```ts
/**
 * The user approves a waiting receipt, perhaps corrected. Enqueued. The receipt with input.id must
 * be "open", else ChangeError(404, NOT_WAITING). checkReceiptDate(input.date, today, bank). It
 * takes merchant, amountCents (parseDollars(input.amount)) and date from input and becomes
 * "approved"; commitReceipts may then attach it. The amount need not be in the email.
 */
export function approveReceipt(dir: string, input: ApproveReceiptInput, today: string = localDate(new Date())): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const idx = state.receipts.findIndex((r) => r.id === input.id);
    if (idx === -1 || state.receipts[idx].status !== "open") {
      throw new ChangeError(404, NOT_WAITING);
    }
    checkReceiptDate(input.date, today, state.bank);
    const amountCents = parseDollars(input.amount)!;
    const receipts = [...state.receipts];
    receipts[idx] = {
      ...receipts[idx],
      merchant: input.merchant,
      amountCents,
      date: input.date,
      status: "approved",
    };
    await commitReceipts(dir, state, receipts);
  });
}

/**
 * Enqueued. An "open" or "approved" receipt becomes "rejected", for good; then commitReceipts.
 * Unknown id or another status: ChangeError(404, NOT_WAITING).
 */
export function rejectReceipt(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const state = await readReceiptState(dir);
    const idx = state.receipts.findIndex((r) => r.id === id);
    if (idx === -1 || (state.receipts[idx].status !== "open" && state.receipts[idx].status !== "approved")) {
      throw new ChangeError(404, NOT_WAITING);
    }
    const receipts = [...state.receipts];
    receipts[idx] = { ...receipts[idx], status: "rejected" };
    await commitReceipts(dir, state, receipts);
  });
}

```
## Output
tsc: TS2532 "Object is possibly 'undefined'" on state.receipts[idx], and TS2322 on the spread of receipts[idx].

## Diagnosis and fixes
1. noUncheckedIndexedAccess. Do: const receipt = state.receipts.find((r) => r.id === <id>); throw if !receipt or wrong status; then const receipts = state.receipts.map((r) => (r === receipt ? { ...receipt, <changes> } : r)). Keep behaviour: status literals need no cast inside map if you type the changed object as Receipt: const next: Receipt = { ...receipt, ... }.

## Context
Do not read any file. Receipt is imported. Behaviour is otherwise correct.

## Tests
packages/server/src/receipts.test.ts: "the user's choices"

## Constraints
No new top-level functions or imports. No `any`. Pass the code without FACTORY marker lines.
