# implement static

target: packages/server/src/static.ts
markers: resolve-static-path

## Turn 1 (tool_calls)

### Thinking

Let me understand the task:

1. I need to modify the `resolveStaticPath` function in `packages/server/src/static.ts`
2. The function currently maps "/" to "index.html"
3. I need to extend this so that any path that exactly matches one of the PAGES paths ('/', '/analysis', '/account') maps to "index.html"
4. I must keep all the existing security checks in order
5. The function should be pure (never touch the disk)

Let me first read the target file to see the current implementation and imports.

### Tool read_file

```
{"path":"packages/server/src/static.ts"}
```

→

```
    1  import { PAGES } from "@finapp/shared/pages";
    2  import { extname, resolve, sep } from "node:path";
    3  
    4  // FACTORY:BEGIN resolve-static-path
    5  /**
    6   * Maps a URL path (no query string) to a file path under `root`, an absolute folder.
    7   * Pure: never touches the disk. Percent-decodes `urlPath` exactly once. A decoded path exactly
    8   * equal to the `path` of one of PAGES ("/", "/analysis", "/account") maps to <root>/index.html;
    9   * other paths map to the file of the same name under `root` (so "/analysis/", "/Analysis",
   10   * "/analysis/x" and "/nope" are ordinary file names).
   11   * Returns null (never throws) if decoding fails, or if the decoded path does not start
   12   * with "/", contains a NUL character or a backslash, has any "/"-separated segment
   13   * starting with ".", or would resolve outside `root`. These checks come before the page mapping.
   14   */
   15  export function resolveStaticPath(root: string, urlPath: string): string | null {
   16    throw new Error("not implemented");
   17  }
   18  // FACTORY:END resolve-static-path
   19  
   20  /**
   21   * Returns the Content-Type for a file, chosen by its extension, ignoring letter case:
   22   * .html "text/html; charset=utf-8", .css "text/css; charset=utf-8",
   23   * .js "text/javascript; charset=utf-8", .svg "image/svg+xml", .png "image/png",
   24   * .ico "image/x-icon", .woff2 "font/woff2". Anything else, including no extension,
   25   * is "application/octet-stream". Never throws.
   26   */
   27  export function contentTypeFor(filePath: string): string {
   28    const ext = extname(filePath).toLowerCase();
   29    switch (ext) {
   30      case ".html": return "text/html; charset=utf-8";
   31      case ".css": return "text/css; charset=utf-8";
   32      case ".js": return "text/javascript; charset=utf-8";
   33      case ".svg": return "image/svg+xml";
   34      case ".png": return "image/png";
   35      case ".ico": return "image/x-icon";
   36      case ".woff2": return "font/woff2";
   37      default: return "application/octet-stream";
   38    }
   39  }
```

### Tool read_file

```
{"path":"packages/shared/src/pages.ts"}
```

→

