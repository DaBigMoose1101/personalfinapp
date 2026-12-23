target: packages/server/src/guard.ts
markers: is-allowed-token

## Functions
```ts
/**
 * Checks a request's Authorization header. True only if it is exactly "Bearer <token>"
 * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the
 * header and of "Bearer <token>" with timingSafeEqual, so timing reveals nothing about the token.
 * False for a missing header, and always false if `token` is empty. Never throws.
 */
export function isAllowedToken(authorization: string | undefined, token: string): boolean {
  throw new Error("not implemented");
}
```

## Context
createHash and timingSafeEqual are imported from node:crypto at the top of the file.

## Tests
packages/server/src/guard-token.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. Do not compare the header and token strings directly.
