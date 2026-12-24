import { describe, expect, it } from "vitest";
import { formatCents, MAX_PLAN_CENTS, parseDollars } from "./money.ts";

describe("formatCents", () => {
  it.each([
    [123456, "$1,234.56"],
    [-5, "-$0.05"],
    [0, "$0.00"],
    [-0, "$0.00"],
    [5, "$0.05"],
    [50, "$0.50"],
    [100, "$1.00"],
    [99999, "$999.99"],
    [100000, "$1,000.00"],
    [-165000, "-$1,650.00"],
    [100000007, "$1,000,000.07"],
    [Number.MAX_SAFE_INTEGER, "$90,071,992,547,409.91"],
    [-Number.MAX_SAFE_INTEGER, "-$90,071,992,547,409.91"],
  ])("formats %d as %s", (cents, text) => {
    expect(formatCents(cents)).toBe(text);
  });

  it.each([1.5, -0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])("refuses %d", (cents) => {
    expect(() => formatCents(cents)).toThrow(new RangeError("cents must be a whole number"));
  });
});

describe("parseDollars", () => {
  it.each([
    ["450", 45000],
    ["$1,234.5", 123450],
    ["0.01", 1],
    ["  $450.00  ", 45000],
    ["1.5", 150],
    ["1.05", 105],
    ["0.29", 29],
    ["1234567.89", 123456789],
    ["10,000,000", MAX_PLAN_CENTS],
    ["$10000000.00", MAX_PLAN_CENTS],
    ["007", 700],
  ])("reads %j as %d", (text, cents) => {
    expect(parseDollars(text)).toBe(cents);
  });

  it.each([
    "-5", "+5", "-$5", "$-5", "1,23", "12,34", "1,2345", "1234,567", ",100", "100,", "1,,000",
    "1.234", ".5", "5.", "1e3", "0x10", "", "   ", "$", "$$5", "$ 5", "5 0", "1.2.3", "Infinity", "NaN", "abc", "5$",
    "0", "0.00", "10000000.01", "10,000,001", "99999999999999999999", "\uff15",
  ])("refuses %j", (text) => {
    expect(parseDollars(text)).toBeNull();
  });
});
