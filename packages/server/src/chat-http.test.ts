// AC10: the four chat routes, with a hand-made chat.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatState } from "@finapp/shared/chat";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyChatRequest } from "./chat-api.ts";
import { ChatError, type Chat } from "./chat.ts";
import { startServer, type RunningServer } from "./server.ts";

const TOKEN = "a1".repeat(32);
const AGENT_TOKEN = "b2".repeat(32);
const STATE: ChatState = { agent: "claude", status: "working", messages: [{ role: "user", text: "é" }], error: null };

const chat = {
  state: vi.fn(() => STATE),
  select: vi.fn((_agent: string) => STATE),
  send: vi.fn((_text: string, _agent: string) => STATE),
  stop: vi.fn(() => STATE),
  reset: vi.fn(async () => STATE),
  close: vi.fn(async () => {}),
} satisfies Chat;

let base: string;
let server: RunningServer;
let bare: RunningServer;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-chat-http-"));
  await mkdir(join(base, "dist"));
  await writeFile(join(base, "dist", "index.html"), "x");
  const webRoot = join(base, "dist");
  server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base, chat } });
  bare = await startServer({ port: 0, webRoot, api: { token: TOKEN, dir: base } });
});
afterAll(async () => {
  await server.close();
  await bare.close();
  await rm(base, { recursive: true, force: true });
});
beforeEach(() => vi.clearAllMocks());

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
function call(
  path: string,
  options: { method?: string; token?: string | null; body?: string; headers?: Record<string, string>; on?: RunningServer } = {},
): Promise<Reply> {
  const token = options.token === undefined ? TOKEN : options.token;
  const headers = { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...options.headers };
  return new Promise((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port: (options.on ?? server).port, path, method: options.method ?? "GET", headers, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
      },
    );
    req.on("error", fail);
    req.end(options.body);
  });
}
const post = (path: string, body: unknown, options = {}) =>
  call(path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), ...options });

const ROUTES = [
  ["GET", "/api/chat", undefined],
  ["POST", "/api/chat/send", { text: "hi", agent: "claude" }],
  ["POST", "/api/chat/stop", {}],
  ["POST", "/api/chat/new", {}],
  ["POST", "/api/chat/agent", { agent: "gemini" }],
] as const;
const nothingCalled = () => {
  for (const fn of [chat.state, chat.select, chat.send, chat.stop, chat.reset]) expect(fn).not.toHaveBeenCalled();
};

describe.each(ROUTES)("%s %s", (method, path, body) => {
  const options = { method, body: body === undefined ? undefined : JSON.stringify(body) };

  it("answers with the state, no-store", async () => {
    const reply = await call(path, options);
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual(STATE);
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  });

  it.each([["no", null], ["the agent's", AGENT_TOKEN], ["a wrong", "c3".repeat(32)]])("refuses %s token", async (_n, token) => {
    const reply = await call(path, { ...options, token });
    expect(reply.status).toBe(401);
    expect(reply.body).toBe("Unauthorized");
    expect(reply.headers["cache-control"]).toBe("no-store");
    nothingCalled();
  });

  it("refuses a wrong Host or Origin", async () => {
    for (const headers of [{ Host: "evil.com" }, { Origin: "http://evil.com" }] as Record<string, string>[]) {
      expect((await call(path, { ...options, headers })).status).toBe(403);
    }
    nothingCalled();
  });

  it("refuses another method", async () => {
    const reply = await call(path, { method: method === "GET" ? "POST" : "GET" });
    expect(reply.status).toBe(405);
    expect(reply.headers.allow).toBe(method === "GET" ? "GET, HEAD" : "POST");
    expect((await call(path, { method: "DELETE" })).status).toBe(405);
    nothingCalled();
  });

  it("is 404 without a chat", async () => {
    const reply = await call(path, { ...options, on: bare });
    expect(reply.status).toBe(404);
    expect(reply.body).toBe("Not found");
    expect(reply.headers["cache-control"]).toBe("no-store");
  });
});

