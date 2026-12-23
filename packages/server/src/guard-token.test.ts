import { describe, expect, it } from "vitest";
import { isAllowedToken } from "./guard.ts";

const TOKEN = "a1".repeat(32);

describe("isAllowedToken", () => {
  it("allows exactly Bearer and the token", () => {
    expect(isAllowedToken(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
  });

  it.each([
    undefined, "", "Bearer", "Bearer ", TOKEN, `bearer ${TOKEN}`, `BEARER ${TOKEN}`, `Basic ${TOKEN}`,
    `Bearer  ${TOKEN}`, ` Bearer ${TOKEN}`, `Bearer ${TOKEN} `, `Bearer ${TOKEN}\n`, `Bearer ${TOKEN}x`,
    `Bearer ${TOKEN.slice(0, -1)}`, `Bearer ${TOKEN.toUpperCase()}`, `Bearer ${"b".repeat(64)}`,
    `Bearer ${TOKEN}, Bearer ${TOKEN}`, `Token ${TOKEN}`, "Bearer é".repeat(100),
  ])("refuses %j", (header) => {
    expect(isAllowedToken(header, TOKEN)).toBe(false);
  });

  it("allows nothing when the token is empty", () => {
    for (const header of [undefined, "", "Bearer", "Bearer "]) expect(isAllowedToken(header, "")).toBe(false);
  });
});
