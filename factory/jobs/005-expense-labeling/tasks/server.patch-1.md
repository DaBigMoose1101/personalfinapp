target: packages/server/src/server.ts
markers: read-body

## Functions (current code)
```ts
/**
 * The request's whole body as UTF-8 text (join the chunks as Buffers before decoding), or null
 * as soon as more than `limit` bytes have arrived (exactly `limit` is allowed). After that
 * nothing more is kept: drop what was collected and let the rest flow and be discarded (do not
 * destroy the request, so that a reply can still be sent). Rejects if the request fails or is
 * aborted before it ends.
 */
function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise<string | null>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let exceeded = false;

    req.on("data", (chunk: Buffer) => {
      if (exceeded) {
        return;
      }
      chunks.push(chunk);
      const total = chunks.reduce((sum, c) => sum + c.length, 0);
      if (total > limit) {
        exceeded = true;
        chunks.length = 0;
      }
    });

    req.on("end", () => {
      if (exceeded) {
        resolve(null);
      } else {
        const combined = Buffer.concat(chunks);
        resolve(combined.toString("utf-8"));
      }
    });

    req.on("error", (err: Error) => {
      reject(err);
    });

    req.on("aborted", () => {
      reject(new Error("Request aborted"));
    });
  });
}
```

## Failure
changes-http.test.ts "answers 413 before the whole body has arrived": times out.
## Diagnosis
The promise only resolves on "end". It must resolve null as soon as the total passes the limit.
## Fixes
1. Keep a running `total` counter (do not re-sum the array).
2. When total > limit: set exceeded, empty the chunks and call resolve(null) right there. Keep the listener so the rest is discarded; do not destroy the request.

## Context
None needed.

## Tests
packages/server/src/changes-http.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
