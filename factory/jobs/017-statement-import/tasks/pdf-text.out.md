# implement pdf-text

target: packages/server/src/pdf-text.ts
markers: read-pdf-lines

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief carefully:

1. Target file: `packages/server/src/pdf-text.ts`
2. Marker: `read-pdf-lines`
3. Function: `readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]>`

The function needs to:
1. Check if bytes start with "%PDF-". If not, reject with `ChangeError(400, MESSAGES.unreadable)` without starting a worker.
2. If bytes start with "%PDF-", start a new Worker with specific configuration.
3. Handle the worker's message (WorkerReply with ok/err).
4. Handle timeouts (limits.timeoutMs) - reject with TOO_SLOW.
5. Handle worker errors, especially ERR_WORKER_OUT_OF_MEMORY - reject with TOO_SLOW.
6. Handle other worker errors or exit without message - reject with MESSAGES.unreadable.
7. Always clear the timer and terminate the worker.
8. Settle only once.
9. Never change `bytes`.

Let me first look at the target file to understand the existing imports and types.

### Tool read_file

```
{"path":"packages/server/src/pdf-text.ts"}
```

→

```
    1  // Turns an uploaded PDF into text lines, in a worker thread with limits on time and memory. The
    2  // limits are not a security sandbox.
    3  import { Worker } from "node:worker_threads";
    4  import { ChangeError } from "./labeling.ts";
    5  import type { PdfFailure, WorkerReply } from "./pdf-worker.ts";
    6  
    7  export type PdfLimits = { timeoutMs: number; heapMb: number };
    8  export const PDF_LIMITS: PdfLimits = { timeoutMs: 20_000, heapMb: 512 };
    9  
   10  const TOO_SLOW = "Reading that PDF took too long. Try CSV.";
   11  const MESSAGES: Record<PdfFailure, string> = {
   12    unreadable: "That file isn't a PDF the app can read.",
   13    password: "That PDF is protected by a password. Save a copy without one, or use CSV.",
   14    "no-text": "That PDF has no text in it, so it may be a scan. Try CSV.",
   15    "too-many-pages": "That PDF has more than 100 pages.",
   16  };
   17  
   18  // FACTORY:BEGIN read-pdf-lines
   19  /**
   20   * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file
   21   * text:
   22   * - bytes don't start with "%PDF-": MESSAGES.unreadable, without starting a worker;
   23   * - else start new Worker(new URL("./pdf-worker.ts", import.meta.url), { workerData: { pdfBytes:
   24   *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },
   25   *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so
   26   *   nothing it prints is shown;
   27   * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];
   28   * - no message within limits.timeoutMs, or the worker fails with error code
   29   *   "ERR_WORKER_OUT_OF_MEMORY": TOO_SLOW;
   30   * - any other worker error, or an exit without a message: MESSAGES.unreadable.
   31   * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.
   32   */
   33  export function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {
   34    throw new Error("not implemented");
   35  }
   36  // FACTORY:END read-pdf-lines
```

### Tool read_file

```
{"path":"packages/server/src/pdf-worker.ts"}
```

→

