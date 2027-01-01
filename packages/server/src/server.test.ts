import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from "node:http";
import { connect, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleRequest, startServer, type RunningServer } from "./server.ts";

const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const INDEX = "<!doctype html><title>test page</title>é";
const SCRIPT = "console.log('hi');\n";
const SECRET = "TOP-SECRET-OUTSIDE-ROOT";

let base: string;
let webRoot: string;
let server: RunningServer;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-server-"));
  webRoot = join(base, "dist");
  await mkdir(join(webRoot, "assets"), { recursive: true });
  await writeFile(join(webRoot, "index.html"), INDEX);
  await writeFile(join(webRoot, "assets", "app.js"), SCRIPT);
  await writeFile(join(webRoot, ".env"), SECRET);
  await writeFile(join(base, "package.json"), SECRET);
  // A link to itself cannot be read (ELOOP), even by root: stands for "other read errors".
  await symlink("loop.js", join(webRoot, "loop.js"));
});

afterAll(async () => {
  await server?.close();
  await rm(base, { recursive: true, force: true });
});

async function running(): Promise<RunningServer> {
  server ??= await startServer({ port: 0, webRoot });
  return server;
}

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

/** node:http sends the path and Host exactly as given, unlike fetch. */
async function send(
  path: string,
  options: { method?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
  const { port } = await running();
  return new Promise((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }),
        );
      },
    );
    req.on("error", fail);
    req.end();
  });
}

function expectSecurityHeaders(headers: IncomingHttpHeaders): void {
  expect(headers["content-security-policy"]).toBe(CSP);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["cache-control"]).toBe("no-cache");
  expect(Object.keys(headers).filter((name) => name.startsWith("access-control-"))).toEqual([]);
}

function expectError(reply: Reply, status: number, body: string): void {
  expect(reply.status).toBe(status);
  expect(reply.body).toBe(body);
  expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expectSecurityHeaders(reply.headers);
}

describe("handleRequest: files", () => {
  it("serves index.html at / with its type, length and security headers", async () => {
    const reply = await send("/");
    expect(reply.status).toBe(200);
    expect(reply.body).toBe(INDEX);
    expect(reply.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(reply.headers["content-length"]).toBe(String(Buffer.byteLength(INDEX)));
    expectSecurityHeaders(reply.headers);
  });

  it("serves an asset and ignores the query string", async () => {
    for (const path of ["/assets/app.js", "/assets/app.js?v=1", "/assets/app.js?a=?&b=/../.."]) {
      const reply = await send(path);
      expect(reply.status).toBe(200);
      expect(reply.body).toBe(SCRIPT);
      expect(reply.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    }
  });

  it.each([
    "/nope", "/assets", "/assets/", "/index.html/x", `/${"a".repeat(1000)}`,
    "/../package.json", "/%2e%2e/package.json", "/..%2fpackage.json", "/%00", "/%zz", "/.env",
    "http://127.0.0.1/", "*",
  ])("answers 404 to %s without revealing anything", async (path) => {
    expectError(await send(path), 404, "Not found");
  });

  it("answers 500 without details when a file cannot be read", async () => {
    expectError(await send("/loop.js"), 500, "Internal error");
  });
});

describe("handleRequest: methods", () => {
  it("answers HEAD with the GET headers and no body", async () => {
    const reply = await send("/", { method: "HEAD" });
    expect(reply.status).toBe(200);
    expect(reply.body).toBe("");
    expect(reply.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(reply.headers["content-length"]).toBe(String(Buffer.byteLength(INDEX)));
    expectSecurityHeaders(reply.headers);
  });

  it("answers HEAD on a missing file with 404 and no body", async () => {
    const reply = await send("/nope", { method: "HEAD" });
    expect(reply.status).toBe(404);
    expect(reply.body).toBe("");
  });

  it.each(["POST", "PUT", "DELETE", "PATCH", "OPTIONS"])("answers 405 to %s", async (method) => {
    const reply = await send("/", { method });
    expectError(reply, 405, "Method not allowed");
    expect(reply.headers.allow).toBe("GET, HEAD");
  });
});

describe("handleRequest: Host and Origin", () => {
  it("allows both local host names and origins", async () => {
    const { port } = await running();
    for (const name of ["127.0.0.1", "localhost", "LocalHost"]) {
      expect((await send("/", { headers: { Host: `${name}:${port}` } })).status).toBe(200);
    }
    for (const name of ["127.0.0.1", "localhost"]) {
      const reply = await send("/", { headers: { Origin: `http://${name}:${port}` } });
      expect(reply.status).toBe(200);
      expectSecurityHeaders(reply.headers);
    }
  });

  it("refuses a wrong Host", async () => {
    const { port } = await running();
    for (const host of ["evil.com", `evil.com:${port}`, "localhost", `localhost:${port + 1}`, `localhost:${port}.evil.com`]) {
      expectError(await send("/", { headers: { Host: host } }), 403, "Forbidden");
    }
  });

  it("refuses a request with no Host header", async () => {
    const { port } = await running();
    const reply = await new Promise<string>((done, fail) => {
      let data = "";
      const socket = connect({ host: "127.0.0.1", port }, () => socket.write("GET / HTTP/1.0\r\n\r\n"));
      socket.on("data", (chunk) => (data += chunk));
      socket.on("end", () => done(data));
      socket.on("error", fail);
    });
    expect(reply.split("\r\n")[0]).toBe("HTTP/1.1 403 Forbidden");
    expect(reply.endsWith("\r\n\r\nForbidden")).toBe(true);
  });

  it("refuses a foreign or null Origin", async () => {
    const { port } = await running();
    for (const origin of ["null", "http://evil.com", `https://localhost:${port}`, ""]) {
      expectError(await send("/", { headers: { Origin: origin } }), 403, "Forbidden");
    }
  });

  it("checks Host and Origin before the method and the path", async () => {
    expectError(await send("/nope", { method: "POST", headers: { Host: "evil.com" } }), 403, "Forbidden");
  });
});

describe("handleRequest: never rejects", () => {
  it("turns an unexpected exception into a bare 500", async () => {
    const req = {
      method: "GET",
      url: "/",
      get headers(): never {
        throw new Error(SECRET);
      },
    } as unknown as IncomingMessage;
    const sent: { status?: number; body?: string } = {};
    const res = {
      headersSent: false,
      writeHead(status: number) {
        sent.status = status;
        return this;
      },
      setHeader() {},
      end(body: unknown) {
        sent.body = String(body);
      },
      destroy() {},
    } as unknown as ServerResponse;
    await expect(handleRequest(req, res, { port: 4827, webRoot })).resolves.toBeUndefined();
    expect(sent).toEqual({ status: 500, body: "Internal error" });
  });

  it("destroys the response when nothing can be sent", async () => {
    let destroyed = false;
    const fail = (): never => {
      throw new Error("broken socket");
    };
    const res = {
      headersSent: false,
      writeHead: fail,
      setHeader: fail,
      end: fail,
      destroy() {
        destroyed = true;
      },
    } as unknown as ServerResponse;
    const req = { method: "POST", url: "/", headers: { host: "localhost:4827" } } as unknown as IncomingMessage;
    await expect(handleRequest(req, res, { port: 4827, webRoot })).resolves.toBeUndefined();
    expect(destroyed).toBe(true);
  });
});

/** Resolves true if something accepts a connection there. */
function canConnect(host: string, port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port });
    socket.setTimeout(1000, () => {
      socket.destroy();
      done(false);
    });
    socket.on("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.on("error", () => done(false));
  });
}

