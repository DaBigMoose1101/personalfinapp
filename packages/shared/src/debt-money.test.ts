// AC5: typed amounts that may be zero, and typed rates.
import { describe, expect, it } from "vitest";
import { parseDollarsOrZero, parsePercent } from "./money.ts";

describe("parseDollarsOrZero", () => {
  it.each([
    ["0", 0], ["$0.00", 0], [" 0.0 ", 0], ["$000", 0], ["450", 45000], ["$1,234.5", 123450], ["0.01", 1],
  ])("reads %j", (text, cents) => {
    expect(Object.is(parseDollarsOrZero(text), cents)).toBe(true);
  });

  it.each(["", "$", "-0", "-1", "+0", "0.000", ".0", "0.", "0,000", "1e3", "0 0", "$ 0", "10000000.01", "abc"])("refuses %j", (text) => {
    expect(parseDollarsOrZero(text)).toBeNull();
  });
});

describe("parsePercent", () => {
  it.each([
    ["22.99", 22.99], ["22.99%", 22.99], ["0", 0], [" 6.9 ", 6.9], ["100", 100], ["100.000%", 100], ["005.125", 5.125],
  ])("reads %j", (text, value) => {
    expect(parsePercent(text)).toBe(value);
  });

  it.each(["", "%", "-1", ".5", "5.", "1e1", "5 %", "100.1", "101", "1000", "1.2345", "5%%", "0x10", "Infinity", "NaN", "\u0665", "1,5"])(
    "refuses %j",
    (text) => {
      expect(parsePercent(text)).toBeNull();
    },
  );
});
