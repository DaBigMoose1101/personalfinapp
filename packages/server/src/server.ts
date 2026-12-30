import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { SERVER_HOST } from "@finapp/shared";
import { exportInput } from "@finapp/shared/agent-inputs";
import { parseQuery, readAgentReport } from "./agent-api.ts";
import {
  AGENT_BANK_ROUTES,
  applyBankRequest,
  BANK_ROUTES,
  bankConnectionsReport,
} from "./bank-api.ts";
import type { Banks } from "./banks.ts";
import { applyChange, CHANGE_PATHS } from "./change-api.ts";
import { applyChatRequest, CHAT_ROUTES } from "./chat-api.ts";
import type { Chat } from "./chat.ts";
import { buildExport } from "./exports.ts";
import { AGENT_EMAIL_ROUTES, applyEmailRequest, EMAIL_ROUTES, readAgentEmail } from "./email-api.ts";
import type { Email } from "./email.ts";
import { ChangeError } from "./labeling.ts";
import { readPdfLines } from "./pdf-text.ts";
import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
import { readOverview } from "./overview.ts";
import { currentRevision } from "./queue.ts";
import { contentTypeFor, resolveStaticPath } from "./static.ts";
import { DataFileError } from "./storage.ts";

export type RunningServer = {
  host: string;
  port: number;
  url: string;
  close(): Promise<void>;
};

/**
 * What /api needs: the token the dashboard's requests must carry, the data set directory to
 * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
 * behind /api/chat, and with a Plaid set the banks behind /api/banks.
 */
export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat; banks?: Banks; email?: Email };

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-cache",
};

/** The largest request body a change may send. */
const MAX_BODY_BYTES = 256 * 1024;
/** The same for /api/import/save, which carries a whole statement's rows. */
const MAX_IMPORT_BODY_BYTES = 2 * 1024 * 1024;
/** The route that reads an uploaded PDF, and the largest file it takes. */
const PDF_PATH = "/api/import/pdf";
const MAX_PDF_BYTES = 10 * 1024 * 1024;

const TEXT_PLAIN = "text/plain; charset=utf-8";
const JSON_TYPE = "application/json; charset=utf-8";

/**
 * Sends one complete response: the given status, every header in SECURITY_HEADERS,
 * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
 * then ends the response with `body`. Never adds CORS headers. No special case for
 * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
 */
function respond(
  res: ServerResponse,
  status: number,
  contentType: string,
  body: string | Buffer,
  extraHeaders: Record<string, string> = {},
): void {
  const headers = {
    ...SECURITY_HEADERS,
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders,
  };
  res.writeHead(status, headers);
  res.end(body);
}

/**
 * Answers GET or HEAD /api/export, after the token check. `query` is the text after "?", or "".
 * Every reply is sent with respond() and "Cache-Control": "no-store"; errors are TEXT_PLAIN.
 * In order:
 * - parseQuery(query) is null (a repeated key or "__proto__"): 400 "Invalid input";
 * - exportInput.safeParse of it fails: 400 "Invalid input: <path of the first issue joined with
 *   '.'>", or "Invalid input" if that path is empty. Never a value, key name from the request
 *   or zod's message;
 * - file = await buildExport(dir, data): 200 with file.body, file.contentType and also the header
 *   "Content-Disposition": `attachment; filename="<file.fileName>"`;
 * - a ChangeError: its status and message; a DataFileError: 500 with its message; any other
 *   failure: 500 "Internal error".
 * Never rejects. Writes nothing.
 */
