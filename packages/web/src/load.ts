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
  try {
    const response = await fetch("/api/overview", {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });

    if (response.status === 200) {
      const overview: Overview = await response.json();
      return { status: "loaded", overview };
    }

    if (response.status === 401) {
      return { status: "locked" };
    }

    const text = await response.text();
    return { status: "error", message: text };
  } catch {
    return { status: "error", message: NOT_RUNNING };
  }
}
// FACTORY:END load-overview
