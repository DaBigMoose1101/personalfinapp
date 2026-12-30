// AC5, AC10 and AC11: the email routes, over a hand-made Email and then the sample one.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EmailState } from "@finapp/shared/email";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyEmailRequest, emailInboxesReport, readAgentEmail, readEmailReport, searchEmailReport } from "./email-api.ts";
import { createEmail, type Email } from "./email.ts";
import { EmailError, GONE_MESSAGE, REFUSED_MESSAGE, type MailBody } from "./mail-source.ts";
import { createSampleSource } from "./sample-mail.ts";
import { startServer, type RunningServer } from "./server.ts";

const TOKEN = "a1".repeat(32);
const AGENT_TOKEN = "b2".repeat(32);
const ID = "00000000-0000-4000-8000-000000000001";
const STATE: EmailState = {
  sample: false, checking: false, setup: null,
  inboxes: [{ id: ID, name: "Gmail", provider: "gmail", address: "MARKaddress@example.com", status: "ok", checkedAt: "2026-01-01T00:00:00.000Z" }],
};
const MESSAGE: MailBody = {
  messageId: "1-2", receivedAt: "2026-01-02T00:00:00.000Z", attachments: 1, senderName: "Shop 12345678",
  senderAddress: "a@shop.example", subject: "see https://x.example/a", body: "Total $5\nref 87654321 www.x.example", cut: false,
};
const { body: _body, cut: _cut, ...SUMMARY } = MESSAGE;

const email = {
  state: vi.fn(() => STATE),
  connect: vi.fn(async () => STATE),
  check: vi.fn(() => STATE),
  remove: vi.fn(async () => STATE),
  search: vi.fn(async () => ({ total: 3, messages: [SUMMARY] })),
  read: vi.fn(async () => MESSAGE),
  close: vi.fn(async () => {}),
} satisfies Email;

const CONNECT = { provider: "gmail", address: " me@example.com ", password: "abcd efgh\tijkl mnop" };

describe("emailInboxesReport", () => {
  it("never holds an address or provider", () => {
    expect(emailInboxesReport(STATE)).toStrictEqual({
      sample: false, setup: null, inboxes: [{ inboxId: ID, name: "Gmail", status: "ok", checkedAt: "2026-01-01T00:00:00.000Z" }],
    });
  });
});

const untrusted = { senderName: "Shop [number]", senderAddress: "a@shop.example", subject: "see [link]" };

describe("searchEmailReport", () => {
  it("cleans and marks the text as untrusted, and gives the next offset", () => {
    expect(searchEmailReport({ total: 3, messages: [MESSAGE] }, 0)).toStrictEqual({
      total: 3, nextOffset: 1, messages: [{ messageId: "1-2", receivedAt: MESSAGE.receivedAt, attachments: 1, untrusted }],
    });
    expect(searchEmailReport({ total: 3, messages: [SUMMARY] }, 2).nextOffset).toBeNull();
    expect(searchEmailReport({ total: 3, messages: [] }, 9)).toStrictEqual({ total: 3, nextOffset: null, messages: [] });
  });
});

describe("readEmailReport", () => {
  it("cleans the body and says when anything was cut", () => {
    expect(readEmailReport(MESSAGE)).toStrictEqual({
      messageId: "1-2", receivedAt: MESSAGE.receivedAt, attachments: 1, truncated: false,
      untrusted: { ...untrusted, body: "Total $5\nref [number] [link]" },
    });
    expect(readEmailReport({ ...MESSAGE, cut: true }).truncated).toBe(true);
    const long = readEmailReport({ ...MESSAGE, body: "é".repeat(20_001) });
    expect(long.truncated).toBe(true);
    expect(Array.from(long.untrusted.body)).toHaveLength(20_000);
  });
});

