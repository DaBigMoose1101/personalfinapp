import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError, fetchReport, sendChange } from "./app-client.ts";

const TOKEN = "c3".repeat(32);
const NOT_RUNNING = "Personal Finance isn't running. Run npm start in the project folder, then try again.";
const TOO_SLOW = "Personal Finance took too long to answer. Try again.";
const UNEXPECTED = "Personal Finance gave an unexpected answer.";

let dir: string;
const servers: Server[] = [];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-client-"));
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
  await rm(dir, { recursive: true, force: true });
});

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

/** A stand-in app. Returns its port and the requests it saw. */
async function app(handler: Handler) {
  const seen: { url: string; authorization: string | undefined; method: string | undefined }[] = [];
  const server = createServer((req, res) => {
    seen.push({ url: req.url ?? "", authorization: req.headers.authorization, method: req.method });
    handler(req, res);
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  return { server, port, seen };
}

const reply = (status: number, body: string): Handler => (_req, res) => {
  res.writeHead(status, { "Content-Type": status === 200 ? "application/json; charset=utf-8" : "text/plain" });
  res.end(body);
};

const session = (value: unknown) =>
  writeFile(join(dir, "agent-session.json"), typeof value === "string" ? value : JSON.stringify(value));

async function running(handler: Handler, token = TOKEN) {
  const started = await app(handler);
  await session({ port: started.port, token });
  return started;
}

async function failure(input: Record<string, string | number | undefined> = {}): Promise<string> {
  const error = await fetchReport(dir, "accounts", input).then(
    () => { throw new Error("resolved"); },
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(AppError);
  const { message } = error as AppError;
  expect(message).not.toContain(TOKEN);
  expect(message).not.toContain(dir);
  return message;
}

describe("fetchReport", () => {
  it("sends the token and the defined fields, and resolves to the text", async () => {
    const { seen } = await running(reply(200, '{"a":1}'));
    const text = await fetchReport(dir, "transactions", {
      search: "a&b =c", limit: 5, offset: 0, from: undefined, category: "dining",
    });
    expect(text).toBe('{"a":1}');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.method).toBe("GET");
    expect(seen[0]!.authorization).toBe(`Bearer ${TOKEN}`);
    const url = new URL(seen[0]!.url, "http://x");
    expect(url.pathname).toBe("/api/agent/transactions");
    expect(Object.fromEntries(url.searchParams)).toEqual({ search: "a&b =c", limit: "5", offset: "0", category: "dining" });
    expect(seen[0]!.url).not.toContain(TOKEN);
  });

  it("says it isn't running when there is no session file", async () => {
    expect(await failure()).toBe(NOT_RUNNING);
  });

  it.each([
    ["not json", "not json"],
    ["an empty file", ""],
    ["a bad port", { port: 0, token: TOKEN }],
    ["a port that is a host", { port: "80@evil.example", token: TOKEN }],
    ["a bad token", { port: 4827, token: "x\r\nHost: evil" }],
    ["an extra field", { port: 4827, token: TOKEN, host: "evil.example" }],
  ])("says it isn't running for %s, without a request", async (_name, value) => {
    const spy = vi.spyOn(globalThis, "fetch");
    await session(value);
    expect(await failure()).toBe(NOT_RUNNING);
    expect(spy).not.toHaveBeenCalled();
  });

  it("says it isn't running when nothing is listening", async () => {
    const { server } = await running(reply(200, "{}"));
    await new Promise((done) => server.close(done));
    expect(await failure()).toBe(NOT_RUNNING);
  });

  it("says it isn't running when the connection drops", async () => {
    await running((req) => req.socket.destroy());
    expect(await failure()).toBe(NOT_RUNNING);
  });

  it("says it isn't running on 401", async () => {
    await running(reply(401, "Unauthorized"));
    expect(await failure()).toBe(NOT_RUNNING);
  });

  it("gives up after 10 seconds", async () => {
    const short = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => short(100));
    await running(() => {});
    expect(await failure()).toBe(TOO_SLOW);
    expect(spy).toHaveBeenCalledWith(10_000);
  });

  it("gives up when the body never ends", async () => {
    const short = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => short(200));
    await running((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write("{");
    });
    expect(await failure()).toBe(TOO_SLOW);
  });

  it.each([400, 500])("passes on the text of a %i, at most 200 characters", async (status) => {
    await running(reply(status, "Invalid input: from"));
    expect(await failure()).toBe("Invalid input: from");
    await running(reply(status, "x".repeat(500)));
    expect(await failure()).toBe("x".repeat(200));
  });

  it("does not pass on text that holds the token", async () => {
    await running(reply(400, `you sent Bearer ${TOKEN}`));
    expect(await failure()).toBe(UNEXPECTED);
  });

  it.each([
    [204, ""],
    [403, "Forbidden"],
    [404, "Not found"],
    [405, "Method not allowed"],
    [503, "busy"],
    [200, "<html>another program</html>"],
  ])("calls %i %j unexpected", async (status, body) => {
    await running(reply(status, body));
    expect(await failure()).toBe(UNEXPECTED);
  });

  it("does not follow a redirect", async () => {
    const other = await app(reply(200, "{}"));
    await running((_req, res) => {
      res.writeHead(302, { Location: `http://127.0.0.1:${other.port}/` });
      res.end();
    });
    expect([NOT_RUNNING, UNEXPECTED]).toContain(await failure());
    expect(other.seen).toEqual([]);
  });

  it("reads the session file again on every call", async () => {
    const first = await running(reply(200, '"first"'));
    expect(await fetchReport(dir, "accounts", {})).toBe('"first"');
    await new Promise((done) => {
      first.server.closeAllConnections();
      first.server.close(done);
    });
    const newToken = "d4".repeat(32);
    const second = await running(reply(200, '"second"'), newToken);
    expect(await fetchReport(dir, "accounts", {})).toBe('"second"');
    expect(second.seen[0]!.authorization).toBe(`Bearer ${newToken}`);
  });
});

