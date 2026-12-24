target: packages/server/src/server.ts
markers: respond-to-export

## Functions

```ts
// FACTORY:BEGIN respond-to-export
/**
 * Answers GET or HEAD /api/export, after the token check. `query` is the text after "?", or "".
 * Every reply is sent with respond() and "Cache-Control": "no-store"; errors are TEXT_PLAIN.
 * In order:
 * - parseQuery(query) is null (a repeated key or "__proto__"): 400 "Invalid input";
 * - exportInput.safeParse of it fails: 400 "Invalid input: <path of the first issue joined with
 *   '.'>", or "Invalid input" if that path is empty. Never a value, key name from the request
 *   or zod's message;
 * - file = await buildExport(dir, data): 200 with file.body, file.contentType and also the header
 *   "Content-Disposition": `attachment; filename="<file.fileName>"`;
 * - a ChangeError: its status and message; a DataFileError: 500 with its message; any other
 *   failure: 500 "Internal error".
 * Never rejects. Writes nothing.
 */
async function respondToExport(res: ServerResponse, dir: string, query: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-export
```

## Context
- In the same file: respond(res, status, contentType, body, extraHeaders), TEXT_PLAIN, and respondToApi (which calls this function).
- parseQuery(query): packages/server/src/agent-api.ts (returns null or an object). exportInput: packages/shared/src/agent-inputs.ts (end). buildExport(dir, input): packages/server/src/exports.ts. ChangeError has .status and .message; DataFileError from ./storage.ts. All already imported.

## Tests
packages/server/src/exports-http.test.ts, describe "GET /api/export".

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
