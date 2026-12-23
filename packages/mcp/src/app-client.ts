// The only way the MCP server reaches the running app.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { AGENT_SESSION_NAME, agentSessionSchema, type AgentSession } from "@finapp/shared/agent-session";

/** A failure whose message is safe to show the agent. Never holds the token or a path. */
export class AppError extends Error {
  override name = "AppError";
}

const NOT_RUNNING = "Personal Finance isn't running. Run npm start in the project folder, then try again.";
const TOO_SLOW = "Personal Finance took too long to answer. Try again.";
const UNEXPECTED = "Personal Finance gave an unexpected answer.";
const TIMEOUT_MS = 10_000;

// FACTORY:BEGIN read-session
/**
 * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,
 * unreadable or invalid: rejects with AppError(NOT_RUNNING).
 */
async function readSession(dataDir: string): Promise<AgentSession> {
  throw new Error("not implemented");
}
// FACTORY:END read-session

// FACTORY:BEGIN request-app
/**
 * One request to http://127.0.0.1:<session.port>/api/agent/<path> (`path` is a name, perhaps with
 * a query) with fetch, using `init` plus the header "Authorization: Bearer <token>" (keeping
 * init.headers), redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS). Resolves to the
 * reply's JSON text, unchanged. Rejects only with AppError:
 * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
 * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
 * - status 401: NOT_RUNNING;
 * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
 *   contains the token: UNEXPECTED;
 * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
 * No message ever contains the token or a path of this computer.
 */
async function requestApp(
  session: AgentSession,
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<string> {
  throw new Error("not implemented");
}
// FACTORY:END request-app

// FACTORY:BEGIN fetch-report
/**
 * Asks the running app for one report: readSession(dataDir), then requestApp(session,
 * "<name>?<query>", {}). The query is built with URLSearchParams from `input`, leaving out
 * undefined values. No request is made without a valid session. Rejects only with AppError.
 */
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-report

// FACTORY:BEGIN send-change
/**
 * Asks the running app to change something: readSession(dataDir), then requestApp(session, name,
 * { method: "POST", headers: { "Content-Type": "application/json" }, body:
 * JSON.stringify(body) }). Rejects only with AppError.
 */
export async function sendChange(dataDir: string, name: string, body: unknown): Promise<string> {
  throw new Error("not implemented");
}
// FACTORY:END send-change
