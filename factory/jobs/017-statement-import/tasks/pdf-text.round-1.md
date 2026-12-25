target: packages/server/src/pdf-text.ts
markers: read-pdf-lines

## Current code

```ts
/**
 * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file
 * text:
 * - bytes don't start with "%PDF-": MESSAGES.unreadable, without starting a worker;
 * - else start new Worker(new URL("./pdf-worker.ts", import.meta.url), { workerData: { pdfBytes:
 *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },
 *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so
 *   nothing it prints is shown;
 * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];
 * - no message within limits.timeoutMs, or the worker fails with error code
 *   "ERR_WORKER_OUT_OF_MEMORY": TOO_SLOW;
 * - also every 50 ms while the worker runs: if process.memoryUsage().rss has grown by more than
 *   limits.rssMb * 1024 * 1024 since just before the worker started: TOO_SLOW;
 * - any other worker error, or an exit without a message: MESSAGES.unreadable.
 * Settles once; always clears the timer and the interval and terminates the worker. `bytes` is not changed.
 */
export function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {
  // Check PDF magic bytes first, without starting a worker
  if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));
  }

  return new Promise<string[]>((resolve, reject) => {
    const worker = new Worker(new URL("./pdf-worker.ts", import.meta.url), {
      workerData: { pdfBytes: new Uint8Array(bytes) },
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },
      stdout: true,
      stderr: true,
    });

    worker.stdout.resume();
    worker.stderr.resume();

    let settled = false;

    function cleanup(): void {
      clearTimeout(timer);
      worker.terminate();
    }

    function settle(result: string[]): void {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(result);
      }
    }

    function fail(error: Error): void {
      if (!settled) {
        settled = true;
        cleanup();
        reject(error);
      }
    }

    // Timeout handling
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new ChangeError(400, TOO_SLOW));
      }
    }, limits.timeoutMs);

    // Message handler
    worker.on("message", (msg: WorkerReply) => {
      if (!settled) {
        settled = true;
        cleanup();
        if (msg.ok) {
          resolve(msg.lines);
        } else {
          reject(new ChangeError(400, MESSAGES[msg.reason]));
        }
      }
    });

    // Error handler
    worker.on("error", (error: Error) => {
      if ("code" in error && error.code === "ERR_WORKER_OUT_OF_MEMORY") {
        fail(new ChangeError(400, TOO_SLOW));
      } else {
        fail(new ChangeError(400, MESSAGES.unreadable));
      }
    });

    // Exit handler (no message received)
    worker.on("exit", () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new ChangeError(400, MESSAGES.unreadable));
      }
    });
  });
}
```

## Diagnosis and fixes

Add the memory watch of the doc comment: before creating the worker, `const before = process.memoryUsage().rss;`. After creating it, `const watch = setInterval(() => { if (process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024) fail(new ChangeError(400, TOO_SLOW)); }, 50);`. cleanup() must also clearInterval(watch).

## Context

PdfLimits = { timeoutMs, heapMb, rssMb }.

## Tests

packages/server/src/pdf-text.test.ts: readPdfLines.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
