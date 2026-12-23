import { extname, resolve, sep } from "node:path";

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
  throw new Error("not implemented");
}
// FACTORY:END resolve-static-path

// FACTORY:BEGIN content-type-for
/**
 * Returns the Content-Type for a file, chosen by its extension, ignoring letter case:
 * .html "text/html; charset=utf-8", .css "text/css; charset=utf-8",
 * .js "text/javascript; charset=utf-8", .svg "image/svg+xml", .png "image/png",
 * .ico "image/x-icon", .woff2 "font/woff2". Anything else, including no extension,
 * is "application/octet-stream". Never throws.
 */
export function contentTypeFor(filePath: string): string {
  throw new Error("not implemented");
}
// FACTORY:END content-type-for