describe("chat bodies and errors", () => {
  it("passes the trimmed text to send", async () => {
    await post("/api/chat/send", { text: "  hi  ", agent: "gemini" });
    expect(chat.send).toHaveBeenCalledWith("hi", "gemini");
  });

  it.each([
    ["not json SECRET", "Invalid input"],
    ['"SECRET"', "Invalid input"],
    ['{"text":""}', "Invalid input: text"],
    ['{"text":7}', "Invalid input: text"],
    [JSON.stringify({ text: "S".repeat(4001) }), "Invalid input: text"],
    ['{"text":"a","agent":"claude","SECRET":1}', "Invalid input"],
  ])("answers 400 to %s without echoing it", async (body, message) => {
    const reply = await post("/api/chat/send", body);
    expect(reply.status).toBe(400);
    expect(reply.body).toBe(message);
    nothingCalled();
  });

  it.each(["/api/chat/stop", "/api/chat/new"])("%s wants an empty object", async (path) => {
    for (const body of ["", "[]", '{"x":1}']) expect((await post(path, body)).status).toBe(400);
    nothingCalled();
  });

  it("answers 413 to a body over 256 KB", async () => {
    const reply = await post("/api/chat/send", "a".repeat(256 * 1024 + 1));
    expect(reply.status).toBe(413);
    nothingCalled();
  });

  it("answers 409 with the chat's message", async () => {
    chat.send.mockImplementationOnce(() => { throw new ChatError("busy now", 409); });
    const reply = await post("/api/chat/send", { text: "hi", agent: "claude" });
    expect(reply.status).toBe(409);
    expect(reply.body).toBe("busy now");
    expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
  });

  it("answers 500 without details to any other failure", async () => {
    chat.stop.mockImplementationOnce(() => { throw new Error("SECRET"); });
    const reply = await post("/api/chat/stop", {});
    expect(reply.status).toBe(500);
    expect(reply.body).toBe("Internal error");
  });

  it("applyChatRequest answers 404 to another path", async () => {
    await expect(applyChatRequest(chat, "/api/chat/other", "{}")).resolves.toEqual({ status: 404, body: "Not found" });
  });
});

describe("POST /api/chat/agent (020 AC11)", () => {
  it("chooses the agent and answers with the state", async () => {
    const reply = await post("/api/chat/agent", { agent: "gemini" });
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual(STATE);
    expect(chat.select).toHaveBeenCalledWith("gemini");
  });

  it.each([
    { agent: "MARK_SECRET" }, { agent: "codex" }, { agent: "grok" }, { agent: "Claude" }, { agent: "" }, { agent: 1 }, {},
    { agent: "gemini", MARK_SECRET: 1 }, [], "null",
  ])("refuses %j without echoing it", async (body) => {
    const reply = await post("/api/chat/agent", body);
    expect(reply.status).toBe(400);
    expect(reply.body).toBe("Invalid input: agent");
    nothingCalled();
  });

  it("refuses text that is not JSON", async () => {
    const reply = await post("/api/chat/agent", "MARK_SECRET");
    expect(reply.status).toBe(400);
    expect(reply.body).toBe("Invalid input");
    nothingCalled();
  });

  it("passes on the chat's refusal", async () => {
    chat.select.mockImplementationOnce(() => { throw new ChatError("Start a new chat to change the agent."); });
    const reply = await post("/api/chat/agent", { agent: "gemini" });
    expect([reply.status, reply.body]).toEqual([409, "Start a new chat to change the agent."]);
  });

  it("refuses GET, no token and the agent's token", async () => {
    expect((await call("/api/chat/agent")).status).toBe(405);
    for (const token of [null, AGENT_TOKEN]) {
      expect((await post("/api/chat/agent", { agent: "gemini" }, { token })).status).toBe(401);
    }
    nothingCalled();
  });
});

describe("POST /api/chat/send names the agent (020)", () => {
  it.each([{ text: "hi" }, { text: "hi", agent: "codex" }, { text: "hi", agent: null }])("refuses %j", async (body) => {
    const reply = await post("/api/chat/send", body);
    expect([reply.status, reply.body]).toEqual([400, "Invalid input: agent"]);
    expect(chat.send).not.toHaveBeenCalled();
  });
});