```
    1  // Runs in a worker thread: turns a PDF's bytes into text lines. Nothing here logs or returns any
    2  // part of the file except the lines themselves. pdf-text.ts starts it with workerData
    3  // { pdfBytes: Uint8Array } and receives one WorkerReply.
    4  import { isMainThread, parentPort, workerData } from "node:worker_threads";
    5  import { getDocumentProxy } from "unpdf";
    6  
    7  export type PdfFailure = "unreadable" | "password" | "no-text" | "too-many-pages";
    8  export type WorkerReply = { ok: true; lines: string[] } | { ok: false; reason: PdfFailure };
    9  /** One text item of a page: its text, left edge, baseline and width in points (y grows upwards). */
   10  export type TextPiece = { str: string; x: number; y: number; width: number };
   11  
   12  const MAX_PAGES = 100;
   13  
   14  // FACTORY:BEGIN page-lines
   15  /**
   16   * The text lines of one page. Pieces whose baselines are within 2 points of a line's first piece
   17   * (its highest) form that line. Lines go top to bottom (greatest y first), pieces left to right.
   18   * Blank pieces (str only whitespace) are left out of the output, but mean a space between their
   19   * neighbours. Within a piece, runs of whitespace become one space, and the ends are trimmed.
   20   * Between two neighbours: gap = next.x - (previous.x + previous.width); a gap of 8 points or more
   21   * is a tab; else, a gap over 1 point, or whitespace at the touching ends or a blank piece between
   22   * them, is one space; else nothing. Lines with no text are dropped. Does not change its input.
   23   */
   24  export function pageLines(pieces: TextPiece[]): string[] {
   25    if (pieces.length === 0) return [];
   26  
   27    // Sort by y descending (top first), then x ascending (left first)
   28    const sorted = pieces
   29      .map((p, i) => ({ ...p, _idx: i }))
   30      .sort((a, b) => b.y - a.y || a.x - b.x);
   31  
   32    // Group into lines: first piece in a line is the highest-y piece; others within 2 points
   33    const lines: TextPiece[][] = [];
   34    for (const piece of sorted) {
   35      let placed = false;
   36      for (const line of lines) {
   37        if (Math.abs(piece.y - line[0].y) <= 2) {
   38          line.push(piece);
   39          placed = true;
   40          break;
   41        }
   42      }
   43      if (!placed) {
   44        lines.push([piece]);
   45      }
   46    }
   47  
   48    const result: string[] = [];
   49    for (const line of lines) {
   50      // Sort pieces left to right within the line
   51      line.sort((a, b) => a.x - b.x);
   52  
   53      // Process each piece: trim ends, collapse whitespace runs; keep original for whitespace check
   54      const processed: { str: string; original: string; blank: boolean; x: number; width: number }[] =
   55        line.map((p) => {
   56          const s = p.str.replace(/\s+/g, " ").trim();
   57          return { str: s, original: p.str, blank: s.length === 0, x: p.x, width: p.width };
   58        });
   59  
   60      // Build the line text
   61      const parts: string[] = [];
   62      let hadBlankBetween = false;
   63      let prev: (typeof processed)[number] | null = null;
   64  
   65      for (const cur of processed) {
   66        if (cur.blank) {
   67          hadBlankBetween = true;
   68          continue;
   69        }
   70  
   71        if (prev !== null) {
   72          // Determine separator
   73          const gap = cur.x - (prev.x + prev.width);
   74          let sep = "";
   75          if (gap >= 8) {
   76            sep = "\t";
   77          } else if (gap > 1) {
   78            sep = " ";
   79          } else {
   80            // Check whitespace at touching ends (original strings)
   81            const prevEndsWS = prev.original.length > 0 && /\s$/.test(prev.original);
   82            const curStartsWS = cur.original.length > 0 && /^\s/.test(cur.original);
   83            if (p
```

### Tool read_file

```
{"path":"packages/server/src/labeling.ts"}
```

→

