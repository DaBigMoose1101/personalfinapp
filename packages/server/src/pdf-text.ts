// Turns an uploaded PDF into text lines, in a worker thread with limits on time and memory. The
// limits are not a security sandbox.
import { Worker } from "node:worker_threads";
import { ChangeError } from "./labeling.ts";
import type { PdfFailure, WorkerReply } from "./pdf-worker.ts";

export type PdfLimits = { timeoutMs: number; heapMb: number };
export const PDF_LIMITS: PdfLimits = { timeoutMs: 20_000, heapMb: 512 };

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
 * - any other worker error, or an exit without a message: MESSAGES.unreadable.
 * Settles once; always clears the timer and terminates the worker. `bytes` is not changed.
 */
export function readPdfLines(bytes: Buffer, limits: PdfLimits = PDF_LIMITS): Promise<string[]> {
  throw new Error("not implemented");
}
// FACTORY:END read-pdf-lines