describe("startServer", () => {
  it("listens on 127.0.0.1 only and reports the real port", async () => {
    const own = await startServer({ port: 0, webRoot });
    try {
      expect(own.host).toBe("127.0.0.1");
      expect(own.port).toBeGreaterThan(0);
      expect(own.url).toBe(`http://127.0.0.1:${own.port}`);
      expect(await canConnect("127.0.0.1", own.port)).toBe(true);
      // Both would connect if the server listened on every address.
      expect(await canConnect("127.0.0.2", own.port)).toBe(false);
      expect(await canConnect("::1", own.port)).toBe(false);
    } finally {
      await own.close();
    }
  });

  it("closes even with an open connection", async () => {
    const own = await startServer({ port: 0, webRoot });
    const socket = connect({ host: "127.0.0.1", port: own.port });
    await new Promise<void>((done) => socket.on("connect", () => done()));
    socket.on("error", () => {});
    socket.write("GET / HTTP/1.1\r\n");
    const closed = new Promise<void>((done) => socket.on("close", () => done()));
    await own.close();
    await closed;
    expect(await canConnect("127.0.0.1", own.port)).toBe(false);
  });

  it("says when the dashboard is not built", async () => {
    const message = 'The dashboard is not built. Run "npm start" from the project folder.';
    await expect(startServer({ port: 0, webRoot: join(base, "missing") })).rejects.toThrow(new Error(message));
    await expect(startServer({ port: 0, webRoot: join(webRoot, "assets") })).rejects.toThrow(new Error(message));
  });

  it("says when the port is in use", async () => {
    const blocker = createServer();
    await new Promise<void>((done) => blocker.listen(0, "127.0.0.1", done));
    const { port } = blocker.address() as { port: number };
    try {
      await expect(startServer({ port, webRoot })).rejects.toThrow(
        new Error(`Port ${port} is already in use. Close the other program or set FINAPP_PORT.`),
      );
    } finally {
      blocker.close();
    }
  });

  it("passes other listen errors through", async () => {
    await expect(startServer({ port: 70000, webRoot })).rejects.toMatchObject({ code: "ERR_SOCKET_BAD_PORT" });
  });
});

describe("handleRequest: page addresses (023 AC2)", () => {
  it.each(["/analysis", "/account", "/analysis?a=1", "/account?a=%2F..&b=2"])("serves %s like /", async (path) => {
    const root = await send("/");
    const reply = await send(path);
    expect(reply.status).toBe(200);
    expect(reply.body).toBe(INDEX);
    for (const name of ["content-type", "content-length", "content-security-policy", "cache-control"]) {
      expect(reply.headers[name]).toBe(root.headers[name]);
    }
    expectSecurityHeaders(reply.headers);
    const head = await send(path, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.body).toBe("");
    expect(head.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(head.headers["content-length"]).toBe(String(Buffer.byteLength(INDEX)));
    expectSecurityHeaders(head.headers);
  });

  it.each(["/analysis/", "/Analysis", "/analysis/x", "/nope"])("is 404 for %s", async (path) => {
    expectError(await send(path), 404, "Not found");
  });

  it("refuses POST and a wrong Host", async () => {
    for (const path of ["/analysis", "/account"]) {
      expect((await send(path)).status).toBe(200);
      const post = await send(path, { method: "POST" });
      expectError(post, 405, "Method not allowed");
      expect(post.headers.allow).toBe("GET, HEAD");
      expectError(await send(path, { headers: { Host: "evil.example" } }), 403, "Forbidden");
    }
  });
});