describe("applyEmailRequest", () => {
  beforeEach(() => vi.clearAllMocks());
  it("passes the checked input on", async () => {
    await expect(applyEmailRequest(email, "/api/email/connect", JSON.stringify(CONNECT))).resolves.toEqual({ status: 200, body: JSON.stringify(STATE) });
    expect(email.connect).toHaveBeenCalledWith({ provider: "gmail", address: "me@example.com", password: "abcdefghijklmnop" });
    await applyEmailRequest(email, "/api/email/remove", JSON.stringify({ inboxId: ID }));
    expect(email.remove).toHaveBeenCalledWith(ID);
    await applyEmailRequest(email, "/api/email/check", "{}");
    expect(email.check).toHaveBeenCalled();
  });
  it.each([
    ["/api/email/connect", { ...CONNECT, host: "MARK.evil" }, "Invalid input"],
    ["/api/email/connect", { ...CONNECT, provider: "MARK" }, "Invalid input: provider"],
    ["/api/email/connect", { ...CONNECT, address: "MARK@@x" }, "Invalid input: address"],
    ["/api/email/connect", { ...CONNECT, address: "MARK\r\n@x.example" }, "Invalid input: address"],
    ["/api/email/connect", { ...CONNECT, password: "   " }, "Invalid input: password"],
    ["/api/email/connect", { ...CONNECT, password: "MARKé" }, "Invalid input: password"],
    ["/api/email/connect", { ...CONNECT, password: "M".repeat(201) }, "Invalid input: password"],
    ["/api/email/remove", { inboxId: "MARK" }, "Invalid input: inboxId"],
    ["/api/email/check", { MARK: 1 }, "Invalid input"],
  ])("refuses bad input to %s without echoing it", async (path, value, message) => {
    await expect(applyEmailRequest(email, path, JSON.stringify(value))).resolves.toEqual({ status: 400, body: message });
    await expect(applyEmailRequest(email, path, "{MARK")).resolves.toEqual({ status: 400, body: "Invalid input" });
    for (const fn of [email.connect, email.check, email.remove]) expect(fn).not.toHaveBeenCalled();
  });
  it("gives an EmailError its status", async () => {
    email.connect.mockRejectedValueOnce(new EmailError(REFUSED_MESSAGE, 502));
    await expect(applyEmailRequest(email, "/api/email/connect", JSON.stringify(CONNECT))).resolves.toEqual({ status: 502, body: REFUSED_MESSAGE });
  });
});

describe("readAgentEmail", () => {
  beforeEach(() => vi.clearAllMocks());
  it("answers the three reads", async () => {
    await expect(readAgentEmail(email, "/api/agent/email-inboxes", "", "/nonexistent")).resolves.toEqual({ status: 200, body: JSON.stringify(emailInboxesReport(STATE)) });
    const search = await readAgentEmail(email, "/api/agent/search-email", `inboxId=${ID}&text=a%20b&limit=5&offset=1&from=2026-01-01`, "/nonexistent");
    expect(search.status).toBe(200);
    expect(email.search).toHaveBeenCalledWith({ inboxId: ID, text: "a b", from: "2026-01-01", limit: 5, offset: 1 });
    expect(JSON.parse(search.body).nextOffset).toBe(2);
    const read = await readAgentEmail(email, "/api/agent/read-email", `inboxId=${ID}&messageId=1-2`, "/nonexistent");
    expect(JSON.parse(read.body).untrusted.body).toContain("Total $5");
  });
  it.each([
    ["search-email", `inboxId=${ID}&text=MARK%0D%0Ax`, "Invalid input: text"],
    ["search-email", `inboxId=${ID}&text=MARK%0A`, "Invalid input: text"],
    ["search-email", `inboxId=${ID}&sender=a%00MARK`, "Invalid input: sender"],
    ["search-email", `inboxId=${ID}&text=%20%20`, "Invalid input: text"],
    ["search-email", `inboxId=${ID}&limit=51`, "Invalid input: limit"],
    ["search-email", `inboxId=${ID}&from=2026-02-01&to=2026-01-01`, "Invalid input: from"],
    ["search-email", `inboxId=${ID}&host=MARK.evil`, "Invalid input"],
    ["search-email", `inboxId=${ID}&inboxId=${ID}`, "Invalid input"],
    ["read-email", `inboxId=${ID}&messageId=MARK`, "Invalid input: messageId"],
    ["read-email", `inboxId=MARK&messageId=1-2`, "Invalid input: inboxId"],
    ["email-inboxes", "MARK=1", "Invalid input"],
  ])("refuses bad input to %s?%s", async (path, query, message) => {
    await expect(readAgentEmail(email, `/api/agent/${path}`, query, "/nonexistent")).resolves.toEqual({ status: 400, body: message });
    expect(email.search).not.toHaveBeenCalled();
    expect(email.read).not.toHaveBeenCalled();
  });
  it("turns every EmailError into 400", async () => {
    for (const status of [400, 404, 409, 502] as const) {
      email.read.mockRejectedValueOnce(new EmailError(GONE_MESSAGE, status));
      await expect(readAgentEmail(email, "/api/agent/read-email", `inboxId=${ID}&messageId=1-2`, "/nonexistent")).resolves.toEqual({ status: 400, body: GONE_MESSAGE });
    }
  });
});

