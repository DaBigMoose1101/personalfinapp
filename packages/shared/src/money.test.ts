import { describe, expect, it } from "vitest";
import { formatCents } from "./money.ts";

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
