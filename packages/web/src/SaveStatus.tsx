import type { ReactElement } from "react";
import type { SaveState } from "./changes.ts";
import { NOT_RUNNING } from "./load.ts";

// FACTORY:BEGIN save-status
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
      {save.status === "error" && (
        <p role="alert">
          {save.message === NOT_RUNNING
            ? save.message
            : `Couldn't save: ${save.message}${save.message.endsWith(".") ? "" : "."} Reload the page to see the latest.`}
        </p>
      )}
    </div>
  );
}
// FACTORY:END save-status
