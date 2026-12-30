import { describe, expect, it } from "vitest";
import { cleanEmailLine, cleanEmailText, maskEmailNumbers, maskLinks, normalizeEmailSpace } from "./email-text.ts";

describe("normalizeEmailSpace", () => {
  it("turns line ends into \\n and other control and format characters into spaces", () => {
    expect(normalizeEmailSpace("a\r\nb\rc")).toBe("a\nb\nc");
    expect(normalizeEmailSpace("a\u0000b\u200bc\u202ed\u2028e\u2029f\ud800g\th")).toBe("a b c d e f g h");
  });
  it("collapses spaces, trims lines and keeps at most one blank line", () => {
    expect(normalizeEmailSpace("  a \u00a0  b  \n   c   \n\n\n\n d \n \n \ne  ")).toBe("a b\nc\n\nd\n\ne");
    expect(normalizeEmailSpace("")).toBe("");
  });
});

describe("maskLinks", () => {
  it.each([
    ["Total $12.00<https://a.co/x>", "Total $12.00<[link]>"],
    ["see https://a.co/reset?token=SECRET now", "see [link] now"],
    ["see:HTTP://A.CO/x", "see:[link]"],
    ["1https://a.co/x", "[link]"],
    ["ftp://h/x imap://u:p@h", "[link] [link]"],
    ["go to www.shop.example today", "go to [link] today"],
    ["(mailto:me@x.example)", "([link]"],
    ["call tel:+15551234567", "call [link]"],
    ["open shop.example/orders/1", "open [link]"],
    ["a.co?t=1 b.co#frag c.co:8080/x", "[link] [link] [link]"],
    ["visit:sub.shop.co.uk/x", "visit:[link]"],
    ["über.example/pfad", "[link]"],
    ['href="https://a.co/x" done', 'href="[link]" done'],
  ])("masks %j", (input, output) => {
    expect(maskLinks(input)).toBe(output);
  });
  it.each([
    "Amazon.com", "Order from Amazon.com.", "and/or", "$12.00/month", "1.5/2", "Tel: 555", "Hotel:Ritz",
    "me@shop.example", "www.", "a # b", "v1.2#3", "e.g. this",
  ])("leaves %j", (input) => {
    expect(maskLinks(input)).toBe(input);
  });
  it("runs in linear time on hostile text", () => {
    const size = 512 * 1024;
    const started = performance.now();
    for (const input of ["a".repeat(size), "a.".repeat(size / 2), "a".repeat(size) + "/", ".".repeat(size) + "/", ":/".repeat(size / 2), "www".repeat(size / 3)]) {
      maskLinks(input);
    }
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("maskEmailNumbers", () => {
  it.each([
    ["Order 12345678", "Order [number]"],
    ["card 4111 1111 1111 1111 ok", "card [number] ok"],
    ["ref 1234-5678.", "ref [number]."],
    ["١٢٣٤٥٦٧٨", "[number]"],
    ["2026 12 30", "[number]"],
    ["12-30-2026-99", "[number]"],
    ["2026-13-30", "[number]"],
    ["12345678 2026-12-30", "[number] 2026-12-30"],
  ])("masks %j", (input, output) => {
    expect(maskEmailNumbers(input)).toBe(output);
  });
  it.each([
    "1234567", "$12.00", "2026-12-30", "12-30-2026", "2026-12-30 14:05", "12-30-2026 14:05",
    "from 2026-12-01 2026-12-30", "1234 2026-12-30",
  ])("keeps %j", (input) => {
    expect(maskEmailNumbers(input)).toBe(input);
  });
});

describe("cleanEmailText", () => {
  it("applies the steps in order", () => {
    expect(cleanEmailText("Hi\r\n\r\n\r\n\r\nPay  at https://a.co/12345678 for 87654321\u0007", 100)).toEqual({
      text: "Hi\n\nPay at [link] for [number]",
      truncated: false,
    });
  });
  it("cuts by code point and says so only when something went", () => {
    expect(cleanEmailText("😀😀😀", 2)).toEqual({ text: "😀😀", truncated: true });
    expect(cleanEmailText("😀😀", 2)).toEqual({ text: "😀😀", truncated: false });
    expect(cleanEmailText("ab   ", 2)).toEqual({ text: "ab", truncated: false });
  });
  it("cleans before cutting, so a cut never exposes digits or links", () => {
    expect(cleanEmailText("123456789", 5)).toEqual({ text: "[numb", truncated: true });
  });
  it("handles 512 KiB of text in under 2 seconds", () => {
    const size = 512 * 1024;
    const started = performance.now();
    for (const input of ["1".repeat(size), "1 ".repeat(size / 2), " \n".repeat(size / 2), "a".repeat(size), "\n".repeat(size) + "x", "12-30-2026 ".repeat(size / 11)]) {
      cleanEmailText(input, 20_000);
    }
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("cleanEmailLine", () => {
  it("is one cleaned line of at most 200 code points", () => {
    expect(cleanEmailLine("a\r\n\r\n\r\nb\nc 12345678 http://x.y/z")).toBe("a b c [number] [link]");
    expect(Array.from(cleanEmailLine("é".repeat(500)))).toHaveLength(200);
  });
});
