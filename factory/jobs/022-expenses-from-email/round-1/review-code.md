VERDICT: CHANGES

`npm test` passes here (type check clean, 135 files, 3326 tests).

## Required changes

1. `packages/shared/src/receipt-check.ts`, `mentionsRefund` (the four `.replace(...)` calls in the `mentions-refund` block): the patterns have no `g` flag, so only the first occurrence of each ignored phrase is blanked. The spec says these phrases are ignored. Reproduced:
   - `checkReceiptAmount("Your order", "Refund policy | Refund policy\nTotal $22.50", 2250)` returns `"refund"`, so a genuine receipt with a repeated footer link on one line, above the total, is refused.
   - `checkReceiptAmount("Refund policy and refund policy", "Total $22.50", 2250)` returns `"refund"`.
   - `mentionsRefund` is also run over the whole subject and body in `submitReceipt`, so any email that names "refund policy" (or "returns & refunds") twice anywhere gets the "This email mentions a refund" warning.

   Fix: add the `g` flag to all four patterns, and preferably replace with `" "` rather than `""` so the text on both sides is not joined. In `receipt-check.test.ts`, add a repeated phrase to the "not a refund word" cases (for example `"Refund policy | Refund policy"` and `"Returns & refunds. Returns & refunds."`) and one `checkReceiptAmount` case on the first example. The current cases use each phrase once, so they cannot catch this.

## Suggestions

- `receipt-check.ts`, `markerAfter`: `\s` includes a newline, so in `"Total: 22.50 EUR\n1 item\n$22.50"` the `EUR` is given to the "1" and the result is `ok`. Treating a digit as "following" only on the same line would keep the EUR.
- `receipt-check.ts`, `markerAfter`: the `ch === '$'` branch returns `null` on both paths and can be removed. The "digit follows" check is also copied four times and could be one helper.
- `receipt-check.ts`, `findNumbers`: `".45 USD"` reads as $45.00, although the spec says no `.digit` may touch a number (the builder noted this).
- `packages/server/src/receipts.ts`, `attachReceipt` and `unmatchReceipt`: both call `readBankSources` again although `state.bank` already holds the same data, and they copy every receipt in order to mutate one. Use `state.bank`, as `approveReceipt` does.
- `packages/server/src/receipts.ts`, `settle`: its body could be `const s = await readReceiptState(dir); await commitReceipts(dir, s, s.receipts);`.