describe("sendChange", () => {
  async function serve(handler: Handler) {
    const server = createServer(handler);
    servers.push(server);
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as { port: number };
    await writeFile(join(dir, "agent-session.json"), JSON.stringify({ port, token: TOKEN }));
  }
  const failure = () => sendChange(dir, "propose-rule", {}).then(() => null, (e: unknown) => e as Error);

  it("posts JSON with the token and returns the reply's text", async () => {
    let seen: unknown;
    await serve((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        seen = [req.method, req.url, req.headers.authorization, req.headers["content-type"], body];
        res.end('{ "ok" : 1 }');
      });
    });
    expect(await sendChange(dir, "propose-rule", { merchant: "é" })).toBe('{ "ok" : 1 }');
    expect(seen).toEqual(["POST", "/api/agent/propose-rule", `Bearer ${TOKEN}`, "application/json", '{"merchant":"é"}']);
  });

  it.each([
    [401, "Unauthorized", NOT_RUNNING],
    [400, "Invalid input: merchant", "Invalid input: merchant"],
    [500, `oh ${TOKEN}`, UNEXPECTED],
    [413, "Request too large", UNEXPECTED],
    [200, "not json", UNEXPECTED],
  ])("turns %d into a safe message", async (status, body, message) => {
    await serve((_req, res) => res.writeHead(status).end(body));
    const error = await failure();
    expect(error).toBeInstanceOf(AppError);
    expect(error?.message).toBe(message);
  });

  it("does not follow a redirect", async () => {
    let requests = 0;
    await serve((_req, res) => {
      requests++;
      res.writeHead(307, { Location: "/elsewhere" }).end();
    });
    expect((await failure())?.message).toBe(NOT_RUNNING);
    expect(requests).toBe(1);
  });

  it("says the app isn't running without a session, and makes no request", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    expect((await failure())?.message).toBe(NOT_RUNNING);
    expect(spy).not.toHaveBeenCalled();
  });
});
