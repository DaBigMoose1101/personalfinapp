// The /api/agent/ routes and the split between the dashboard's token and the agent's.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type ApiOptions, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "a1".repeat(32);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const NAMES = ["accounts", "transactions", "cash-flow", "money-flow"];
const MARKER = "SECRETMARKER";

const ACCOUNT: Account = {
  id: "a1", name: "Checking é", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null,
};
const TX: Transaction = {
  id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop",
  pending: false, pendingTransactionId: null,
};

let base: string;
let webRoot: string;
let dir: string;
const servers: RunningServer[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-agent-http-"));
  webRoot = join(base, "dist");
  dir = join(base, "sample");
  await mkdir(join(webRoot, "api", "agent"), { recursive: true });
  await writeFile(join(webRoot, "index.html"), "<title>page</title>");
  await writeFile(join(webRoot, "api", "agent", "other"), MARKER);
  await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
  await writeTransactions(dir, "2026-02", [TX]);
});

afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
  await rm(base, { recursive: true, force: true });
});

async function start(api: ApiOptions = { token: TOKEN, agentToken: AGENT, dir }): Promise<RunningServer> {
  const server = await startServer({ port: 0, webRoot, api });
  servers.push(server);
  return server;
}

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(server: RunningServer, path: string, options: { method?: string; headers?: Record<string, string> } = {}): Promise<Reply> {
  return new Promise((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port: server.port, path, method: options.method ?? "GET", headers: options.headers ?? bearer(AGENT), agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    req.on("error", fail);
    req.end();
  });
}

function expectReply(reply: Reply, status: number, type: "json" | "plain"): void {
  expect(reply.status).toBe(status);
  expect(reply.headers["content-type"]).toBe(type === "json" ? "application/json; charset=utf-8" : "text/plain; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
  expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  expect(reply.headers["referrer-policy"]).toBe("no-referrer");
  expect(reply.headers["content-security-policy"]).toContain("default-src 'self'");
  expect(Object.keys(reply.headers).filter((name) => name.startsWith("access-control-"))).toEqual([]);
}

function expectError(reply: Reply, status: number, body: string): void {
  expectReply(reply, status, "plain");
  expect(reply.body).toBe(body);
}

describe("/api/agent", () => {
  it.each(NAMES)("serves %s to the agent token", async (name) => {
    const server = await start();
    const reply = await send(server, `/api/agent/${name}`);
    expectReply(reply, 200, "json");
    expect(reply.headers["content-length"]).toBe(String(Buffer.byteLength(reply.body)));
    expect(JSON.parse(reply.body)).toBeTypeOf("object");
    const head = await send(server, `/api/agent/${name}`, { method: "HEAD" });
    expectReply(head, 200, "json");
    expect(head.body).toBe("");
  });

  it("passes the query on, everything after the first ?", async () => {
    const server = await start();
    const reply = await send(server, "/api/agent/transactions?search=shop&limit=1");
    expect(JSON.parse(reply.body).total).toBe(1);
    expect(JSON.parse((await send(server, "/api/agent/transactions?search=a?b")).body).total).toBe(0);
  });

  it.each<[string, Record<string, string>]>([
    ["no token", {}],
    ["the dashboard token", bearer(TOKEN)],
    ["a wrong token", bearer("1".repeat(64))],
    ["a prefix of the agent token", bearer(AGENT.slice(0, 32))],
  ])("answers 401 to %s", async (_name, headers) => {
    const server = await start();
    for (const path of ["/api/agent/accounts", "/api/agent/nothing", "/api/agent/", `/api/agent/accounts?token=${AGENT}`]) {
      expectError(await send(server, path, { headers }), 401, "Unauthorized");
    }
  });

  it("does not let the agent token open any other /api path", async () => {
    const server = await start();
    for (const path of ["/api", "/api/", "/api/overview", "/api/agent", "/api/agentx", "/api/other"]) {
      expectError(await send(server, path), 401, "Unauthorized");
    }
    expectReply(await send(server, "/api/overview", { headers: bearer(TOKEN) }), 200, "json");
    expectError(await send(server, "/api/agent", { headers: bearer(TOKEN) }), 404, "Not found");
  });

  it("does not treat dot segments or encodings as a way out", async () => {
    const server = await start();
    for (const path of ["/api/agent/../overview", "/api/agent/%2e%2e/overview", "/api/agent/..%2foverview", "/api/agent/other"]) {
      expectError(await send(server, path), 404, "Not found");
    }
  });

  it("opens no agent path when the agent token is empty", async () => {
    const server = await start({ token: TOKEN, agentToken: "", dir });
    expectError(await send(server, "/api/agent/accounts", { headers: { Authorization: "Bearer " } }), 401, "Unauthorized");
    expectError(await send(server, "/api/agent/accounts", { headers: bearer(TOKEN) }), 401, "Unauthorized");
  });

  it("behaves as before without an agent token", async () => {
    const server = await start({ token: TOKEN, dir });
    expectError(await send(server, "/api/agent/accounts", { headers: bearer(TOKEN) }), 404, "Not found");
    expectError(await send(server, "/api/agent/accounts"), 401, "Unauthorized");
  });

  it("answers 404 to an unknown name and 400 to bad input, without echoing it", async () => {
    const server = await start();
    expectError(await send(server, "/api/agent/nothing"), 404, "Not found");
    expectError(await send(server, `/api/agent/transactions?from=${MARKER}`), 400, "Invalid input: from");
    expectError(await send(server, `/api/agent/accounts?${MARKER}=1`), 400, "Invalid input");
    expectError(await send(server, `/api/agent/transactions?accountId=${MARKER}`), 400, "No account has that id");
  });

  it("checks Host, Origin and method first", async () => {
    const server = await start();
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }, { Origin: "null" }] as Record<string, string>[]) {
      const reply = await send(server, "/api/agent/accounts", { headers: { ...bearer(AGENT), ...extra } });
      expect([reply.status, reply.body]).toEqual([403, "Forbidden"]);
    }
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const reply = await send(server, "/api/agent/accounts", { method });
      expect([reply.status, reply.body]).toEqual([405, "Method not allowed"]);
    }
  });

  it("answers 500 for damaged data without the file's contents", async () => {
    await writeFile(join(dir, "accounts.json"), `[{"id":"${MARKER}"}]`);
    const reply = await send(await start(), "/api/agent/accounts");
    expectError(reply, 500, "accounts.json is damaged: invalid value at 0.name");
    expect(JSON.stringify(reply)).not.toContain(MARKER);
  });

  it("answers a bare 500 for any other failure", async () => {
    await mkdir(join(dir, "labels.json"));
    expectError(await send(await start(), "/api/agent/money-flow"), 500, "Internal error");
  });
});
