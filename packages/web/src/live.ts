// Noticing changes made elsewhere, such as by the agent, by polling the app's revision.
import type { Overview } from "@finapp/shared/overview";
import { useEffect, useRef } from "react";
import { loadOverview, loadRevision } from "./load.ts";

/** The pause between the end of one check and the start of the next. */
export const POLL_MS = 2000;

// FACTORY:BEGIN use-live-updates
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
  const revisionRef = useRef(revision);
  const onOverviewRef = useRef(onOverview);
  const onLockedRef = useRef(onLocked);

  revisionRef.current = revision;
  onOverviewRef.current = onOverview;
  onLockedRef.current = onLocked;

  useEffect(() => {
    if (!token || revision === null) return;

    const abortController = new AbortController();
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let running = true;

    const scheduleNext = () => {
      if (!running) return;
      timerId = setTimeout(check, POLL_MS);
    };

    const check = async () => {
      if (!running) return;

      if (document.hidden) {
        scheduleNext();
        return;
      }

      const revisionResult = await loadRevision(token, abortController.signal);

      if (!running) return;

      if (revisionResult === "locked") {
        onLockedRef.current();
        running = false;
        return;
      }

      if (typeof revisionResult === "number" && revisionResult !== revisionRef.current) {
        const loadResult = await loadOverview(token, abortController.signal);

        if (!running) return;

        if (loadResult.status === "locked") {
          onLockedRef.current();
          running = false;
          return;
        }

        if (loadResult.status === "loaded") {
          onOverviewRef.current(loadResult.overview);
        }
      }

      scheduleNext();
    };

    timerId = setTimeout(check, POLL_MS);

    return () => {
      running = false;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      abortController.abort();
    };
  }, [token, revision === null]);
}
// FACTORY:END use-live-updates
