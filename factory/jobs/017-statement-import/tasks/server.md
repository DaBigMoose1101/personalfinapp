target: packages/server/src/server.ts
markers: respond-to-pdf

## Functions

```ts
/**
 * Answers a request to PDF_PATH that has passed the Host and Origin checks. Every reply is sent
 * with respond() and the extra header "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - a method other than POST: 405 "Method not allowed" with "Allow: POST";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.token (the agent's is refused):
 *   else 401 "Unauthorized";
 * - only now readBodyBytes(req, MAX_PDF_BYTES); null: 413 "Request too large";
 * - 200, JSON_TYPE, JSON.stringify({ lines: await readPdfLines(bytes) });
 * - a ChangeError: its status and message; any other failure: 500 "Internal error".
 * Writes nothing and does not use enqueue. Never rejects. Logs nothing.
 */
async function respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void> {
  throw new Error("not implemented");
}
```

## Context

In the same file: respond(), TEXT_PLAIN, JSON_TYPE, PDF_PATH, MAX_PDF_BYTES, readBodyBytes, isAllowedToken, ChangeError, readPdfLines. respondToChat shows the pattern for checks and replies. readBodyBytes can reject.

## Tests

packages/server/src/import-http.test.ts: describe blocks 'POST /api/import/pdf' and 'the checks of %s'.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