```
    1  // Every change to labels, rules and proposals. All of them run through one queue.
    2  import { randomUUID } from "node:crypto";
    3  import type { LabelTransactionsInput, ProposeRuleInput, SetLabelInput } from "@finapp/shared/agent-inputs";
    4  import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "@finapp/shared/categories";
    5  import { effectiveLabels, ruleEffect } from "@finapp/shared/labels";
    6  import type { Category, Label } from "@finapp/shared/schemas";
    7  import { readLabelSources } from "./overview.ts";
    8  import { enqueue } from "./queue.ts";
    9  import {
   10    CATEGORIES_FILE,
   11    deleteProposal,
   12    LABELS_FILE,
   13    listRuleProposals,
   14    readDataFile,
   15    RULES_FILE,
   16    writeDataFile,
   17    writeProposal,
   18  } from "./storage.ts";
   19  
   20  export const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   21  const RULE_EXISTS = "That rule already exists.";
   22  const NO_TRANSACTION = "That transaction no longer exists.";
   23  export const NO_PROPOSAL = "That suggestion is no longer waiting.";
   24  const NO_RULE = "That rule no longer exists.";
   25  export const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
   26  const BAD_NAME = "A category needs 1 to 40 characters with a letter or number, and can't reuse a built-in name.";
   27  const CATEGORY_EXISTS = "You already have that category.";
   28  const TOO_MANY = "You already have 50 categories, which is the most allowed.";
   29  const WAITING = "waiting for the user's approval";
   30  
   31  /** An expected failure. Nothing has been written when it is thrown. */
   32  export class ChangeError extends Error {
   33    override name = "ChangeError";
   34    readonly status: 400 | 404;
   35  
   36  /** An Error with `message`, and the HTTP status to answer with. */
   37  constructor(status: 400 | 404, message: string) {
   38    super(message);
   39    this.status = status;
   40  }
   41  }
   42  
   43  /**
   44   * Stores the agent's labels, inside enqueue. First: if any item's category is neither in
   45   * CATEGORIES nor in the stored CATEGORIES_FILE, throws ChangeError 400 NO_CATEGORY and writes
   46   * nothing. Then reads readLabelSources(dir). For each item of
   47   * input.labels, in order: an id no transaction has goes to unknownIds; an id whose effective
   48   * label (effectiveLabels) has setBy "user" (the user's own label or a rule) goes to
   49   * keptUserChoice; every other is stored as { category, setBy: "agent" } and counted in
   50   * `labeled`, even if unchanged. If labeled is 0, writes nothing; else writes LABELS_FILE once,
   51   * keeping all other stored labels (build it with Object.fromEntries; use Object.hasOwn for
   52   * lookups). Both lists are in input order. The input was already validated.
   53   */
   54  export function labelTransactions(
   55    dir: string,
   56    input: LabelTransactionsInput,
   57  ): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }> {
   58    return enqueue(async () => {
   59      // First: validate all categories
   60      const customCategories = await readDataFile(dir, CATEGORIES_FILE);
   61      const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
   62  
   63      for (const item of input.labels) {
   64        if (!allCategories.includes(item.category)) {
   65          throw new ChangeError(400, NO_CATEGORY);
   66        }
   67      }
   68  
   69      const sources = await readLabelSources(dir);
   70      const effective = effectiveLabels(sources);
   71      const txIds = new Set(sources.transactions.map((tx) => tx.id));
   72  
   73      const unknownIds: string[] = [];
   74      const keptUserChoice: string[] = [];
   75      let labeled = 0;
   76      const updates: [string, Label][] = [];
   77  
   78      for (const ite
```

## Turn 2 (tool_calls)

### Thinking

Now let me check the test file to understand what behavior is expected:

### Tool read_file

```
{"path":"packages/server/src/pdf-text.test.ts"}
```

→

