// Runs in a worker thread: turns a PDF's bytes into text lines. Nothing here logs or returns any
// part of the file except the lines themselves. pdf-text.ts starts it with workerData
// { pdfBytes: Uint8Array } and receives one WorkerReply.
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { getDocumentProxy } from "unpdf";

export type PdfFailure = "unreadable" | "password" | "no-text" | "too-many-pages";
export type WorkerReply = { ok: true; lines: string[] } | { ok: false; reason: PdfFailure };
/** One text item of a page: its text, left edge, baseline and width in points (y grows upwards). */
export type TextPiece = { str: string; x: number; y: number; width: number };

const MAX_PAGES = 100;

// FACTORY:BEGIN page-lines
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
// FACTORY:END page-lines

// FACTORY:BEGIN failure-reason
/**
 * "password" if `error` is an object whose name is "PasswordException", else "unreadable".
 */
export function failureReason(error: unknown): "password" | "unreadable" {
  throw new Error("not implemented");
}
// FACTORY:END failure-reason

// FACTORY:BEGIN extract-lines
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
// FACTORY:END extract-lines

if (!isMainThread && parentPort && workerData?.pdfBytes instanceof Uint8Array) {
  const port = parentPort;
  void extractLines(workerData.pdfBytes).then((reply) => port.postMessage(reply));
}
