target: packages/server/src/guard.ts
markers: is-allowed-host, is-allowed-origin

## Functions

```ts
// FACTORY:BEGIN is-allowed-host
/**
 * Checks a request's Host header. True only if it is exactly "127.0.0.1:<port>" or
 * "localhost:<port>", ignoring letter case. False for a missing header, no port, the
 * wrong port, surrounding spaces, or lookalikes such as "localhost:4827.evil.com".
 */
export function isAllowedHost(host: string | undefined, port: number): boolean {
  throw new Error("not implemented");
}
// FACTORY:END is-allowed-host

// FACTORY:BEGIN is-allowed-origin
/**
 * Checks a request's Origin header. `undefined` is true, since ordinary navigation
 * sends no Origin. Otherwise true only if it is exactly "http://127.0.0.1:<port>" or
 * "http://localhost:<port>" (case-sensitive). "null", "" and https: origins are false.
 */
export function isAllowedOrigin(origin: string | undefined, port: number): boolean {
  throw new Error("not implemented");
}
// FACTORY:END is-allowed-origin
```

## Context

No helpers or imports needed.

## Tests

packages/server/src/guard.test.ts

## Constraints

- Compare whole strings for equality; never use prefix, substring or URL parsing checks.
