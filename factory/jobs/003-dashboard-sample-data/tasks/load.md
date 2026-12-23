target: packages/web/src/load.ts
markers: load-overview

## Functions
```ts
/**
 * Requests "/api/overview" once with fetch, passing `signal` and the header
 * Authorization: "Bearer <token>". Resolves to:
 * - status 200: { status: "loaded", overview: the reply's JSON };
 * - status 401: { status: "locked" };
 * - any other status: { status: "error", message: the reply's text };
 * - fetch or reading the reply fails: { status: "error", message: NOT_RUNNING }.
 * Never rejects (also when aborted; the caller ignores the result then).
 */
export async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {
  throw new Error("not implemented");
}
```

## Context
LoadState and NOT_RUNNING are declared at the top of the target file. Overview is from @finapp/shared/overview (already imported).

## Tests
packages/web/src/load.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. Call fetch exactly as fetch("/api/overview", { headers: { Authorization: `Bearer ${token}` }, signal }). No `as` casts (response.json() can be assigned to a typed const).
