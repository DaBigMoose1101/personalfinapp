// Fetching the dashboard's data.
import type { Overview } from "@finapp/shared/overview";

export type LoadState =
  /** No token, or the server refused it. */
  | { status: "locked" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; overview: Overview };

export const NOT_RUNNING = "The app isn't running. Start it with npm start.";

// FACTORY:BEGIN load-overview
/**
 * Requests "/api/overview" once with fetch, passing `signal` and the header
 * Authorization: "Bearer <token>". Resolves to:
 * - status 200: { status: "loaded", overview: the reply's JSON };
 * - status 401: { status: "locked" };
 * - any other status: { status: "error", message: the reply's text };
 * - fetch or reading the reply fails: { status: "error", message: NOT_RUNNING }.
 * Never rejects (also when aborted; the caller ignores the result then).
 */
export async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {
  throw new Error("not implemented");
}
// FACTORY:END load-overview
