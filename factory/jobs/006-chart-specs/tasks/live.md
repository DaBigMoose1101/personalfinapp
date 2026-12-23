target: packages/web/src/live.ts
markers: use-live-updates

## Functions

### use-live-updates

```ts
/**
 * A React hook. While `token` or `revision` (the revision on screen) is null it does nothing.
 * Otherwise it waits POLL_MS with setTimeout, checks, and after the check has finished waits
 * POLL_MS again (never setInterval). One check:
 * - if document.hidden, send nothing;
 * - else loadRevision(token, signal). "locked": call onLocked() and stop for good. A number that
 *   differs (!==) from the revision on screen: loadOverview(token, signal); "loaded": call
 *   onOverview(overview); "locked": onLocked() and stop for good; "error": nothing. The same
 *   number or null: nothing. After a failure the next check simply tries again.
 * Unmounting (or a change of token, or `revision` becoming null) clears the timer, aborts the
 * requests with an AbortController, and ignores anything that arrives afterwards. Keep
 * `revision`, `onOverview` and `onLocked` in useRef values updated on each render, so the effect
 * depends only on [token, revision === null] and a new callback or revision does not restart
 * the timer.
 */
export function useLiveUpdates(
  token: string | null,
  revision: number | null,
  onOverview: (overview: Overview) => void,
  onLocked: () => void,
): void {
  throw new Error("not implemented");
}
```

## Context

`loadRevision(token, signal): Promise<number | "locked" | null>` and `loadOverview(token, signal): Promise<LoadState>` (packages/web/src/load.ts) never reject. LoadState is { status: "locked" } | { status: "loading" } | { status: "error"; message } | { status: "loaded"; overview }. POLL_MS is in the target file; useEffect and useRef are imported.

## Tests

packages/web/src/live.test.tsx, describe "live updates" (it drives the hook through App, with vitest fake timers).

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

