// AC9 and AC10: the dashboard's bank routes, with a hand-made Banks and then the real one.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BankState } from "@finapp/shared/banks";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBankRequest } from "./bank-api.ts";
import { BankError, createBanks, type Banks } from "./banks.ts";
import { account, page, snapshot, startFakePlaid, transaction } from "./fake-plaid.ts";
import { createPlaidClient } from "./plaid-client.ts";
import { startServer, type RunningServer } from "./server.ts";

const TOKEN = "a1".repeat(32);
const AGENT_TOKEN = "b2".repeat(32);
const STATE: BankState = { status: "idle", setup: null, linkUrl: null, signInBankId: null, banks: [], error: "é", slots: null };

const banks = {
  state: vi.fn(() => STATE),
  connect: vi.fn(async () => STATE),
  signIn: vi.fn(async (_bankId: string) => STATE),
  cancel: vi.fn(() => STATE),
  sync: vi.fn((_options: { refresh: boolean }) => STATE),
  close: vi.fn(async () => {}),
} satisfies Banks;

let base: string;
let webRoot: string;
let server: RunningServer;
let sample: RunningServer;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-banks-http-"));
  webRoot = join(base, "dist");
  await mkdir(webRoot);
  await writeFile(join(webRoot, "index.html"), "x");
  server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base, banks } });
  sample = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base } });
});
afterAll(async () => {
  await server.close();
  await sample.close();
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

const ROUTES = [
  ["GET", "/api/banks", undefined],
  ["POST", "/api/banks/connect", "{}"],
  ["POST", "/api/banks/cancel", "{}"],
  ["POST", "/api/banks/sync", "{}"],
  ["POST", "/api/banks/sign-in", '{"bankId":"item_1"}'],
] as const;
const nothingCalled = () => {
  for (const fn of [banks.state, banks.connect, banks.cancel, banks.sync, banks.signIn]) expect(fn).not.toHaveBeenCalled();
};

describe.each(ROUTES)("%s %s", (method, path, body) => {
  const options = { method, body };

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
    expect([reply.status, reply.body]).toEqual([401, "Unauthorized"]);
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

  it("is 404 in sample mode", async () => {
    const reply = await call(path, { ...options, on: sample });
    expect([reply.status, reply.body]).toEqual([404, "Not found"]);
    expect(reply.headers["cache-control"]).toBe("no-store");
  });
});

const post = (path: string, body: string) => call(path, { method: "POST", body });

describe("bank bodies and errors", () => {
  it("syncs with a refresh", async () => {
    await post("/api/banks/sync", "{}");
    expect(banks.sync).toHaveBeenCalledWith({ refresh: true });
  });

  it.each(["/api/banks/connect", "/api/banks/cancel", "/api/banks/sync"])("%s wants an empty object", async (path) => {
    for (const body of ["", "SECRET", "[]", "null", '{"SECRET":1}', '{"refresh":false}']) {
      const reply = await post(path, body);
      expect([reply.status, reply.body]).toEqual([400, "Invalid input"]);
    }
    nothingCalled();
  });

  it("answers 413 to a body over 256 KB", async () => {
    expect((await post("/api/banks/connect", "a".repeat(256 * 1024 + 1))).status).toBe(413);
    nothingCalled();
  });

  it.each([409, 502] as const)("answers %s with the message", async (status) => {
    banks.connect.mockRejectedValueOnce(new BankError("why", status));
    const reply = await post("/api/banks/connect", "{}");
    expect([reply.status, reply.body]).toEqual([status, "why"]);
    expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(reply.headers["cache-control"]).toBe("no-store");
    banks.sync.mockImplementationOnce(() => { throw new BankError("sync why", status); });
    expect((await post("/api/banks/sync", "{}")).status).toBe(status);
  });

  it("answers 500 without details to any other failure", async () => {
    banks.cancel.mockImplementationOnce(() => { throw new Error("SECRET"); });
    const reply = await post("/api/banks/cancel", "{}");
    expect([reply.status, reply.body]).toEqual([500, "Internal error"]);
  });

  it("signs in to the bank named in the body", async () => {
    expect((await post("/api/banks/sign-in", '{"bankId":"Ab_-9"}')).status).toBe(200);
    expect(banks.signIn).toHaveBeenCalledWith("Ab_-9");
  });

  it("wants a bank id and nothing else", async () => {
    const bad = ["", "SECRET", "{}", "[]", "null", '{"bankId":1}', '{"bankId":""}', '{"bankId":"-a"}', '{"bankId":"_a"}', '{"bankId":"a b"}', '{"bankId":"../x"}',
      `{"bankId":"${"a".repeat(101)}"}`, '{"bankId":"a","SECRET":1}', '{"__proto__":{},"bankId":"a"}'];
    for (const body of bad) {
      const reply = await post("/api/banks/sign-in", body);
      expect([reply.status, reply.body]).toEqual([400, "Invalid input"]);
    }
    nothingCalled();
    expect((await post("/api/banks/sign-in", `{"bankId":"${"a".repeat(100)}"}`)).status).toBe(200);
  });

  it.each([404, 409, 502] as const)("answers a refused sign-in %s", async (status) => {
    banks.signIn.mockRejectedValueOnce(new BankError("why", status));
    const reply = await post("/api/banks/sign-in", '{"bankId":"a"}');
    expect([reply.status, reply.body]).toEqual([status, "why"]);
    expect(reply.headers["cache-control"]).toBe("no-store");
  });

  it("answers 413 to a sign-in body over 256 KB", async () => {
    expect((await post("/api/banks/sign-in", "a".repeat(256 * 1024 + 1))).status).toBe(413);
    nothingCalled();
  });

  it("applyBankRequest answers 404 to another path", async () => {
    await expect(applyBankRequest(banks, "/api/banks/other", "{}")).resolves.toEqual({ status: 404, body: "Not found" });
  });
});

it("never sends a key or token in a reply or writes one to the data set", async () => {
  const fake = await startFakePlaid(({ path }) => {
    const bodies: Record<string, unknown> = {
      "/link/token/create": { link_token: "link-MARK", hosted_link_url: "https://secure.plaid.com/hl/x" },
      "/link/token/get": { link_sessions: [{ results: { item_add_results: [{ public_token: "public-MARK", institution: { name: "P", institution_id: "ins_1" } }] } }] },
      "/item/public_token/exchange": { item_id: "item1", access_token: "access-MARK" },
      "/item/get": { item: { error: null } },
      "/accounts/get": { accounts: [account("chk")] },
      "/transactions/sync": page({ added: [transaction("t1")] }),
      "/liabilities/get": { liabilities: {} },
    };
    return { body: bodies[path] ?? {} };
  });
  const data = join(base, "data", "sandbox");
  const real = await createBanks({
    itemsFile: "plaid-items.sandbox.json",
    slotsFile: null,
    client: createPlaidClient({ keys: { clientId: "MARK-id", secret: "MARK-secret" }, baseUrl: fake.url }),
    setup: null,
    dir: data,
    configDir: join(base, "config"),
    wait: async () => {},
  });
  const running = await startServer({ port: 0, webRoot, api: { token: TOKEN, dir: data, banks: real } });
  try {
    const replies = [await call("/api/banks/connect", { method: "POST", body: "{}", on: running })];
    await vi.waitFor(() => expect(real.state().status).toBe("idle"));
    replies.push(await call("/api/banks/sync", { method: "POST", body: "{}", on: running }));
    await vi.waitFor(() => expect(real.state().status).toBe("idle"));
    replies.push(await call("/api/banks", { on: running }), await call("/api/overview", { on: running }));
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(JSON.parse(replies[3]!.body)).toMatchObject({ dataSet: "sandbox", accounts: [{ id: "chk" }] });
    expect(JSON.stringify([replies, await snapshot(join(base, "data"))])).not.toContain("MARK");
  } finally {
    await real.close();
    await running.close();
    await fake.close();
  }
});
