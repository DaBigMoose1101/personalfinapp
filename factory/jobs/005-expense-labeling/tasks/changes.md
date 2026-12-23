target: packages/web/src/changes.ts
markers: use-changes

## Functions
```ts
/**
 * A React hook. `save` starts as { status: "idle" }. `change(path, body)`:
 * - does nothing if `token` is null, or while an earlier change is still being saved (track that
 *   with a useRef flag, so two calls before a re-render still send only one request);
 * - else sets save to "saving" and calls postChange(token, path, body). When it resolves, clears
 *   the flag and: "loaded": onOverview(overview), save "saved"; "locked": onLocked(), save "idle";
 *   "error": save { status: "error", message }.
 * The next change replaces an error.
 */
export function useChanges(
  token: string | null,
  onOverview: (overview: Overview) => void,
  onLocked: () => void,
): { save: SaveState; change: Change } {
  throw new Error("not implemented");
}
// ```

## Context
postChange(token, path, body): Promise<LoadState> is in packages/web/src/load.ts. Types Change and SaveState are in this file.

## Tests
packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
The flag must be a useRef, set before the request starts.
