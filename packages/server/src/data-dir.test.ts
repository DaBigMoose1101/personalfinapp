import { describe, expect, it } from "vitest";
import { resolveDataDir } from "./config.ts";

const MESSAGE = "FINAPP_DATA_DIR must be an absolute path";

describe("resolveDataDir", () => {
  it.each([undefined, ""])("uses the default for %j", (value) => {
    expect(resolveDataDir(value, "/home/u")).toBe("/home/u/.local/share/personalfinapp");
  });

  it.each([
    ["/srv/money", "/srv/money"],
    ["/srv/money/", "/srv/money"],
    ["/srv/a/../money/./x", "/srv/money/x"],
  ])("normalizes %s", (value, expected) => {
    expect(resolveDataDir(value, "/home/u")).toBe(expected);
  });

  it.each(["data", "./data", "../data", "~", "~/x", " /x", " "])("rejects %j", (value) => {
    let caught: unknown;
    try {
      resolveDataDir(value, "/home/u");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RangeError);
    expect((caught as RangeError).message).toBe(MESSAGE);
  });
});
