target: packages/server/src/change-api.ts
markers: apply-receipt-change

## Functions
```ts
/**
 * The five receipt routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * "/api/agent/submit-receipt" with `email` undefined is { status: 404, body: "Not found" }.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/agent/submit-receipt  submitReceiptInput   submitReceipt(dir, email, result.data)
 *     /api/receipts/approve      approveReceiptInput  approveReceipt(dir, result.data)
 *     /api/receipts/reject       receiptIdInput       rejectReceipt(dir, result.data.id)
 *     /api/receipts/unmatch      receiptIdInput       unmatchReceipt(dir, result.data.id)
 *     /api/receipts/attach       attachReceiptInput   attachReceipt(dir, result.data)
 * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the
 * others JSON.stringify of await readOverview(dir). An EmailError (from mail-source.ts) becomes
 * { status: 400, body: its message }. Other errors (ChangeError included) are not caught here;
 * applyChange handles them.
 */
async function applyReceiptChange(dir: string, path: string, data: unknown, email: Email | undefined): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}

```
## Context
See applyImportChange and invalidReply in the same file for the pattern. Schemas: packages/shared/src/agent-inputs.ts (submitReceiptInput and after). Functions: packages/server/src/receipts.ts. EmailError: packages/server/src/mail-source.ts. All are imported already.

## Tests
packages/server/src/receipts-http.test.ts: the route tests and "the routes".

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
