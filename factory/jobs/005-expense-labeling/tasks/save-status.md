target: packages/web/src/SaveStatus.tsx
markers: save-status

## Functions
```ts
/**
 * The line that stays at the bottom of the window:
 * <div className="save-line">
 *   <p aria-live="polite">  "Saving..." while saving, "Saved" when saved, else empty
 *   <p role="alert">{message}</p>, only for an error
 * </div>
 * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role
 * (in particular not role="status").
 */
export function SaveStatus({ save }: { save: SaveState }): ReactElement {
  throw new Error("not implemented");
}
// ```

## Context
SaveState is in packages/web/src/changes.ts.

## Tests
packages/web/src/changes.test.tsx (describe "category cells")

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

