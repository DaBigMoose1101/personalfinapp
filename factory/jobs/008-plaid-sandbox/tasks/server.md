target: packages/server/src/server.ts
markers: respond-to-banks

## Functions

```ts
// FACTORY:BEGIN respond-to-banks
/**
 * Answers a request to one of BANK_ROUTES that has passed the Host and Origin checks, exactly like
 * respondToChat above (same order, limits, headers and error forms), with BANK_ROUTES, api.banks in
 * place of api.chat, and applyBankRequest(api.banks, path, body): method (405 with Allow "GET, HEAD"
 * or "POST"); api undefined: 404; the dashboard token api.token (the agent's is refused): 401;
 * api.banks undefined: 404 "Not found"; POST only: readBody(req, MAX_BODY_BYTES), null: 413
 * "Request too large"; reply with applyBankRequest's status and body (JSON_TYPE for 200, else
 * TEXT_PLAIN); any failure: 500 "Internal error". Every reply has "Cache-Control": "no-store".
 * Never rejects. Logs nothing.
 */
async function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-banks
```

## Context

- Model: respondToChat in the same file (copy its shape). BANK_ROUTES and applyBankRequest: packages/server/src/bank-api.ts, already imported. ApiOptions has `banks?: Banks`.

## Tests

packages/server/src/banks-http.test.ts

## Constraints

No new imports. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
