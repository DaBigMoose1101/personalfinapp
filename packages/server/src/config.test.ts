import { describe, expect, it } from "vitest";
import { parseLookupUrl, parsePort } from "./config.ts";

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

describe("parseLookupUrl", () => {
  it("is off when unset or empty", () => {
    expect(parseLookupUrl(undefined)).toBeUndefined();
    expect(parseLookupUrl("")).toBeUndefined();
  });

  it.each([
    "https://search.example/search", "http://127.0.0.1:8888/search", "http://localhost:8888/", "http://[::1]:8888/",
  ])("accepts %s", (value) => {
    expect(parseLookupUrl(value)?.href).toBe(value);
  });

  it.each([
    "http://search.example/", "http://127.0.0.1.evil.example/", "http://localhost.evil.example/", "ftp://localhost/",
    "file:///etc/passwd", "https://user:SECRETMARKER@search.example/", "https://user@search.example/", "search.example",
    " ",
  ])("refuses %j without repeating it", (value) => {
    expect(() => parseLookupUrl(value)).toThrow(new RangeError(
      "FINAPP_LOOKUP_URL must be an https address (http only on this computer), without a user name or password",
    ));
  });
});
