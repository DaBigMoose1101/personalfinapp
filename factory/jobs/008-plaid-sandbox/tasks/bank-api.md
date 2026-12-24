target: packages/server/src/bank-api.ts
markers: apply-bank-request

## Functions

```ts
// FACTORY:BEGIN apply-bank-request
/**
 * Answers one bank route whose method and token have been checked. A 200 body is JSON.stringify of
 * the BankState.
 * - "/api/banks": banks.state() (`text` is ignored).
 * - a POST path: JSON.parse(text) fails, or chatEmptyInput.safeParse (it accepts only {}) fails:
 *   400 "Invalid input" (never echo any of the input). Then "/api/banks/connect": await
 *   banks.connect(); "/api/banks/cancel": banks.cancel(); "/api/banks/sync":
 *   banks.sync({ refresh: true }).
 * - a BankError thrown or rejected: its status, and its message as the body.
 * - any other path: 404 "Not found". Other errors are not caught.
 */
export async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {
  throw new Error("not implemented");
}
// FACTORY:END apply-bank-request
```

## Context

- Model: applyChatRequest in packages/server/src/chat-api.ts. chatEmptyInput accepts only {}. Banks and BankError: packages/server/src/banks.ts.

## Tests

packages/server/src/banks-http.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
