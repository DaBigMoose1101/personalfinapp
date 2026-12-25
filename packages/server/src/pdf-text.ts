// Turns an uploaded PDF into text lines, in a worker thread with limits on time and memory. The
// limits are not a security sandbox. The heap limit does not cover the buffers PDF.js inflates
// streams into, so the main thread also watches the process's memory.
import { Worker } from "node:worker_threads";
import { ChangeError } from "./labeling.ts";
import type { PdfFailure, WorkerReply } from "./pdf-worker.ts";

/** rssMb: how much the whole process's memory may grow while one PDF is read. */
export type PdfLimits = { timeoutMs: number; heapMb: number; rssMb: number };
export const PDF_LIMITS: PdfLimits = { timeoutMs: 20_000, heapMb: 512, rssMb: 1024 };

const TOO_SLOW = "Reading that PDF took too long. Try CSV.";
const MESSAGES: Record<PdfFailure, string> = {
  unreadable: "That file isn't a PDF the app can read.",
  password: "That PDF is protected by a password. Save a copy without one, or use CSV.",
  "no-text": "That PDF has no text in it, so it may be a scan. Try CSV.",
  "too-many-pages": "That PDF has more than 100 pages.",
};

// FACTORY:BEGIN read-pdf-lines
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
// FACTORY:END read-pdf-lines
