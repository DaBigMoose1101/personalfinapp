import { describe, expect, it } from "vitest";
import { cleanBankText } from "./bank-text.ts";

describe("cleanBankText", () => {
  it("leaves ordinary text alone", () => {
    expect(cleanBankText("Café Niño #12 - $5")).toBe("Café Niño #12 - $5");
    expect(cleanBankText("")).toBe("");
  });

  it.each([
    ["newlines", "A\r\nB\nC"],
    ["tabs and controls", "A\t\u0000B\u0007\u009fC"],
    ["zero-width and bidi characters", "A\u200bB\u202eC"],
    ["line and paragraph separators", "A\u2028B\u2029C"],
    ["a lone surrogate", "A\ud800B\udc00C"],
    ["runs of spaces", "  A \u00a0  B    C  "],
  ])("turns %s into single spaces and trims", (_name, text) => {
    expect(cleanBankText(text)).toBe("A B C");
  });

  it("keeps characters outside the basic plane", () => {
    expect(cleanBankText("Tea \u{1f375} house")).toBe("Tea \u{1f375} house");
  });

  it.each([
    ["1234567", "1234567"],
    ["12345678", "[number]"],
    ["1234567890123456", "[number]"],
    ["1234 5678 9012 3456", "[number]"],
    ["1234-5678-9012-3456", "[number]"],
    ["CARD 0412 PURCHASE", "CARD 0412 PURCHASE"],
    ["REF12345678X", "REF[number]X"],
    ["ACH 123456789 AND 9876-5432", "ACH [number] AND [number]"],
    ["1234  5678", "[number]"],
    ["1234\n5678", "[number]"],
  ])("masks 8 or more digits: %s", (text, expected) => {
    expect(cleanBankText(text)).toBe(expected);
  });

  it("masks digits split by zero-width characters", () => {
    // Each hidden character becomes one space, which the number pattern allows.
    expect(cleanBankText("ID 1234\u200b5678\u200d9012")).toBe("ID [number]");
    expect(cleanBankText("1\u200b2\u200b3\u200b4\u200b5\u200b6\u200b7\u200b8")).toBe("[number]");
  });

  it("keeps 120 code points and cuts 121 to 117 and ...", () => {
    expect(cleanBankText("a".repeat(120))).toBe("a".repeat(120));
    expect(cleanBankText("a".repeat(121))).toBe("a".repeat(117) + "...");
    expect(cleanBankText("\u{1f375}".repeat(120))).toBe("\u{1f375}".repeat(120));
    expect(cleanBankText("\u{1f375}".repeat(121))).toBe("\u{1f375}".repeat(117) + "...");
  });

  it("never hands back uncleaned text, even for input too large to process", () => {
    let result = "";
    try {
      result = cleanBankText("1".repeat(20_000_000));
    } catch {
      // Failing is allowed; returning the digits is not.
    }
    expect(/\d{8}/.test(result)).toBe(false);
  });

  it("masks before cutting", () => {
    const text = "a".repeat(111) + " 1234567890123456";
    expect(cleanBankText(text)).toBe("a".repeat(111) + " [number]");
    expect(cleanBankText("a".repeat(115) + " 1234567890123456")).not.toMatch(/\d/);
  });
});
