target: packages/web/src/load.ts
markers: load-pdf-lines

## Functions

```ts
/**
 * POSTs the file itself as the body of "/api/import/pdf" once with fetch, with the headers
 * Authorization: "Bearer <token>" and "Content-Type": "application/pdf". Like postChange: status
 * 200: { status: "loaded", lines: the reply's JSON .lines }; 401: { status: "locked" }; any other
 * status: { status: "error", message: the reply's text }; fetch or reading the reply failing:
 * { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function loadPdfLines(token: string, file: Blob): Promise<PdfResult> {
  throw new Error("not implemented");
}
```

## Context

postChange in the same file shows the pattern.

## Tests

packages/web/src/import.test.tsx: describe block loadPdfLines.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