```
    1  // Spec 017, AC6: PDF text, with the real worker.
    2  import { describe, expect, it } from "vitest";
    3  import { fakePdf, lockedPdf, type Text } from "./fake-pdf.ts";
    4  import { ChangeError } from "./labeling.ts";
    5  import { PDF_LIMITS, readPdfLines } from "./pdf-text.ts";
    6  import { extractLines, failureReason, pageLines, type TextPiece } from "./pdf-worker.ts";
    7  
    8  const NOT_PDF = "That file isn't a PDF the app can read.";
    9  const LOCKED = "That PDF is protected by a password. Save a copy without one, or use CSV.";
   10  const NO_TEXT = "That PDF has no text in it, so it may be a scan. Try CSV.";
   11  const TOO_MANY = "That PDF has more than 100 pages.";
   12  const TOO_SLOW = "Reading that PDF took too long. Try CSV.";
   13  
   14  const piece = (str: string, x: number, y: number, width: number): TextPiece => ({ str, x, y, width });
   15  
   16  async function refused(promise: Promise<unknown>, message: string) {
   17    const error = await promise.then(() => null, (e: unknown) => e);
   18    expect(error).toBeInstanceOf(ChangeError);
   19    expect((error as ChangeError).status).toBe(400);
   20    expect((error as ChangeError).message).toBe(message);
   21  }
   22  
   23  describe("pageLines", () => {
   24    it("orders lines top to bottom and pieces left to right, with tabs and spaces", () => {
   25      const pieces = [
   26        piece("500.00", 200, 700, 30), piece("lower", 10, 600, 20), piece("Shop", 45, 701.5, 25),
   27        piece("01/02", 10, 700, 25), piece("joined", 75, 600, 20), piece("on", 30, 599, 45),
   28      ];
   29      const copy = structuredClone(pieces);
   30      expect(pageLines(pieces)).toEqual(["01/02\tShop\t500.00", "loweronjoined"]);
   31      expect(pieces).toEqual(copy);
   32    });
   33  
   34    it("uses 8 points for a tab, a space for a smaller gap, and handles blank pieces", () => {
   35      expect(pageLines([piece("a", 0, 0, 10), piece("b", 18, 0, 10), piece("c", 35.9, 0, 10), piece("d", 47, 0, 10), piece("e", 57.5, 0, 10)])).toEqual(["a\tb c de"]);
   36      expect(pageLines([piece("a ", 0, 0, 10), piece("b", 10, 0, 10), piece("  ", 20, 0, 0), piece("c", 20, 0, 10), piece("  d\t e  ", 40, 0, 10)])).toEqual(["a b c\td e"]);
   37      expect(pageLines([piece("   ", 0, 50, 10), piece("x", 0, 20, 5), piece("y", 0, 17, 5)])).toEqual(["x", "y"]);
   38      expect(pageLines([])).toEqual([]);
   39    });
   40  });
   41  
   42  describe("failureReason", () => {
   43    it("tells a password from anything else", () => {
   44      expect(failureReason({ name: "PasswordException" })).toBe("password");
   45      expect(failureReason(new Error("secret"))).toBe("unreadable");
   46      expect(failureReason(null)).toBe("unreadable");
   47      expect(failureReason("x")).toBe("unreadable");
   48    });
   49  });
   50  
   51  const statement: Text[] = [
   52    [50, 700, "01/05"], [120, 700, "Payroll (Acme)"], [400, 700, "2,000.00"],
   53    [50, 680, "01/07"], [120, 680, "Corner Grocery"], [400, 680, "45.10"],
   54  ];
   55  
   56  describe("extractLines", () => {
   57    it("replies with lines, or a reason", async () => {
   58      expect(await extractLines(new Uint8Array(fakePdf([statement])))).toEqual({
   59        ok: true, lines: ["01/05\tPayroll (Acme)\t2,000.00", "01/07\tCorner Grocery\t45.10"],
   60      });
   61      expect(await extractLines(new Uint8Array(Buffer.from("%PDF-nonsense")))).toEqual({ ok: false, reason: "unreadable" });
   62    });
   63  });
   64  
   65  describe("readPdfLines", () => {
   66    it("reads every page in order within the spec's limits, without changing the bytes", { timeout: 30_000 }, async () => {
   67      expect(PDF_LIMITS).toEqual({ timeoutMs: 20_000, heapMb: 512 });
   68      const bytes = fakePdf([statement, [[50, 700, "Page two"]]]);
   69      const copy = Buffer.from(bytes);
   70      expect(await readPdfLines(bytes)).toEqual(["01/05\tPayroll (Acme)\t2,00
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the full requirements. Let me implement the `readPdfLines` function:

1. Check if bytes start with "%PDF-". If not, reject with `ChangeError(400, MESSAGES.unreadable)` without starting a worker.
2. If bytes start with "%PDF-", start a new Worker with the specified configuration.
3. Resume stdout and stderr so nothing is printed.
4. Set up a timeout timer.
5. Handle the worker's message (WorkerReply with ok/err).
6. Handle worker errors, especially ERR_WORKER_OUT_OF_MEMORY - reject with TOO_SLOW.
7. Handle other worker errors or exit without message - reject with MESSAGES.unreadable.
8. Always clear the timer and terminate the worker.
9. Settle only once.
10. Never change `bytes`.

Let me write the implementation:

### Tool write_function

```
{"marker":"read-pdf-lines","code":"// FACTORY:BEGIN read-pdf-lines\n/**\n * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file\n * text:\n * - bytes don't start with \"%PDF-\": MESSAGES.unreadable, without starting a worker;\n * - else start new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), { workerData: { pdfBytes:\n *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so\n *   nothing it prints is shown;\n * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];\n * - no message within limits.timeoutMs, or the worker fails with error code\n *   \"ERR_WORKER_OUT_OF_MEMORY\": TOO_SLOW;\n * - any other worker error, or an exit without a message: MESSAGES.unreadable.\n * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.\n */\nexport function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {\n  // Check PDF magic bytes first, without starting a worker\n  if (!bytes.subarray(0, 5).equals(Buffer.from(\"%PDF-\"))) {\n    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));\n  }\n\n  return new Promise<string[]>((resolve, reject) => {\n    const worker = new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), {\n      workerData: { pdfBytes: new Uint8Array(bytes) },\n      env: {},\n      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n      stdout: true,\n      stderr: true,\n    });\n\n    worker.stdout.resume();\n    worker.stderr.resume();\n\n    let settled = false;\n\n    function cleanup(): void {\n      clearTimeout(timer);\n      worker.terminate();\n    }\n\n    function settle(result: string[]): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        resolve(result);\n      }\n    }\n\n    function fail(error: Error): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(error);\n      }\n    }\n\n    // Timeout handling\n    const timer = setTimeout(() => {\n      settle([]); // won't happen since we reject\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, TOO_SLOW));\n      }\n    }, limits.timeoutMs);\n\n    // Message handler\n    worker.on(\"message\", (msg: WorkerReply) => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        if (msg.ok) {\n          resolve(msg.lines);\n        } else {\n          reject(new ChangeError(400, MESSAGES[msg.reason]));\n        }\n      }\n    });\n\n    // Error handler\n    worker.on(\"error\", (error: Error) => {\n      if (error.code === \"ERR_WORKER_OUT_OF_MEMORY\") {\n        fail(new ChangeError(400, TOO_SLOW));\n      } else {\n        fail(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n\n    // Exit handler (no message received)\n    worker.on(\"exit\", () => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n  });\n}\n// FACTORY:END read-pdf-lines"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to write the function without the FACTORY marker lines. Let me correct that:

### Tool write_function

```
{"marker":"read-pdf-lines","code":"/**\n * The text lines of a PDF. Rejects with ChangeError(400, message), the message never holding file\n * text:\n * - bytes don't start with \"%PDF-\": MESSAGES.unreadable, without starting a worker;\n * - else start new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), { workerData: { pdfBytes:\n *   new Uint8Array(bytes) }, env: {}, resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n *   stdout: true, stderr: true }), and call worker.stdout.resume() and worker.stderr.resume() so\n *   nothing it prints is shown;\n * - its message is a WorkerReply: ok gives lines; else MESSAGES[reason];\n * - no message within limits.timeoutMs, or the worker fails with error code\n *   \"ERR_WORKER_OUT_OF_MEMORY\": TOO_SLOW;\n * - any other worker error, or an exit without a message: MESSAGES.unreadable.\n * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.\n */\nexport function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {\n  // Check PDF magic bytes first, without starting a worker\n  if (!bytes.subarray(0, 5).equals(Buffer.from(\"%PDF-\"))) {\n    return Promise.reject(new ChangeError(400, MESSAGES.unreadable));\n  }\n\n  return new Promise<string[]>((resolve, reject) => {\n    const worker = new Worker(new URL(\"./pdf-worker.ts\", import.meta.url), {\n      workerData: { pdfBytes: new Uint8Array(bytes) },\n      env: {},\n      resourceLimits: { maxOldGenerationSizeMb: limits.heapMb },\n      stdout: true,\n      stderr: true,\n    });\n\n    worker.stdout.resume();\n    worker.stderr.resume();\n\n    let settled = false;\n\n    function cleanup(): void {\n      clearTimeout(timer);\n      worker.terminate();\n    }\n\n    function settle(result: string[]): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        resolve(result);\n      }\n    }\n\n    function fail(error: Error): void {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(error);\n      }\n    }\n\n    // Timeout handling\n    const timer = setTimeout(() => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, TOO_SLOW));\n      }\n    }, limits.timeoutMs);\n\n    // Message handler\n    worker.on(\"message\", (msg: WorkerReply) => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        if (msg.ok) {\n          resolve(msg.lines);\n        } else {\n          reject(new ChangeError(400, MESSAGES[msg.reason]));\n        }\n      }\n    });\n\n    // Error handler\n    worker.on(\"error\", (error: Error) => {\n      if (error.code === \"ERR_WORKER_OUT_OF_MEMORY\") {\n        fail(new ChangeError(400, TOO_SLOW));\n      } else {\n        fail(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n\n    // Exit handler (no message received)\n    worker.on(\"exit\", () => {\n      if (!settled) {\n        settled = true;\n        cleanup();\n        reject(new ChangeError(400, MESSAGES.unreadable));\n      }\n    });\n  });\n}"}
```

→

```
OK: wrote 96 lines between the read-pdf-lines markers; all functions written
```

## Stopped: every marker written
