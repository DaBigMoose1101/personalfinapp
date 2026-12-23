target: packages/server/src/static.ts
markers: resolve-static-path

## Current code

```ts
// FACTORY:BEGIN resolve-static-path
/**
 * Maps a URL path (no query string) to a file path under `root`, an absolute folder.
 * Pure: never touches the disk. Percent-decodes `urlPath` exactly once. "/" maps to
 * <root>/index.html; other paths map to the file of the same name under `root`.
 * Returns null (never throws) if decoding fails, or if the decoded path does not start
 * with "/", contains a NUL character or a backslash, has any "/"-separated segment
 * starting with ".", or would resolve outside `root`.
 */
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

  // "/" maps to index.html
  const filePath = decoded === "/" ? "/index.html" : decoded;
  const resolved = resolve(root, filePath);

  // Ensure it stays within root
  const resolvedRoot = resolve(root, ".");
  if (!resolved.startsWith(resolvedRoot + sep) && resolved !== resolvedRoot) {
    return null;
  }

  return resolved;
}
// FACTORY:END resolve-static-path
```

## Failing tests (packages/server/src/static.test.ts)

Every valid path returns null. ROOT is "/nowhere/dist".

```
resolveStaticPath(ROOT, "/")          expected "/nowhere/dist/index.html", got null
resolveStaticPath(ROOT, "/a%20b.css") expected "/nowhere/dist/a b.css", got null
resolveStaticPath(ROOT, "/%252e%252e/x") expected "/nowhere/dist/%2e%2e/x", got null
```

## Diagnosis

filePath begins with "/", so path.resolve(root, filePath) treats it as absolute and ignores root; the containment check then returns null.

## Fix

1. Make the path relative before resolving, e.g. resolve(root, "." + filePath). Keep everything else.

## Context

`resolve` and `sep` are already imported from node:path.

## Constraints

No new imports, no disk access.
