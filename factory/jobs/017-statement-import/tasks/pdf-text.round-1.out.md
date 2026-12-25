# patch pdf-text.round-1

target: packages/server/src/pdf-text.ts
markers: read-pdf-lines

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `readPdfLines` function in `packages/server/src/pdf-text.ts`.
The diagnosis says:
1. Before creating the worker, store `const before = process.memoryUsage().rss;`.
2. After creating the worker, start a `setInterval` that checks if `process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024`, and if so, calls `fail(new ChangeError(400, TOO_SLOW));` every 50ms.
3. `cleanup()` must also `clearInterval(watch);`.

Let's look at the current code and apply these changes.

Current `cleanup`:
```ts
    function cleanup(): void {
      clearTimeout(timer);
      worker.terminate();
    }
```

New `cleanup`:
```ts
    function cleanup(): void {
      clearTimeout(timer);
      clearInterval(watch);
      worker.terminate();
    }
```

Before worker:
```ts
    const before = process.memoryUsage().rss;
    const worker = new Worker(...)
```

After worker:
```ts
    const watch = setInterval(() => {
      if (process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024) {
        fail(new ChangeError(400, TOO_SLOW));
      }
    }, 50);
```

Wait, `fail` is defined later in the code. I need to make sure `watch` is declared before `cleanup` or `fail` uses it, but `watch` is just a variable. The order in the current code is:
1. create worker
2. resume stdout/stderr
3. settled = false
4. cleanup()
5. settle()
6. fail()
7. timer
8. message handler
9. error handler
10. exit handler

I can put `const before` right before `const worker = ...`.
I can put `const watch = setInterval(...)` right after `worker.stderr.resume();`.
I need to make sure `watch` is accessible in `cleanup`. Since `cleanup` is defined after `watch`, it's fine. Or I can just declare `watch` before `cleanup`.

Let's rewrite the function carefully.

```ts
export function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {
  // Check PDF magic bytes first, without starting a worker
  if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));
  }

  return new Promise<string[]>((resolve, reject) => {
    const before = process.memoryUsage().rss;
    const worker = new Worker(new URL("./pdf-worker.ts", import.meta.url), {
      workerData: { pdfBytes: new Uint8Array(bytes) },
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },
      stdout: true,
      stderr: true,
    });

    worker.stdout.resume();
    worker.stderr.resume();

    const watch = setInterval(() => {
      if (process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024) {
        fail(new ChangeError(400, TOO_SLOW));
      }
    }, 50);

    let settled = false;

    function cleanup(): void {
      clearTimeout(timer);
      clearInterval(watch);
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

Wait, `fail` is called inside the `setInterval` callback before it's declared. In JavaScript/TypeScript, `function fail` is hoisted, so it's fine. But to be safe and clean, I'll keep the order or just declare `watch` after `fail`. Actually, `setInterval` just stores the callback, it doesn't execute it immediately, so hoisting is fine. I'll put `watch` after `fail` or just leave it where it is. It doesn't matter much. I'll put it after `fail` to avoid any linting warnings about usage before declaration, though JS hoists functions. Actually, `const watch` is not hoisted, but the callback isn't executed until 50ms later. So it's fine.

Let's stick to the exact structure but add the requested lines.

One detail: `fail` is defined inside the promise callback. `watch` callback references `fail`. Since `fail` is a `function` declaration, it's hoisted to the top of the promise callback scope. So it's safe.

Let's double check the exact wording: "before creating the worker, `const before = process.memoryUsage().rss;`. After creating it, `const watch = setInterval(() => { if (process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024) fail(new ChangeError(400, TOO_SLOW)); }, 50);`. cleanup() must also clearInterval(watch)."

I will write out the complete function.

Check types: `process.memoryUsage().rss` is `number`. `limits.rssMb` is `number`. `1024 * 1024` is `number`. All good.
`TOO_SLOW` and `ChangeError` and `MESSAGES` are from the file/context.
`PdfLimits` is from context.

One minor point: `fail` is called inside `setInterval`. If `fail` is called, it sets `settled = true` and calls `cleanup()`, which clears the interval. So it won't keep firing. That's correct.

I will produce the `write_function` call now.
I'll make sure the signature and doc comment are exactly as provided.
The code block provided has the doc comment and the function. I'll include them.

Let's assemble it carefully.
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

  return new Promise<string[]>

### Tool write_function

```
{"marker":"read-pdf-lines","code":"/**\n * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file\n * text:\n * - bytes don't start with \"%PDF-\": MESSAGES.unreadable, without starting a worker;\n * - else start new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), { workerData: { pdfBytes:\n *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so\n *   nothing it prints is shown;\n * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];\n * - no message within limits.timeoutMs, or the worker fails with error code\n *   \"ERR_WORKER_OUT_OF_MEMORY\": TOO_SLOW;\n * - also every 50 ms while the worker runs: if process.memoryUsage().rss has grown by more than\n *   limits.rssMb * 1024 * 1024 since just before the worker started: TOO_SLOW;\n * - any other worker error, or an exit without a message: MESSAGES.unreadable.\n * Settles once; always clears the timer and the interval and terminates the worker. `bytes` is not changed.\n */\nexport function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {\n  // Check PDF magic bytes first, without starting a worker\n  if (!bytes.subarray(0, 5).equals(Buffer.from(\"%PDF-\"))) {\n    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));\n  }\n\n  return new Promise<string[]>((resolve, reject) => {\n    const before = process.memoryUsage().rss;\n    const worker = new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), {\n      workerData: { pdfBytes: new Uint8Array(bytes) },\n      env: {},\n      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n      stdout: true,\n      stderr: true,\n    });\n\n    worker.stdout.resume();\n    worker.stderr.resume();\n\n    const watch = setInterval(() => {\n      if (process.memoryUsage().rss - before > limits.rssMb * 1024 * 1024) {\n        fail(new ChangeError(400, TOO_SLOW));\n      }\n    }, 50);\n\n    let settled = false;\n\n    function cleanup(): void {\n      clearTimeout(timer);\n      clearInterval(watch);\n      worker.terminate();\n    }\n\n    function settle(result: string[]): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        resolve(result);\n      }\n    }\n\n    function fail(error: Error): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(error);\n      }\n    }\n\n    // Timeout handling\n    const timer = setTimeout(() => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, TOO_SLOW));\n      }\n    }, limits.timeoutMs);\n\n    // Message handler\n    worker.on(\"message\", (msg: WorkerReply) => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        if (msg.ok) {\n          resolve(msg.lines);\n        } else {\n          reject(new ChangeError(400, MESSAGES[msg.reason]));\n        }\n      }\n    });\n\n    // Error handler\n    worker.on(\"error\", (error: Error) => {\n      if (\"code\" in error && error.code === \"ERR_WORKER_OUT_OF_MEMORY\") {\n        fail(new ChangeError(400, TOO_SLOW));\n      } else {\n        fail(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n\n    // Exit handler (no message received)\n    worker.on(\"exit\", () => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n  });\n}"}
```

→

```
OK: wrote 106 lines between the read-pdf-lines markers; all functions written
```

## Stopped: every marker written