```
    1  // The dashboard's pages and their addresses, shared by the server and the web app. No zod.
    2  
    3  export type PageId = "home" | "analysis" | "account";
    4  
    5  export const PAGES: readonly { id: PageId; path: string; label: string }[] = [
    6    { id: "home", path: "/", label: "Home" },
    7    { id: "analysis", path: "/analysis", label: "Analysis" },
    8    { id: "account", path: "/account", label: "Account" },
    9  ];
   10  
   11  // FACTORY:BEGIN page-at
   12  /**
   13   * The id of the page whose `path` in PAGES is exactly `pathname`. Anything else, including a
   14   * trailing slash, another letter case, a query or hash, a percent-encoded form or the empty
   15   * string, is "home". Never throws.
   16   */
   17  export function pageAt(pathname: string): PageId {
   18    for (const p of PAGES) {
   19      if (p.path === pathname) {
   20        return p.id;
   21      }
   22    }
   23    return "home";
   24  }
   25  // FACTORY:END page-at
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the structure. I need to:

1. Extract the page paths from PAGES (which are '/', '/analysis', '/account')
2. Check if the decoded path exactly equals one of these paths
3. If so, map to "index.html"
4. Otherwise, use the decoded path as-is

The constraint says "Security-sensitive: compare the decoded path with exact equality, never a prefix or normalized form."

Let me write the function:

```ts
export function resolveStaticPath(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  if (!decoded.startsWith("/")) return null;
  if (decoded.includes("\0")) return null;
  if (decoded.includes("\\")) return null;

  // Check each segment for starting with "."
  const segments = decoded.split("/");
  for (const seg of segments) {
    if (seg.startsWith(".")) return null;
  }

  // Check if decoded path exactly matches a PAGES path
  const isPage = PAGES.some(p => p.path === decoded);
  const filePath = isPage ? "/index.html" : decoded;
  const resolved = resolve(root, "." + filePath);

  // Ensure it stays within root
  const resolvedRoot = resolve(root, ".");
  if (!resolved.startsWith(resolvedRoot + sep) && resolved !== resolvedRoot) {
    return null;
  }

  return resolved;
}
```

Wait, let me re-read the constraints: "Security-sensitive: compare the decoded path with exact equality, never a prefix or normalized form."

This means I should compare `decoded` with `p.path` using exact equality (`===`), which I'm already doing. That's correct.

Let me verify the logic:
- PAGES has paths: '/', '/analysis', '/account'


- If decoded is exactly one of these, map to "/index.html"
- Otherwise, use decoded as the file path

The existing code maps "/" to "/index.html" via `decoded === "/" ? "/index.html" : decoded`. My change extends this to all PAGES paths.

I need to be careful about the segment check. The decoded path "/" splits into ["", ""], and neither segment starts with ".", so it passes. For "/analysis", it splits into ["", "analysis"], which also passes. This confirms the logic handles all the page paths correctly.

### Tool write_function

```
{"marker":"resolve-static-path","code":"// FACTORY:BEGIN resolve-static-path\n/**\n * Maps a URL path (no query string) to a file path under `root`, an absolute folder.\n * Pure: never touches the disk. Percent-decodes `urlPath` exactly once. A decoded path exactly\n * equal to the `path` of one of PAGES (\"/\", \"/analysis\", \"/account\") maps to <root>/index.html;\n * other paths map to the file of the same name under `root` (so \"/analysis/\", \"/Analysis\",\n * \"/analysis/x\" and \"/nope\" are ordinary file names).\n * Returns null (never throws) if decoding fails, or if the decoded path does not start\n * with \"/\", contains a NUL character or a backslash, has any \"/\"-separated segment\n * starting with \".\", or would resolve outside `root`. These checks come before the page mapping.\n */\nexport function resolveStaticPath(root: string, urlPath: string): string | null {\n  let decoded: string;\n  try {\n    decoded = decodeURIComponent(urlPath);\n  } catch {\n    return null;\n  }\n\n  if (!decoded.startsWith(\"/\")) return null;\n  if (decoded.includes(\"\\0\")) return null;\n  if (decoded.includes(\"\\\\\")) return null;\n\n  // Check each segment for starting with \".\"\n  const segments = decoded.split(\"/\");\n  for (const seg of segments) {\n    if (seg.startsWith(\".\")) return null;\n  }\n\n  // A decoded path exactly equal to one of PAGES maps to index.html\n  const isPage = PAGES.some(p => p.path === decoded);\n  const filePath = isPage ? \"/index.html\" : decoded;\n  const resolved = resolve(root, \".\" + filePath);\n\n  // Ensure it stays within root\n  const resolvedRoot = resolve(root, \".\");\n  if (!resolved.startsWith(resolvedRoot + sep) && resolved !== resolvedRoot) {\n    return null;\n  }\n\n  return resolved;\n}\n// FACTORY:END resolve-static-path"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"resolve-static-path","code":"/**\n * Maps a URL path (no query string) to a file path under `root`, an absolute folder.\n * Pure: never touches the disk. Percent-decodes `urlPath` exactly once. A decoded path exactly\n * equal to the `path` of one of PAGES (\"/\", \"/analysis\", \"/account\") maps to <root>/index.html;\n * other paths map to the file of the same name under `root` (so \"/analysis/\", \"/Analysis\",\n * \"/analysis/x\" and \"/nope\" are ordinary file names).\n * Returns null (never throws) if decoding fails, or if the decoded path does not start\n * with \"/\", contains a NUL character or a backslash, has any \"/\"-separated segment\n * starting with \".\", or would resolve outside `root`. These checks come before the page mapping.\n */\nexport function resolveStaticPath(root: string, urlPath: string): string | null {\n  let decoded: string;\n  try {\n    decoded = decodeURIComponent(urlPath);\n  } catch {\n    return null;\n  }\n\n  if (!decoded.startsWith(\"/\")) return null;\n  if (decoded.includes(\"\\0\")) return null;\n  if (decoded.includes(\"\\\\\")) return null;\n\n  // Check each segment for starting with \".\"\n  const segments = decoded.split(\"/\");\n  for (const seg of segments) {\n    if (seg.startsWith(\".\")) return null;\n  }\n\n  // A decoded path exactly equal to one of PAGES maps to index.html\n  const isPage = PAGES.some(p => p.path === decoded);\n  const filePath = isPage ? \"/index.html\" : decoded;\n  const resolved = resolve(root, \".\" + filePath);\n\n  // Ensure it stays within root\n  const resolvedRoot = resolve(root, \".\");\n  if (!resolved.startsWith(resolvedRoot + sep) && resolved !== resolvedRoot) {\n    return null;\n  }\n\n  return resolved;\n}"}
```

→

```
OK: wrote 41 lines between the resolve-static-path markers; all functions written
```

## Stopped: every marker written
