target: packages/web/src/changes.ts
markers: use-changes

## Functions (current code)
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
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const savingRef = useRef(false);

  const change: Change = (path, body) => {
    if (token === null || savingRef.current) return;
    savingRef.current = true;
    setSave({ status: "saving" });
    postChange(token, path, body).then((result) => {
      savingRef.current = false;
      if (result.status === "loaded") {
        onOverview(result.overview);
        setSave({ status: "saved" });
      } else if (result.status === "locked") {
        onLocked();
        setSave({ status: "idle" });
      } else {
        setSave({ status: "error", message: result.message });
      }
    });
  };

  return { save, change };
}
```

## Failure
tsc: changes.ts Property 'message' does not exist on type '{ status: "loading" } | { status: "error"; message: string }'.
## Fixes
1. Replace the final `else` with `else if (result.status === "error")`.

## Context
LoadState is in packages/web/src/load.ts.

## Tests
packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
