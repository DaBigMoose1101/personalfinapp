target: packages/web/src/load.ts
markers: load-revision

## Functions

### load-revision

```ts
/**
 * Requests "/api/revision" once with fetch, passing `signal` and the header
 * Authorization: "Bearer <token>". Status 200: the `revision` of the reply's JSON (null if it is
 * not a number). Status 401: "locked". Any other status, or fetch or reading the reply failing
 * (also when aborted): null. Never rejects.
 */
export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
  throw new Error("not implemented");
}
```

## Context

See loadOverview in the same file for the fetch style.

## Tests

packages/web/src/live.test.tsx, describe "loadRevision".

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

