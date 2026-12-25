# patch pdf-text.patch-1

target: packages/server/src/pdf-text.ts
markers: read-pdf-lines

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix a TypeScript function in `packages/server/src/pdf-text.ts` with the marker `read-pdf-lines`.

The diagnosis says: `tsc: "Property 'code' does not exist on type 'Error'". Use `"code" in error && error.code === "ERR_WORKER_OUT_OF_MEMORY"`.

Let me look at the current code and apply the fix.

Current error handler:
```ts
    worker.on("error", (error: Error) => {
      if (error.code === "ERR_WORKER_OUT_OF_MEMORY") {
        fail(new ChangeError(400, TOO_SLOW));
      } else {
        fail(new ChangeError(400, MESSAGES.unreadable));
      }
    });
```

Fixed error handler:
```ts
    worker.on("error", (error: Error) => {
      if ("code" in error && error.code === "ERR_WORKER_OUT_OF_MEMORY") {
        fail(new ChangeError(400, TOO_SLOW));
      } else {
        fail(new ChangeError(400, MESSAGES.unreadable));
      }
    });
```

I will write the complete function with this fix.
The rest of the function remains unchanged.
I'll construct the full function text.
Let's verify the exact signature and doc comment.
Doc comment:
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
 * - any other worker error, or an exit without a message: MESSAGES.unreadable.
 * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.
 */
```

Signature:
```ts
export function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {
```

Body: exactly as provided, with the one-line fix in the error handler.

I will write the function now.
All constraints are met. No new imports, no new functions, strict TS.
Let's generate the call. 
Wait, the prompt says: "Use `"code" in error && error.code === "ERR_WORKER_OUT_OF_MEMORY"`."
I'll apply exactly that.

One minor thing: `error.code` after the check will still be typed as `string | undefined` or similar, but TypeScript's control flow analysis usually narrows it if we use `"code" in error`. Actually, `"code" in error` narrows `error` to `Error & { code: unknown }`. Then `error.code === "ERR_WORKER_OUT_OF_MEMORY"` works fine.

Let's produce the code. 
I will carefully copy the exact function.
Done. 
Proceeding. 
`write_function` call.

### Tool write_function

```
{"marker":"read-pdf-lines","code":"/**\n * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file\n * text:\n * - bytes don't start with \"%PDF-\": MESSAGES.unreadable, without starting a worker;\n * - else start new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), { workerData: { pdfBytes:\n *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so\n *   nothing it prints is shown;\n * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];\n * - no message within limits.timeoutMs, or the worker fails with error code\n *   \"ERR_WORKER_OUT_OF_MEMORY\": TOO_SLOW;\n * - any other worker error, or an exit without a message: MESSAGES.unreadable.\n * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.\n */\nexport function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {\n  // Check PDF magic bytes first, without starting a worker\n  if (!bytes.subarray(0, 5).equals(Buffer.from(\"%PDF-\"))) {\n    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));\n  }\n\n  return new Promise<string[]>((resolve, reject) => {\n    const worker = new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), {\n      workerData: { pdfBytes: new Uint8Array(bytes) },\n      env: {},\n      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n      stdout: true,\n      stderr: true,\n    });\n\n    worker.stdout.resume();\n    worker.stderr.resume();\n\n    let settled = false;\n\n    function cleanup(): void {\n      clearTimeout(timer);\n      worker.terminate();\n    }\n\n    function settle(result: string[]): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        resolve(result);\n      }\n    }\n\n    function fail(error: Error): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(error);\n      }\n    }\n\n    // Timeout handling\n    const timer = setTimeout(() => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, TOO_SLOW));\n      }\n    }, limits.timeoutMs);\n\n    // Message handler\n    worker.on(\"message\", (msg: WorkerReply) => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        if (msg.ok) {\n          resolve(msg.lines);\n        } else {\n          reject(new ChangeError(400, MESSAGES[msg.reason]));\n        }\n      }\n    });\n\n    // Error handler\n    worker.on(\"error\", (error: Error) => {\n      if (\"code\" in error && error.code === \"ERR_WORKER_OUT_OF_MEMORY\") {\n        fail(new ChangeError(400, TOO_SLOW));\n      } else {\n        fail(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n\n    // Exit handler (no message received)\n    worker.on(\"exit\", () => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n  });\n}"}
```

→

```
OK: wrote 96 lines between the read-pdf-lines markers; all functions written
```

## Stopped: every marker written