describe("the routes", () => {
  let base: string;
  let server: RunningServer;
  let without: RunningServer;
  let sample: Email;
  let sampled: RunningServer;
  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "finapp-email-http-"));
    const webRoot = join(base, "dist");
    await mkdir(webRoot);
    await writeFile(join(webRoot, "index.html"), "x");
    const api = { token: TOKEN, agentToken: AGENT_TOKEN, dir: base };
    server = await startServer({ port: 0, webRoot, api: { ...api, email } });
    without = await startServer({ port: 0, webRoot, api });
    sample = await createEmail({ source: createSampleSource(async () => "2026-01-31"), sample: true, configDir: base, fileName: "x.json" });
    sampled = await startServer({ port: 0, webRoot, api: { ...api, email: sample } });
  });
  afterAll(async () => {
    for (const s of [server, without, sampled]) await s?.close();
    await sample?.close();
    await rm(base, { recursive: true, force: true });
  });
  beforeEach(() => vi.clearAllMocks());

  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
  function call(path: string, options: { method?: string; token?: string | null; body?: string; headers?: Record<string, string>; on?: RunningServer } = {}): Promise<Reply> {
    const token = options.token === undefined ? (path.startsWith("/api/agent/") ? AGENT_TOKEN : TOKEN) : options.token;
    const headers = { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...options.headers };
    return new Promise((done, fail) => {
      const req = request({ host: "127.0.0.1", port: (options.on ?? server).port, path, method: options.method ?? "GET", headers, agent: false }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
      });
      req.on("error", fail);
      req.end(options.body);
    });
  }
  const nothingCalled = () => {
    for (const fn of [email.state, email.connect, email.check, email.remove, email.search, email.read]) expect(fn).not.toHaveBeenCalled();
  };

  const ROUTES = [
    ["GET", "/api/email", undefined],
    ["POST", "/api/email/connect", JSON.stringify(CONNECT)],
    ["POST", "/api/email/check", "{}"],
    ["POST", "/api/email/remove", JSON.stringify({ inboxId: ID })],
    ["GET", "/api/agent/email-inboxes", undefined],
    ["GET", `/api/agent/search-email?inboxId=${ID}`, undefined],
    ["GET", `/api/agent/read-email?inboxId=${ID}&messageId=1-2`, undefined],
  ] as const;

  describe.each(ROUTES)("%s %s", (method, path, body) => {
    const options = { method, body };
    const agentRoute = path.startsWith("/api/agent/");
    it("succeeds with no-store", async () => {
      const reply = await call(path, options);
      expect(reply.status).toBe(200);
      expect(reply.headers["cache-control"]).toBe("no-store");
      expect(reply.headers["content-type"]).toContain("application/json");
      expect(reply.body).not.toContain("abcdefgh");
      if (agentRoute) expect(reply.body).not.toContain("MARKaddress");
    });
    it("refuses the wrong method", async () => {
      const reply = await call(path, { method: method === "GET" ? "POST" : "GET" });
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe(method === "GET" ? "GET, HEAD" : "POST");
      nothingCalled();
    });
    it("needs the right token", async () => {
      for (const token of [null, agentRoute ? TOKEN : AGENT_TOKEN]) expect((await call(path, { ...options, token })).status).toBe(401);
      nothingCalled();
    });
    it("refuses a foreign origin or host", async () => {
      const foreign: Record<string, string>[] = [{ Origin: "http://evil.example" }, { Host: "evil.example" }];
      for (const headers of foreign) {
        expect((await call(path, { ...options, headers })).status).toBe(403);
      }
      nothingCalled();
    });
    it("is not there without the email part", async () => {
      expect((await call(path, { ...options, on: without })).status).toBe(404);
    });
  });

  it("limits the body and never echoes it", async () => {
    expect((await call("/api/email/connect", { method: "POST", body: "x".repeat(300_000) })).status).toBe(413);
    const bad = await call("/api/email/connect", { method: "POST", body: JSON.stringify({ ...CONNECT, password: "MARKé" }) });
    expect(bad).toMatchObject({ status: 400, body: "Invalid input: password" });
  });
  it("says Internal error for anything unexpected", async () => {
    email.connect.mockRejectedValueOnce(new Error("MARK secret"));
    expect(await call("/api/email/connect", { method: "POST", body: JSON.stringify(CONNECT) })).toMatchObject({ status: 500, body: "Internal error" });
    email.read.mockRejectedValueOnce(new Error("MARK secret"));
    expect(await call(`/api/agent/read-email?inboxId=${ID}&messageId=1-2`)).toMatchObject({ status: 500, body: "Internal error" });
  });
  it("serves sample mail end to end (AC11)", async () => {
    const inboxes = JSON.parse((await call("/api/agent/email-inboxes", { on: sampled })).body);
    expect(inboxes).toMatchObject({ sample: true, inboxes: [{ name: "Gmail" }] });
    const search = JSON.parse((await call(`/api/agent/search-email?inboxId=${ID}&sender=harbor`, { on: sampled })).body);
    expect(search.total).toBe(2);
    const read = JSON.parse((await call(`/api/agent/read-email?inboxId=${ID}&messageId=${search.messages[1].messageId}`, { on: sampled })).body);
    expect(read.untrusted.body).toContain("$22.99");
    expect((await call("/api/email/connect", { method: "POST", body: JSON.stringify(CONNECT), on: sampled })).status).toBe(409);
  });
});
