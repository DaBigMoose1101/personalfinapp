import { describe, expect, it } from "vitest";
import { parsePort, parseDataSet } from "./config.ts";

const MESSAGE = "FINAPP_PORT must be a whole number from 1024 to 65535";

describe("parsePort", () => {
  it("uses the default when unset or empty", () => {
    expect(parsePort(undefined)).toBe(4827);
    expect(parsePort("")).toBe(4827);
  });

  it.each([
    ["1024", 1024],
    ["4827", 4827],
    ["5000", 5000],
    ["65535", 65535],
  ])("accepts %s", (value, port) => {
    expect(parsePort(value)).toBe(port);
  });

  it.each([
    "80", "0", "1023", "65536", "99999999999999999999", "4827x", "x4827", " 4827", "4827 ",
    "4827\n", " ", "-1", "+4827", "1e4", "0x1000", "4827.0", "4,827", "４８２７", "٤٨٢٧", "NaN", "Infinity",
  ])("rejects %j", (value) => {
    let caught: unknown;
    try {
      parsePort(value);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RangeError);
    expect((caught as RangeError).message).toBe(MESSAGE);
  });
});

describe("parseDataSet", () => {
  it.each([[undefined, "sample"], ["", "sample"], ["sample", "sample"], ["sandbox", "sandbox"]])("%j is %s", (value, set) => {
    expect(parseDataSet(value)).toBe(set);
  });

  it.each(["Production", " production", "../x", "Sandbox", " sandbox", "sandbox\n", "../x", "constructor"])("refuses %j", (value) => {
    expect(() => parseDataSet(value)).toThrow(new RangeError("FINAPP_DATA_SET must be sample, sandbox or production"));
  });
});
