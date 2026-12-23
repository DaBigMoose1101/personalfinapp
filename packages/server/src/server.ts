import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { SERVER_HOST } from "@finapp/shared";
import { readAgentReport } from "./agent-api.ts";
import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
import { readOverview } from "./overview.ts";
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
 * read, and optionally the agent's token, which opens only /api/agent/.
 */
export type ApiOptions = { token: string; dir: string; agentToken?: string };

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-cache",
};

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

// FACTORY:BEGIN respond-to-api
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
 */
async function respondToApi(
  res: ServerResponse,
  path: string,
  query: string,
  authorization: string | undefined,
  api: ApiOptions | undefined,
): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-api

// FACTORY:BEGIN handle-request
/**
 * Serves one request. Checks, in order:
 * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
 * 2. Method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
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
  throw new Error("not implemented");
}
// FACTORY:END handle-request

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
