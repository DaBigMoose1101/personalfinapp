import { describe, expect, it } from "vitest";
import { pageAt, PAGES } from "./pages.ts";

describe("pages", () => {
  it("are Home, Analysis and Account at their addresses, in that order", () => {
    expect(PAGES).toEqual([
      { id: "home", path: "/", label: "Home" },
      { id: "analysis", path: "/analysis", label: "Analysis" },
      { id: "account", path: "/account", label: "Account" },
    ]);
    expect(PAGES.map((p) => pageAt(p.path))).toEqual(["home", "analysis", "account"]);
  });

  it.each([
    "", "/analysis/", "/account/", "/Analysis", "/ACCOUNT", "/analysis/x", "/nope", "analysis", "//analysis",
    "/analysis?x=1", "/analysis#a", "/%61nalysis", "/constructor", "/__proto__",
  ])("is home for %j", (pathname) => {
    expect(pageAt(pathname)).toBe("home");
  });
});
