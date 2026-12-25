target: packages/server/src/pdf-worker.ts
markers: page-lines, failure-reason, extract-lines

## Functions

```ts
/**
 * The text lines of one page. Pieces whose baselines are within 2 points of a line's first piece
 * (its highest) form that line. Lines go top to bottom (greatest y first), pieces left to right.
 * Blank pieces (str only whitespace) are left out of the output, but mean a space between their
 * neighbours. Within a piece, runs of whitespace become one space, and the ends are trimmed.
 * Between two neighbours: gap = next.x - (previous.x + previous.width); a gap of 8 points or more
 * is a tab; else, a gap over 1 point, or whitespace at the touching ends or a blank piece between
 * them, is one space; else nothing. Lines with no text are dropped. Does not change its input.
 */
export function pageLines(pieces: TextPiece[]): string[] {
  throw new Error("not implemented");
}

/**
 * "password" if `error` is an object whose name is "PasswordException", else "unreadable".
 */
export function failureReason(error: unknown): "password" | "unreadable" {
  throw new Error("not implemented");
}

/**
 * The lines of the whole document, page by page in order. Opens it with
 * getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 }). More than MAX_PAGES pages
 * (document.numPages): reason "too-many-pages". For each page (document.getPage(n), from 1):
 * (await page.getTextContent()).items; keep those with a "str" property; the piece is
 * { str, x: transform[4], y: transform[5], width }; append pageLines(pieces). No lines at all:
 * "no-text". Any error: { ok: false, reason: failureReason(error) }. Never rejects.
 */
export async function extractLines(bytes: Uint8Array): Promise<WorkerReply> {
  throw new Error("not implemented");
}
```

## Context

Types at the top of the target. unpdf's getDocumentProxy returns a PDF.js document: numPages, getPage(n) -> Promise<page>, page.getTextContent() -> Promise<{ items }>, where each item is a TextItem ({ str, transform: number[], width, ... }) or a marked-content object without `str` (narrow with `"str" in item`). Don't call console.

## Tests

packages/server/src/pdf-text.test.ts: describe blocks pageLines, failureReason, extractLines. PDFs are built by packages/server/src/fake-pdf.ts.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