async function respondToExport(res: ServerResponse, dir: string, query: string): Promise<void> {
  try {
    const parsed = parseQuery(query);
    if (parsed === null) {
      respond(res, 400, TEXT_PLAIN, "Invalid input", { "Cache-Control": "no-store" });
      return;
    }

    const result = exportInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path.join(".") ?? "";
      const message = path ? `Invalid input: ${path}` : "Invalid input";
      respond(res, 400, TEXT_PLAIN, message, { "Cache-Control": "no-store" });
      return;
    }

    const file = await buildExport(dir, result.data);
    respond(res, 200, file.contentType, file.body, {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
    });
  } catch (err) {
    if (err instanceof ChangeError) {
      respond(res, err.status, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else if (err instanceof DataFileError) {
      respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}

/**
 * Answers one /api request that has already passed the Host, Origin and method checks. `path`
 * is the request path without its query: "/api" or starting with "/api/". `query` is the text
 * after the first "?" of the request URL, or "". Cases, in order:
 * - `api` is undefined: 404 "Not found".
 * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
 *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
 *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
 * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
 *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
 * - `path` is not exactly "/api/overview": 404 "Not found".
 * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
 * For both reports and the overview: a rejection with a DataFileError gives 500 with that
 * error's message; any other failure 500 "Internal error".
 * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
 * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
 * Never rejects. Logs nothing.
 * One more case, after the agent paths and before the overview: `path` exactly "/api/revision":
 * 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), with no-store like every reply.
 * It reads no data, so it works when a data file is damaged.
 * And `path` exactly "/api/export": respondToExport(res, api.dir, query).
 */
async function respondToApi(
  res: ServerResponse,
  path: string,
  query: string,
  authorization: string | undefined,
  api: ApiOptions | undefined,
): Promise<void> {
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
  const tokenToUse = isAgentPath && api.agentToken !== undefined ? api.agentToken : api.token;

  if (!isAllowedToken(authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (isAgentPath) {
    const reportName = path.slice("/api/agent/".length);
    try {
      const result = await readAgentReport(api.dir, reportName, query);
      const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
      respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
    } catch (err) {
      if (err instanceof DataFileError) {
        respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
      } else {
        respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      }
    }
  } else if (path === "/api/revision") {
    respond(res, 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), { "Cache-Control": "no-store" });
  } else if (path === "/api/export") {
    await respondToExport(res, api.dir, query);
  } else if (path !== "/api/overview") {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  } else {
    try {
      const overview = await readOverview(api.dir);
      respond(res, 200, JSON_TYPE, JSON.stringify(overview), { "Cache-Control": "no-store" });
    } catch (err) {
      if (err instanceof DataFileError) {
        respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
      } else {
        respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      }
    }
  }
}

/**
 * The request's whole body as one Buffer, or null
 * as soon as more than `limit` bytes have arrived (exactly `limit` is allowed). After that
 * nothing more is kept: drop what was collected and let the rest flow and be discarded (do not
 * destroy the request, so that a reply can still be sent). Rejects if the request fails or is
 * aborted before it ends.
 */
function readBodyBytes(req: IncomingMessage, limit: number): Promise<Buffer | null> {
  return new Promise<Buffer | null>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let exceeded = false;
    let total = 0;

    req.on("data", (chunk: Buffer) => {
      if (exceeded) {
        return;
      }
      chunks.push(chunk);
      total += chunk.length;
      if (total > limit) {
        exceeded = true;
        chunks.length = 0;
        resolve(null);
      }
    });

    req.on("end", () => {
      if (exceeded) {
        // Already resolved null above
      } else {
        resolve(Buffer.concat(chunks));
      }
    });

    req.on("error", (err: Error) => {
      reject(err);
    });

    req.on("aborted", () => {
      reject(new Error("Request aborted"));
    });
  });
}

/** readBodyBytes decoded as UTF-8 (after joining, so no character is split), or null. */
async function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  const bytes = await readBodyBytes(req, limit);
  return bytes === null ? null : bytes.toString("utf-8");
}

/**
 * Answers a request to PDF_PATH that has passed the Host and Origin checks. Every reply is sent
 * with respond() and the extra header "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - a method other than POST: 405 "Method not allowed" with "Allow: POST";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.token (the agent's is refused):
 *   else 401 "Unauthorized";
 * - only now readBodyBytes(req, MAX_PDF_BYTES); null: 413 "Request too large";
 * - 200, JSON_TYPE, JSON.stringify({ lines: await readPdfLines(bytes) });
 * - a ChangeError: its status and message; any other failure: 500 "Internal error".
 * Writes nothing and does not use enqueue. Never rejects. Logs nothing.
 */
async function respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void> {
  if (req.method !== "POST") {
    respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
    return;
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  let bytes: Buffer | null;
  try {
    bytes = await readBodyBytes(req, MAX_PDF_BYTES);
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    return;
  }

  if (bytes === null) {
    respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
    return;
  }

  try {
    const lines = await readPdfLines(bytes);
    respond(res, 200, JSON_TYPE, JSON.stringify({ lines }), { "Cache-Control": "no-store" });
  } catch (err) {
    if (err instanceof ChangeError) {
      respond(res, err.status, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}

/**
 * Answers a POST to one of CHANGE_PATHS that has passed the Host, Origin and method checks.
 * Every reply has the extra header "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - `api` is undefined: 404 "Not found";
 * - the token, as in respondToApi: if `path` starts with "/api/agent/" and api.agentToken !==
 *   undefined, req.headers.authorization must pass isAllowedToken with api.agentToken; every
 *   other case with api.token. Else 401 "Unauthorized";
 * - an agent path while api.agentToken is undefined: 404 "Not found";
 * - only now read the body with readBody(req, MAX_BODY_BYTES), or MAX_IMPORT_BODY_BYTES for
 *   "/api/import/save"; null: 413 "Request too large";
 * - applyChange(api.dir, path, body): reply with its status and body, JSON_TYPE for 200,
 *   TEXT_PLAIN otherwise;
 * - a DataFileError: 500 with its message; any other failure (readBody included): 500
 *   "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToChange(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
  const tokenToUse = isAgentPath ? api.agentToken! : api.token;

  if (!isAllowedToken(req.headers.authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (path.startsWith("/api/agent/") && api.agentToken === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body: string | null;
  try {
    body = await readBody(req, path === "/api/import/save" ? MAX_IMPORT_BODY_BYTES : MAX_BODY_BYTES);
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    return;
  }

  if (body === null) {
    respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
    return;
  }

  try {
    const result = await applyChange(api.dir, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch (err) {
    if (err instanceof DataFileError) {
      respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}

/**
 * Answers a request to one of CHAT_ROUTES that has passed the Host and Origin checks. Every
 * reply is sent with respond() and the extra header "Cache-Control": "no-store"; errors are
 * TEXT_PLAIN. In order:
 * - the method: a "GET" route accepts GET and HEAD, a "POST" route only POST. Otherwise 405
 *   "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.token (the dashboard's; the
 *   agent's token is refused): else 401 "Unauthorized";
 * - api.chat is undefined: 404 "Not found";
 * - for a POST route only, now read the body with readBody(req, MAX_BODY_BYTES); null: 413
 *   "Request too large" (a GET route passes "" on);
 * - applyChatRequest(api.chat, path, body): reply with its status and body, JSON_TYPE for 200,
 *   TEXT_PLAIN otherwise;
 * - any failure: 500 "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToChat(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  const method = req.method;
  const routeMethod = CHAT_ROUTES.get(path);

  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
      return;
    }
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.chat === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body = "";
  if (routeMethod === "POST") {
    let read: string | null;
    try {
      read = await readBody(req, MAX_BODY_BYTES);
    } catch {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      return;
    }
    if (read === null) {
      respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
      return;
    }
    body = read;
  }

  try {
    const result = await applyChatRequest(api.chat, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}

/**
 * Answers a request to one of BANK_ROUTES that has passed the Host and Origin checks, exactly like
 * respondToChat above (same order, limits, headers and error forms), with BANK_ROUTES, api.banks in
 * place of api.chat, and applyBankRequest(api.banks, path, body): method (405 with Allow "GET, HEAD"
 * or "POST"); api undefined: 404; the dashboard token api.token (the agent's is refused): 401;
 * api.banks undefined: 404 "Not found"; POST only: readBody(req, MAX_BODY_BYTES), null: 413
 * "Request too large"; reply with applyBankRequest's status and body (JSON_TYPE for 200, else
 * TEXT_PLAIN); any failure: 500 "Internal error". Every reply has "Cache-Control": "no-store".
 * Never rejects. Logs nothing.
 */
async function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  const method = req.method;
  const routeMethod = BANK_ROUTES.get(path);

  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
      return;
    }
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.banks === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body = "";
  if (routeMethod === "POST") {
    let read: string | null;
    try {
      read = await readBody(req, MAX_BODY_BYTES);
    } catch {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      return;
    }
    if (read === null) {
      respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
      return;
    }
    body = read;
  }

  try {
    const result = await applyBankRequest(api.banks, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}

/**
 * Answers a request to AGENT_CONNECTIONS_PATH, the only one of AGENT_BANK_ROUTES, that has passed
 * the Host and Origin checks. Every reply is sent with respond() and the extra header
 * "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - the method: GET and HEAD only, else 405 "Method not allowed" with "Allow: GET, HEAD";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.agentToken, or with api.token when
 *   agentToken is undefined: else 401 "Unauthorized" (so the dashboard's token is refused);
 * - api.agentToken is undefined: 404 "Not found";
 * - `query` (the text after "?", or "") is not "": 400 "Invalid input"; else 200, JSON_TYPE,
 *   JSON.stringify(bankConnectionsReport(api.banks)). api.banks may be undefined (sample mode)
 *   and that is not an error;
 * - any failure: 500 "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToAgentBanks(
  req: IncomingMessage,
  res: ServerResponse,
  query: string,
  api: ApiOptions | undefined,
): Promise<void> {
  // Method check
  if (req.method !== "GET" && req.method !== "HEAD") {
    respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
    return;
  }

  // api is undefined
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  // Authorization check
  const tokenToUse = api.agentToken !== undefined ? api.agentToken : api.token;
  if (!isAllowedToken(req.headers.authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  // api.agentToken is undefined
  if (api.agentToken === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  try {
    if (query !== "") {
      respond(res, 400, TEXT_PLAIN, "Invalid input", { "Cache-Control": "no-store" });
      return;
    }
    const report = bankConnectionsReport(api.banks);
    respond(res, 200, JSON_TYPE, JSON.stringify(report), { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}

// FACTORY:BEGIN respond-to-email
/**
 * Answers a request to one of EMAIL_ROUTES that has passed the Host and Origin checks, exactly like
 * respondToBanks: the method (405 "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST");
 * `api` undefined: 404; the dashboard token api.token (the agent's is refused): 401 "Unauthorized";
 * api.email undefined: 404 "Not found"; POST only: readBody(req, MAX_BODY_BYTES), null: 413
 * "Request too large"; reply with applyEmailRequest(api.email, path, body)'s status and body
 * (JSON_TYPE for 200, else TEXT_PLAIN); any failure: 500 "Internal error". Every reply has
 * "Cache-Control": "no-store". Never rejects. Logs nothing.
 */
async function respondToEmail(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  const method = req.method;
  const routeMethod = EMAIL_ROUTES.get(path);

  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
      return;
    }
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.email === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body = "";
  if (routeMethod === "POST") {
    let read: string | null;
    try {
      read = await readBody(req, MAX_BODY_BYTES);
    } catch {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      return;
    }
    if (read === null) {
      respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
      return;
    }
    body = read;
  }

  try {
    const result = await applyEmailRequest(api.email, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}
// FACTORY:END respond-to-email

// FACTORY:BEGIN respond-to-agent-email
/**
 * Answers a request to one of AGENT_EMAIL_ROUTES that has passed the Host and Origin checks,
 * exactly like respondToAgentBanks: a method other than GET or HEAD: 405 with "Allow: GET, HEAD";
 * `api` undefined: 404; the token must be api.agentToken (when api.agentToken is undefined the
 * path is not an agent path: the dashboard token is checked and the answer is then 404); else 401
 * "Unauthorized"; api.email undefined: 404 "Not found"; reply with readAgentEmail(api.email,
 * path, query)'s status and body (JSON_TYPE for 200, else TEXT_PLAIN); any failure: 500
 * "Internal error". Every reply has "Cache-Control": "no-store". Never rejects. Logs nothing.
 */
async function respondToAgentEmail(req: IncomingMessage, res: ServerResponse, path: string, query: string, api: ApiOptions | undefined): Promise<void> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
    return;
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  const tokenToUse = api.agentToken !== undefined ? api.agentToken : api.token;
  if (!isAllowedToken(req.headers.authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.agentToken === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (api.email === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  try {
    const result = await readAgentEmail(api.email, path, query);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}
// FACTORY:END respond-to-agent-email

/**
 * Serves one request. Checks, in order:
 * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
 * 2. A path in AGENT_BANK_ROUTES is answered by respondToAgentBanks (and one in BANK_ROUTES by
 *    respondToBanks). The path PDF_PATH is answered by respondToPdf. If the path (req.url up to the first "?") is in CHANGE_PATHS: a method other than POST is
 *    405 "Method not allowed" with "Allow: POST"; a POST is answered by
 *    respondToChange(req, res, path, options.api), and nothing below applies.
 *    Otherwise a method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
 * 3. Drop everything from the first "?" in req.url. If that path is "/api" or starts with
 *    "/api/", answer with respondToApi (given req.headers.authorization and options.api) and
 *    never look it up as a file.
 * 4. Otherwise resolve it with resolveStaticPath. A null result, a missing file or a directory
 *    (error codes ENOENT, EISDIR, ENOTDIR, ENAMETOOLONG): 404 "Not found". Any other read
 *    error: 500 "Internal error".
 * 5. Otherwise 200 with the file's bytes and contentTypeFor its path.
 * Error bodies are exactly those words as TEXT_PLAIN and never include a path or error
 * details. Every response is sent with respond(). Never rejects: any unexpected
 * exception becomes 500 "Internal error", and if even that cannot be sent the response
 * is destroyed. Logs nothing that came from the request.
 * respondToApi is also given the query: the text after the first "?" in req.url, or "".
 */
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string; api?: ApiOptions },
): Promise<void> {
  try {
    if (!isAllowedHost(req.headers.host, options.port) || !isAllowedOrigin(req.headers.origin, options.port)) {
      respond(res, 403, TEXT_PLAIN, "Forbidden");
      return;
    }

    const rawUrl = req.url ?? "";
    const queryIndex = rawUrl.indexOf("?");
    const pathWithoutQuery = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
    const query = queryIndex === -1 ? "" : rawUrl.slice(queryIndex + 1);

    if (pathWithoutQuery === PDF_PATH) {
      await respondToPdf(req, res, options.api);
      return;
    }

    if (CHAT_ROUTES.has(pathWithoutQuery)) {
      await respondToChat(req, res, pathWithoutQuery, options.api);
      return;
    }

    if (BANK_ROUTES.has(pathWithoutQuery)) {
      await respondToBanks(req, res, pathWithoutQuery, options.api);
      return;
    }

    if (EMAIL_ROUTES.has(pathWithoutQuery)) {
      await respondToEmail(req, res, pathWithoutQuery, options.api);
      return;
    }

    if (AGENT_EMAIL_ROUTES.has(pathWithoutQuery)) {
      await respondToAgentEmail(req, res, pathWithoutQuery, query, options.api);
      return;
    }

    if (AGENT_BANK_ROUTES.has(pathWithoutQuery)) {
      await respondToAgentBanks(req, res, query, options.api);
      return;
    }

    if (CHANGE_PATHS.has(pathWithoutQuery)) {
      if (req.method !== "POST") {
        respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST" });
        return;
      }
      await respondToChange(req, res, pathWithoutQuery, options.api);
      return;
    }

    const method = req.method;
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD" });
      return;
    }

    if (pathWithoutQuery === "/api" || pathWithoutQuery.startsWith("/api/")) {
      await respondToApi(res, pathWithoutQuery, query, req.headers.authorization, options.api);
      return;
    }

    const staticPath = resolveStaticPath(options.webRoot, pathWithoutQuery);

    if (staticPath === null) {
      respond(res, 404, TEXT_PLAIN, "Not found");
      return;
    }

    let stats: { isFile: () => boolean };
    try {
      stats = await stat(staticPath);
    } catch (err) {
      if (
        err instanceof Error &&
        "code" in err &&
        (err.code === "ENOENT" || err.code === "EISDIR" || err.code === "ENOTDIR" || err.code === "ENAMETOOLONG")
      ) {
        respond(res, 404, TEXT_PLAIN, "Not found");
        return;
      }
      respond(res, 500, TEXT_PLAIN, "Internal error");
      return;
    }

    if (!stats.isFile()) {
      respond(res, 404, TEXT_PLAIN, "Not found");
      return;
    }

    const fileContent = await readFile(staticPath);
    const contentType = contentTypeFor(staticPath);
    respond(res, 200, contentType, fileContent);
  } catch (err) {
    try {
      respond(res, 500, TEXT_PLAIN, "Internal error");
    } catch {
      res.destroy();
    }
  }
}

/**
 * Starts the dashboard server, always bound to SERVER_HOST. `options.port` 0 picks a
 * free port; the actual port is what handleRequest is given for its Host and Origin
 * checks. handleRequest is also given `options.webRoot` and `options.api` (without `api`,
 * /api answers 404). Reads no data while starting. Resolves once listening, with `host` and
 * `port` read from the listening socket and `url` "http://127.0.0.1:<port>" (never with a
 * token). close() stops listening, also ends all open connections, and resolves when the
 * server has closed.
 * Rejects with an Error:
 * - <webRoot>/index.html is not an existing file:
 *   'The dashboard is not built. Run "npm start" from the project folder.'
 * - listen fails with EADDRINUSE:
 *   "Port <port> is already in use. Close the other program or set FINAPP_PORT."
 * - any other listen error: that error, unchanged.
 */
export async function startServer(options: {
  port: number;
  webRoot: string;
  api?: ApiOptions;
}): Promise<RunningServer> {
  // Check that webRoot/index.html exists and is a file
  const indexPath = join(options.webRoot, "index.html");
  try {
    const stats = await stat(indexPath);
    if (!stats.isFile()) {
      throw new Error('The dashboard is not built. Run "npm start" from the project folder.');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'The dashboard is not built. Run "npm start" from the project folder.') {
      throw err;
    }
    throw new Error('The dashboard is not built. Run "npm start" from the project folder.');
  }

  return new Promise<RunningServer>((resolve, reject) => {
    let port = options.port;
    const server = createServer((req, res) => {
      handleRequest(req, res, { port, webRoot: options.webRoot, api: options.api });
    });

    const errorHandler = (err: Error) => {
      if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
        reject(new Error(`Port ${options.port} is already in use. Close the other program or set FINAPP_PORT.`));
      } else {
        reject(err);
      }
    };

    server.on("error", errorHandler);

    server.listen(options.port, SERVER_HOST, () => {
      const addr = server.address();
      server.removeListener("error", errorHandler);

      let host: string;
      if (typeof addr === "string") {
        host = addr;
      } else if (addr !== null) {
        host = addr.address;
        port = addr.port;
      } else {
        host = SERVER_HOST;
      }

      const runningServer: RunningServer = {
        host,
        port,
        url: `http://127.0.0.1:${port}`,
        close: async () => {
          await new Promise<void>((resolveClose) => {
            server.close(() => resolveClose());
            server.closeAllConnections();
          });
        },
      };
      resolve(runningServer);
    });
  });
}
