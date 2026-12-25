// Fetching the dashboard's data.
import type { ExportDataSet, ExportFormat } from "@finapp/shared/export";
import type { Overview } from "@finapp/shared/overview";

export type LoadState =
  /** No token, or the server refused it. */
  | { status: "locked" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; overview: Overview };

export const NOT_RUNNING = "The app isn't running. Start it with npm start.";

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

/**
 * Makes one change: POSTs JSON.stringify(body) to `path` (such as "/api/label") with the headers
 * Authorization: "Bearer <token>" and "Content-Type": "application/json". The result follows
 * loadOverview's rules: 200 gives { status: "loaded", overview: the reply's JSON }; 401
 * { status: "locked" }; any other status { status: "error", message: the reply's text }; fetch or
 * reading the reply failing { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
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

/**
 * Requests "/api/revision" once with fetch, passing `signal` and the header
 * Authorization: "Bearer <token>". Status 200: the `revision` of the reply's JSON (null if it is
 * not a number). Status 401: "locked". Any other status, or fetch or reading the reply failing
 * (also when aborted): null. Never rejects.
 */
export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
  try {
    const response = await fetch("/api/revision", {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });

    if (response.status === 200) {
      const data = await response.json();
      if (typeof data.revision === "number") {
        return data.revision;
      }
      return null;
    }

    if (response.status === 401) {
      return "locked";
    }

    return null;
  } catch {
    return null;
  }
}

export type ExportResult =
  | { status: "loaded"; blob: Blob }
  | { status: "locked" }
  | { status: "error"; message: string };

/**
 * Requests "/api/export?dataSet=<dataSet>&format=<format>" once with fetch (GET) and the header
 * Authorization: "Bearer <token>"; the token is never in the URL. Like loadOverview: status 200:
 * { status: "loaded", blob: await response.blob() }; 401: { status: "locked" }; any other status:
 * { status: "error", message: the reply's text }; fetch or reading the reply failing:
 * { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function loadExport(token: string, dataSet: ExportDataSet, format: ExportFormat): Promise<ExportResult> {
  try {
    const response = await fetch(`/api/export?dataSet=${dataSet}&format=${format}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 200) {
      const blob = await response.blob();
      return { status: "loaded", blob };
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

export type PdfResult =
  | { status: "loaded"; lines: string[] }
  | { status: "locked" }
  | { status: "error"; message: string };

// FACTORY:BEGIN load-pdf-lines
/**
 * POSTs the file itself as the body of "/api/import/pdf" once with fetch, with the headers
 * Authorization: "Bearer <token>" and "Content-Type": "application/pdf". Like postChange: status
 * 200: { status: "loaded", lines: the reply's JSON .lines }; 401: { status: "locked" }; any other
 * status: { status: "error", message: the reply's text }; fetch or reading the reply failing:
 * { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function loadPdfLines(token: string, file: Blob): Promise<PdfResult> {
  try {
    const response = await fetch("/api/import/pdf", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/pdf" },
      body: file,
    });

    if (response.status === 200) {
      const data = await response.json() as { lines: string[] };
      return { status: "loaded", lines: data.lines };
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
// FACTORY:END load-pdf-lines
