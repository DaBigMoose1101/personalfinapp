target: packages/server/src/static.ts
markers: resolve-static-path

## Functions
```ts
// FACTORY:BEGIN resolve-static-path
/**
 * Maps a URL path (no query string) to a file path under `root`, an absolute folder.
 * Pure: never touches the disk. Percent-decodes `urlPath` exactly once. A decoded path exactly
 * equal to the `path` of one of PAGES ("/", "/analysis", "/account") maps to <root>/index.html;
 * other paths map to the file of the same name under `root` (so "/analysis/", "/Analysis",
 * "/analysis/x" and "/nope" are ordinary file names).
 * Returns null (never throws) if decoding fails, or if the decoded path does not start
 * with "/", contains a NUL character or a backslash, has any "/"-separated segment
 * starting with ".", or would resolve outside `root`. These checks come before the page mapping.
 */
export function resolveStaticPath(root: string, urlPath: string): string | null {
  throw new Error("not implemented");
}
// FACTORY:END resolve-static-path
```

## Context
PAGES (imported) is in packages/shared/src/pages.ts: { id, path, label }[] with paths '/', '/analysis', '/account'.
`resolve` and `sep` from node:path are imported.

The function before this change, which only mapped '/' to index.html. Keep every one of its checks, in order; only widen the index.html mapping to all PAGES paths:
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

  // "/" maps to index.html
  const filePath = decoded === "/" ? "/index.html" : decoded;
  const resolved = resolve(root, "." + filePath);

  // Ensure it stays within root
  const resolvedRoot = resolve(root, ".");
  if (!resolved.startsWith(resolvedRoot + sep) && resolved !== resolvedRoot) {
    return null;
  }

  return resolved;
}
```

## Tests
packages/server/src/static.test.ts; packages/server/src/server.test.ts (describe 'page addresses')

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. Security-sensitive: compare the decoded path with exact equality, never a prefix or normalized form.
