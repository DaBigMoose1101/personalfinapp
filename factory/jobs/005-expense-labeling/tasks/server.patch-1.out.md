# patch server.patch-1

target: packages/server/src/server.ts
markers: read-body

## Turn 1 (tool_calls)

### Thinking

Let me analyze the problem:

1. The current `readBody` function accumulates chunks and only checks if the limit is exceeded on the "end" event.
2. The fix requires resolving `null` as soon as `total > limit`, not waiting for "end".
3. I need to keep a running `total` counter instead of re-summing the array each time.
4. When the limit is exceeded, I should set `exceeded = true`, empty chunks, and call `resolve(null)` immediately.

Let me write the corrected function:

```ts
function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise<string | null>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let exceeded = false;
    let total = 0;

    req.on("data", (chunk: Buffer) => {
      if (exceeded) {
        return;
      }
      chunks.push(chunk);
      total += chunk.length;
      if (total > limit) {
        exceeded = true;
        chunks.length = 0;
        resolve(null);
      }
    });

    req.on("end", () => {
      if (exceeded) {
        // Already resolved null above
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

Wait, there's a subtle issue. If we resolve in the "data" handler and then "end" fires, we might try to resolve again. But looking at the code, the "end" handler checks `if (exceeded)` and doesn't resolve in that case, so that's fine.

Actually, I need to be careful. The diagnosis says "The promise only resolves on 'end'. It must resolve null as soon as the total passes the limit." So the fix is to resolve in the data handler when the limit is exceeded.

Let me also make sure I'm not calling resolve twice. When `total > limit`, we set `exceeded = true`, clear chunks, and resolve. Then when "end" fires, `exceeded` is true, so we don't resolve again. Good.

But wait, there's another edge case: what if the limit is 0 and the first chunk arrives? Then `total = chunk.length > 0 = limit`, so we'd resolve null immediately. That seems correct based on the spec "exactly `limit` is allowed".

Actually, let me re-read: "Rejects if the request fails or is aborted before it ends." and "nothing more is kept: drop what was collected and let the rest flow and be discarded".

The current code structure looks correct. Let me write it out.

### Tool write_function

```
{"marker":"read-body","code":"/**\n * The request's whole body as UTF-8 text (join the chunks as Buffers before decoding), or null\n * as soon as more than `limit` bytes have arrived (exactly `limit` is allowed). After that\n * nothing more is kept: drop what was collected and let the rest flow and be discarded (do not\n * destroy the request, so that a reply can still be sent). Rejects if the request fails or is\n * aborted before it ends.\n */\nfunction readBody(req: IncomingMessage, limit: number): Promise<string | null> {\n  return new Promise<string | null>((resolve, reject) => {\n    const chunks: Buffer[] = [];\n    let exceeded = false;\n    let total = 0;\n\n    req.on(\"data\", (chunk: Buffer) => {\n      if (exceeded) {\n        return;\n      }\n      chunks.push(chunk);\n      total += chunk.length;\n      if (total > limit) {\n        exceeded = true;\n        chunks.length = 0;\n        resolve(null);\n      }\n    });\n\n    req.on(\"end\", () => {\n      if (exceeded) {\n        // Already resolved null above\n      } else {\n        const combined = Buffer.concat(chunks);\n        resolve(combined.toString(\"utf-8\"));\n      }\n    });\n\n    req.on(\"error\", (err: Error) => {\n      reject(err);\n    });\n\n    req.on(\"aborted\", () => {\n      reject(new Error(\"Request aborted\"));\n    });\n  });\n}"}
```

→

```
OK: wrote 44 lines between the read-body markers; all functions written
```

## Stopped: every marker written
