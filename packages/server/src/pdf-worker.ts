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
  if (pieces.length === 0) return [];

  // Sort by y descending (top first), then x ascending (left first)
  const sorted = pieces
    .map((p, i) => ({ ...p, _idx: i }))
    .sort((a, b) => b.y - a.y || a.x - b.x);

  // Group into lines: first piece in a line is the highest-y piece; others within 2 points
  const lines: TextPiece[][] = [];
  for (const piece of sorted) {
    let placed = false;
    for (const line of lines) {
      if (Math.abs(piece.y - line[0]!.y) <= 2) {
        line.push(piece);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lines.push([piece]);
    }
  }

  const result: string[] = [];
  for (const line of lines) {
    // Sort pieces left to right within the line
    line.sort((a, b) => a.x - b.x);

    // Process each piece: trim ends, collapse whitespace runs; keep original for whitespace check
    const processed: { str: string; original: string; blank: boolean; x: number; width: number }[] =
      line.map((p) => {
        const s = p.str.replace(/\s+/g, " ").trim();
        return { str: s, original: p.str, blank: s.length === 0, x: p.x, width: p.width };
      });

    // Build the line text
    const parts: string[] = [];
    let hadBlankBetween = false;
    let prev: (typeof processed)[number] | null = null;

    for (const cur of processed) {
      if (cur.blank) {
        hadBlankBetween = true;
        continue;
      }

      if (prev !== null) {
        // Determine separator
        const gap = cur.x - (prev.x + prev.width);
        let sep = "";
        if (gap >= 8) {
          sep = "\t";
        } else if (gap > 1) {
          sep = " ";
        } else {
          // Check whitespace at touching ends (original strings)
          const prevEndsWS = prev.original.length > 0 && /\s$/.test(prev.original);
          const curStartsWS = cur.original.length > 0 && /^\s/.test(cur.original);
          if (prevEndsWS || curStartsWS) {
            sep = " ";
          } else if (hadBlankBetween) {
            sep = " ";
          }
        }
        parts.push(sep + cur.str);
      } else {
        parts.push(cur.str);
      }

      prev = cur;
      hadBlankBetween = false;
    }

    const lineStr = parts.join("");
    if (lineStr.length > 0) {
      result.push(lineStr);
    }
  }

  return result;
}
// FACTORY:END page-lines

// FACTORY:BEGIN failure-reason
/**
 * "password" if `error` is an object whose name is "PasswordException", else "unreadable".
 */
export function failureReason(error: unknown): "password" | "unreadable" {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: string }).name === "PasswordException"
  ) {
    return "password";
  }
  return "unreadable";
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
  try {
    const doc = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });

    if (doc.numPages > MAX_PAGES) {
      return { ok: false, reason: "too-many-pages" };
    }

    const allLines: string[] = [];

    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();

      const pieces: TextPiece[] = [];
      for (const item of items) {
        if ("str" in item) {
          const transform = item.transform as number[];
          pieces.push({
            str: item.str,
            x: transform[4]!,
            y: transform[5]!,
            width: item.width,
          });
        }
      }

      const lines = pageLines(pieces);
      allLines.push(...lines);
    }

    if (allLines.length === 0) {
      return { ok: false, reason: "no-text" };
    }

    return { ok: true, lines: allLines };
  } catch (error) {
    return { ok: false, reason: failureReason(error) };
  }
}
// FACTORY:END extract-lines

if (!isMainThread && parentPort && workerData?.pdfBytes instanceof Uint8Array) {
  const port = parentPort;
  void extractLines(workerData.pdfBytes).then((reply) => port.postMessage(reply));
}
