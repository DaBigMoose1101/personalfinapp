// FACTORY:BEGIN is-allowed-host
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
// FACTORY:END is-allowed-host

// FACTORY:BEGIN is-allowed-origin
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
// FACTORY:END is-allowed-origin
