// Saving the user's changes, one at a time, and saying how it went.
import type { Overview } from "@finapp/shared/overview";
import { useRef, useState } from "react";
import { postChange } from "./load.ts";

/** Sends one change to the server: a path such as "/api/label" and its JSON body. */
export type Change = (path: string, body: unknown) => void;

export type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved" }
  | { status: "error"; message: string };

// FACTORY:BEGIN use-changes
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
      } else if (result.status === "error") {
        setSave({ status: "error", message: result.message });
      }
    });
  };

  return { save, change };
}
// FACTORY:END use-changes
