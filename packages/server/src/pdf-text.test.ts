// Spec 017, AC6: PDF text, with the real worker.
import { describe, expect, it } from "vitest";
import { fakePdf, inflatingPdf, lockedPdf, type Text } from "./fake-pdf.ts";
import { ChangeError } from "./labeling.ts";
import { PDF_LIMITS, readPdfLines } from "./pdf-text.ts";
import { extractLines, failureReason, pageLines, type TextPiece } from "./pdf-worker.ts";

const NOT_PDF = "That file isn't a PDF the app can read.";
const LOCKED = "That PDF is protected by a password. Save a copy without one, or use CSV.";
const NO_TEXT = "That PDF has no text in it, so it may be a scan. Try CSV.";
const TOO_MANY = "That PDF has more than 100 pages.";
const TOO_SLOW = "Reading that PDF took too long. Try CSV.";

const piece = (str: string, x: number, y: number, width: number): TextPiece => ({ str, x, y, width });

async function refused(promise: Promise<unknown>, message: string) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect((error as ChangeError).status).toBe(400);
  expect((error as ChangeError).message).toBe(message);
}

describe("pageLines", () => {
  it("orders lines top to bottom and pieces left to right, with tabs and spaces", () => {
    const pieces = [
      piece("500.00", 200, 700, 30), piece("lower", 10, 600, 20), piece("Shop", 45, 701.5, 25),
      piece("01/02", 10, 700, 25), piece("joined", 75, 600, 20), piece("on", 30, 599, 45),
    ];
    const copy = structuredClone(pieces);
    expect(pageLines(pieces)).toEqual(["01/02\tShop\t500.00", "loweronjoined"]);
    expect(pieces).toEqual(copy);
  });

  it("uses 8 points for a tab, a space for a smaller gap, and handles blank pieces", () => {
    expect(pageLines([piece("a", 0, 0, 10), piece("b", 18, 0, 10), piece("c", 35.9, 0, 10), piece("d", 47, 0, 10), piece("e", 57.5, 0, 10)])).toEqual(["a\tb c de"]);
    expect(pageLines([piece("a ", 0, 0, 10), piece("b", 10, 0, 10), piece("  ", 20, 0, 0), piece("c", 20, 0, 10), piece("  d\t e  ", 40, 0, 10)])).toEqual(["a b c\td e"]);
    expect(pageLines([piece("   ", 0, 50, 10), piece("x", 0, 20, 5), piece("y", 0, 17, 5)])).toEqual(["x", "y"]);
    expect(pageLines([])).toEqual([]);
  });
});

describe("failureReason", () => {
  it("tells a password from anything else", () => {
    expect(failureReason({ name: "PasswordException" })).toBe("password");
    expect(failureReason(new Error("secret"))).toBe("unreadable");
    expect(failureReason(null)).toBe("unreadable");
    expect(failureReason("x")).toBe("unreadable");
  });
});

const statement: Text[] = [
  [50, 700, "01/05"], [120, 700, "Payroll (Acme)"], [400, 700, "2,000.00"],
  [50, 680, "01/07"], [120, 680, "Corner Grocery"], [400, 680, "45.10"],
];

describe("extractLines", () => {
  it("replies with lines, or a reason", async () => {
    expect(await extractLines(new Uint8Array(fakePdf([statement])))).toEqual({
      ok: true, lines: ["01/05\tPayroll (Acme)\t2,000.00", "01/07\tCorner Grocery\t45.10"],
    });
    expect(await extractLines(new Uint8Array(Buffer.from("%PDF-nonsense")))).toEqual({ ok: false, reason: "unreadable" });
  });
});

describe("readPdfLines", () => {
  it("reads every page in order within the spec's limits, without changing the bytes", { timeout: 30_000 }, async () => {
    expect(PDF_LIMITS).toEqual({ timeoutMs: 20_000, heapMb: 512, rssMb: 1024 });
    const bytes = fakePdf([statement, [[50, 700, "Page two"]]]);
    const copy = Buffer.from(bytes);
    expect(await readPdfLines(bytes)).toEqual(["01/05\tPayroll (Acme)\t2,000.00", "01/07\tCorner Grocery\t45.10", "Page two"]);
    expect(bytes.equals(copy)).toBe(true);
    expect(await readPdfLines(bytes, PDF_LIMITS)).toHaveLength(3);
  });

  it("refuses what is not a PDF, is damaged, locked, textless or too long", { timeout: 60_000 }, async () => {
    await refused(readPdfLines(Buffer.from("Date,Amount\n")), NOT_PDF);
    await refused(readPdfLines(Buffer.alloc(0)), NOT_PDF);
    await refused(readPdfLines(Buffer.concat([Buffer.from("x"), fakePdf([statement])])), NOT_PDF);
    await refused(readPdfLines(Buffer.from("%PDF-1.4\nSECRET-CONTENT")), NOT_PDF);
    await refused(readPdfLines(lockedPdf()), LOCKED);
    await refused(readPdfLines(fakePdf([[]])), NO_TEXT);
    await refused(readPdfLines(fakePdf(Array.from({ length: 101 }, (): Text[] => [[50, 700, "x"]]))), TOO_MANY);
    expect(await readPdfLines(fakePdf(Array.from({ length: 100 }, (): Text[] => [[50, 700, "x"]])))).toHaveLength(100);
  });

  it("stops a small file that inflates into too much memory", { timeout: 60_000 }, async () => {
    const bytes = inflatingPdf(600);
    expect(bytes.length).toBeLessThan(2 * 1024 * 1024);
    await refused(readPdfLines(bytes, { timeoutMs: 40_000, heapMb: 512, rssMb: 200 }), TOO_SLOW);
  });

  it("stops after the time limit or the memory limit", { timeout: 30_000 }, async () => {
    await refused(readPdfLines(fakePdf([statement]), { timeoutMs: 1, heapMb: 512, rssMb: 1024 }), TOO_SLOW);
    await refused(readPdfLines(fakePdf([statement]), { timeoutMs: 20_000, heapMb: 4, rssMb: 1024 }), TOO_SLOW);
  });
});
