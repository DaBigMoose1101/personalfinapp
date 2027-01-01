import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { contentTypeFor, resolveStaticPath } from "./static.ts";

// Does not exist on disk: resolveStaticPath must be pure.
const ROOT = join(sep, "nowhere", "dist");

describe("resolveStaticPath", () => {
  it.each([
    ["/", "index.html"],
    ["/index.html", "index.html"],
    ["/assets/app-1a2b.js", "assets/app-1a2b.js"],
    ["/a%20b.css", "a b.css"],
    ["/%61pp.js", "app.js"],
    ["/a..b.js", "a..b.js"],
  ])("maps %s to %s", (urlPath, file) => {
    expect(resolveStaticPath(ROOT, urlPath)).toBe(join(ROOT, file));
  });

  it("decodes only once", () => {
    expect(resolveStaticPath(ROOT, "/%252e%252e/x")).toBe(join(ROOT, "%2e%2e", "x"));
  });

  it.each([
    "", "index.html", "%2e%2e/package.json", "/../package.json", "/%2e%2e/package.json",
    "/%2E%2E/package.json", "/..%2fpackage.json", "/assets/../index.html", "/assets/..",
    "/assets/%2e%2e%2f%2e%2e%2fpackage.json", "/..", "/.", "/./index.html", "/.env",
    "/%2eenv", "/assets/.hidden", "/.git/config", "/%00", "/index.html%00.png", "/a\0b",
    "/%zz", "/%", "/%e0%a4%a", "/%c0%ae%c0%ae/x", "/\\..\\package.json",
    "/..%5cpackage.json", "/a%5Cb",
  ])("returns null for %j", (urlPath) => {
    expect(resolveStaticPath(ROOT, urlPath)).toBeNull();
  });

  it.each(["//etc/passwd", "/%2fetc/passwd", "///etc/passwd"])(
    "never leaves the root for %s",
    (urlPath) => {
      const result = resolveStaticPath(ROOT, urlPath);
      expect(result === null || result.startsWith(ROOT + sep)).toBe(true);
    },
  );
});

describe("contentTypeFor", () => {
  it.each([
    ["index.html", "text/html; charset=utf-8"],
    ["a.css", "text/css; charset=utf-8"],
    ["a.js", "text/javascript; charset=utf-8"],
    ["a.svg", "image/svg+xml"],
    ["a.png", "image/png"],
    ["favicon.ico", "image/x-icon"],
    ["a.woff2", "font/woff2"],
    ["/x/y.HTML", "text/html; charset=utf-8"],
    ["A.Js", "text/javascript; charset=utf-8"],
    ["a.min.css", "text/css; charset=utf-8"],
    ["a.json", "application/octet-stream"],
    ["a.woff", "application/octet-stream"],
    ["noextension", "application/octet-stream"],
    ["/x.html/file", "application/octet-stream"],
    ["a.constructor", "application/octet-stream"],
    ["a.__proto__", "application/octet-stream"],
  ])("gives %s the type %s", (file, type) => {
    expect(contentTypeFor(file)).toBe(type);
  });
});

describe("resolveStaticPath: page addresses", () => {
  const INDEX = join(ROOT, "index.html");

  it.each(["/", "/analysis", "/account", "/%61nalysis", "/%61%63count"])("maps %s to index.html", (urlPath) => {
    expect(resolveStaticPath(ROOT, urlPath)).toBe(INDEX);
  });

  it.each([
    ["/analysis/", "analysis"],
    ["/account/", "account"],
    ["/Analysis", "Analysis"],
    ["/analysis/x", "analysis/x"],
    ["/nope", "nope"],
    ["/analysis%2F", "analysis"],
    ["/%2561nalysis", "%61nalysis"],
    ["//analysis", "analysis"],
  ])("does not treat %s as a page", (urlPath, file) => {
    expect(resolveStaticPath(ROOT, urlPath)).toBe(join(ROOT, file));
  });

  it.each([
    "analysis", "/analysis%00", "/analysis\\", "/analysis%5c", "/x/../analysis", "/%2e%2e/account", "/./account", "/account/..",
    "/account%zz",
  ])("still returns null for %j", (urlPath) => {
    expect(resolveStaticPath(ROOT, urlPath)).toBeNull();
  });
});
