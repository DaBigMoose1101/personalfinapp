target: packages/web/src/load.ts
markers: post-change

## Functions
```ts
/**
 * Makes one change: POSTs JSON.stringify(body) to `path` (such as "/api/label") with the headers
 * Authorization: "Bearer <token>" and "Content-Type": "application/json". The result follows
 * loadOverview's rules: 200 gives { status: "loaded", overview: the reply's JSON }; 401
 * { status: "locked" }; any other status { status: "error", message: the reply's text }; fetch or
 * reading the reply failing { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {
  throw new Error("not implemented");
}
// ```

## Context
loadOverview, LoadState and NOT_RUNNING are in this file.

## Tests
describe("postChange") in packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
Call fetch with exactly { method, headers, body }.
