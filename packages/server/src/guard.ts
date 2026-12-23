import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Checks a request's Host header. True only if it is exactly "127.0.0.1:<port>" or
 * "localhost:<port>", ignoring letter case. False for a missing header, no port, the
 * wrong port, surrounding spaces, or lookalikes such as "localhost:4827.evil.com".
 */
export function isAllowedHost(host: string | undefined, port: number): boolean {
  if (typeof host !== "string") return false;

  const lower = host.toLowerCase();
  const expected1 = "127.0.0.1:" + port;
  const expected2 = "localhost:" + port;

  return lower === expected1 || lower === expected2;
}

/**
 * Checks a request's Origin header. `undefined` is true, since ordinary navigation
 * sends no Origin. Otherwise true only if it is exactly "http://127.0.0.1:<port>" or
 * "http://localhost:<port>" (case-sensitive). "null", "" and https: origins are false.
 */
export function isAllowedOrigin(origin: string | undefined, port: number): boolean {
  if (origin === undefined) return true;

  const expected1 = "http://127.0.0.1:" + port;
  const expected2 = "http://localhost:" + port;

  return origin === expected1 || origin === expected2;
}

// FACTORY:BEGIN is-allowed-token
/**
 * Checks a request's Authorization header. True only if it is exactly "Bearer <token>"
 * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the
 * header and of "Bearer <token>" with timingSafeEqual, so timing reveals nothing about the token.
 * False for a missing header, and always false if `token` is empty. Never throws.
 */
export function isAllowedToken(authorization: string | undefined, token: string): boolean {
  try {
    if (token.length === 0 || typeof authorization !== "string") return false;

    const expected = "Bearer " + token;

    const hash1 = createHash("sha256").update(authorization).digest();
    const hash2 = createHash("sha256").update(expected).digest();

    return timingSafeEqual(hash1, hash2);
  } catch {
    return false;
  }
}
// FACTORY:END is-allowed-token
