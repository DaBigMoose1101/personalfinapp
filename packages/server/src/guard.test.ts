import { describe, expect, it } from "vitest";
import { isAllowedHost, isAllowedOrigin } from "./guard.ts";

describe("isAllowedHost", () => {
  it.each(["127.0.0.1:4827", "localhost:4827", "LocalHost:4827", "LOCALHOST:4827"])(
    "allows %s",
    (host) => {
      expect(isAllowedHost(host, 4827)).toBe(true);
    },
  );

  it("uses the port it is given", () => {
    expect(isAllowedHost("localhost:5000", 5000)).toBe(true);
    expect(isAllowedHost("localhost:4827", 5000)).toBe(false);
  });

  it.each([
    undefined, "", "127.0.0.1", "localhost", "localhost:", ":4827", "localhost:4828",
    "localhost:48270", "localhost:04827", "localhost:4827.evil.com", "localhost.evil.com:4827",
    "evil.com:4827", "evillocalhost:4827", "localhost.:4827", "user@localhost:4827",
    "localhost:4827 ", " localhost:4827", "localhost:4827/", "localhost:4827,evil.com",
    "127.0.0.2:4827", "0.0.0.0:4827", "[::1]:4827", "127a0b0c1:4827", "127.1:4827",
  ])("refuses %j", (host) => {
    expect(isAllowedHost(host, 4827)).toBe(false);
  });
});

describe("isAllowedOrigin", () => {
  it.each([undefined, "http://127.0.0.1:4827", "http://localhost:4827"])("allows %j", (origin) => {
    expect(isAllowedOrigin(origin, 4827)).toBe(true);
  });

  it("uses the port it is given", () => {
    expect(isAllowedOrigin("http://localhost:5000", 5000)).toBe(true);
    expect(isAllowedOrigin("http://localhost:4827", 5000)).toBe(false);
  });

  it.each([
    "null", "", "https://127.0.0.1:4827", "https://localhost:4827", "http://localhost",
    "http://localhost:4828", "http://localhost:4827/", "http://localhost:4827.evil.com",
    "http://localhost.evil.com:4827", "http://evil.com", "http://evil.com:4827",
    "http://LOCALHOST:4827", "localhost:4827", "http://user@localhost:4827",
    "http://localhost:4827, http://evil.com", " http://localhost:4827", "http://[::1]:4827",
  ])("refuses %j", (origin) => {
    expect(isAllowedOrigin(origin, 4827)).toBe(false);
  });
});
