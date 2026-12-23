import type { ReactElement } from "react";
import type { SaveState } from "./changes.ts";

// FACTORY:BEGIN save-status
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
// FACTORY:END save-status
