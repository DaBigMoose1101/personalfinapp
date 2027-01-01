import { PAGES } from "@finapp/shared/pages";
import { extname, resolve, sep } from "node:path";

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

  // A decoded path exactly equal to one of PAGES maps to index.html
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
// FACTORY:END resolve-static-path

/**
 * Returns the Content-Type for a file, chosen by its extension, ignoring letter case:
 * .html "text/html; charset=utf-8", .css "text/css; charset=utf-8",
 * .js "text/javascript; charset=utf-8", .svg "image/svg+xml", .png "image/png",
 * .ico "image/x-icon", .woff2 "font/woff2". Anything else, including no extension,
 * is "application/octet-stream". Never throws.
 */
export function contentTypeFor(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".html": return "text/html; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    case ".svg": return "image/svg+xml";
    case ".png": return "image/png";
    case ".ico": return "image/x-icon";
    case ".woff2": return "font/woff2";
    default: return "application/octet-stream";
  }
}
