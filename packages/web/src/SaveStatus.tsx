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
// FACTORY:END save-status
