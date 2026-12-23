target: packages/web/src/SaveStatus.tsx
markers: save-status

## Functions (current code)
```ts
/**
 * The line that stays at the bottom of the window:
 * <div className="save-line">
 *   <p aria-live="polite">  "Saving..." while saving, "Saved" when saved, else empty
 *   <p role="alert">, only for an error
 * </div>
 * The alert's text is one string. If message is NOT_RUNNING, it is the message itself. Otherwise
 * "Couldn't save: <message> Reload the page to see the latest.", where a "." is added after the
 * message if it doesn't already end with one.
 * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role
 * (in particular not role="status").
 */
export function SaveStatus({ save }: { save: SaveState }): ReactElement {
  let text = "";
  if (save.status === "saving") text = "Saving...";
  else if (save.status === "saved") text = "Saved";

  return (
    <div className="save-line">
      <p aria-live="polite">{text}</p>
      {save.status === "error" && <p role="alert">{save.message}</p>}
    </div>
  );
}
```

## Failure
The alert shows only the server's bare message, with no next step.
## Fixes
1. Follow the doc comment: for message === NOT_RUNNING show it unchanged; otherwise the template string `Couldn't save: ${message with "." added if missing} Reload the page to see the latest.`

## Context
NOT_RUNNING is already imported from ./load.ts. SaveState: packages/web/src/changes.ts.

## Tests
describe("review round 1") at the end of packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep the signature exactly.
