// The only way the MCP server reaches the running app.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { AGENT_SESSION_NAME, agentSessionSchema } from "@finapp/shared/agent-session";

/** A failure whose message is safe to show the agent. Never holds the token or a path. */
export class AppError extends Error {
  override name = "AppError";
}

const NOT_RUNNING = "Personal Finance isn't running. Run npm start in the project folder, then try again.";
const TOO_SLOW = "Personal Finance took too long to answer. Try again.";
const UNEXPECTED = "Personal Finance gave an unexpected answer.";
const TIMEOUT_MS = 10_000;

// FACTORY:BEGIN fetch-report
/**
 * Asks the running app for one report and resolves to the reply's JSON text, unchanged.
 * On every call, reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).
 * Requests http://127.0.0.1:<port>/api/agent/<name>?<query> with fetch, the header
 * "Authorization: Bearer <token>", redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS).
 * The query is built with URLSearchParams from `input`, leaving out undefined values.
 * Rejects only with AppError:
 * - session file missing, unreadable or invalid: NOT_RUNNING (no request is made);
 * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
 * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
 * - status 401: NOT_RUNNING;
 * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
 *   contains the token: UNEXPECTED;
 * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
 * No message ever contains the token or a path of this computer.
 */
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  // Read and validate session file — keep this try block narrow.
  let session;
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new AppError(NOT_RUNNING);
    }
    session = parsed.data;
  } catch {
    throw new AppError(NOT_RUNNING);
  }

  // Build query string from `input`, skipping undefined values.
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }

  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;

  // Fetch and handle the response — keep this try block narrow.
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${session.token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status === 401) {
      throw new AppError(NOT_RUNNING);
    }

    if (response.status === 400 || response.status === 500) {
      const text = await response.text();
      if (text.includes(session.token)) {
        throw new AppError(UNEXPECTED);
      }
      throw new AppError(text.slice(0, 200));
    }

    if (response.status !== 200) {
      throw new AppError(UNEXPECTED);
    }

    const text = await response.text();
    try {
      JSON.parse(text);
    } catch {
      throw new AppError(UNEXPECTED);
    }
    return text;
  } catch (error: unknown) {
    // Re-throw AppError instances (from status handling) without wrapping.
    if (error instanceof AppError) {
      throw error;
    }
    // Timeout → TOO_SLOW; everything else → NOT_RUNNING.
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(TOO_SLOW);
    }
    throw new AppError(NOT_RUNNING);
  }
}
// FACTORY:END fetch-report
