// Spec 018, AC6, AC7 and AC10: the agent's two bank routes, with a hand-made Banks and then the real one.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BankState } from "@finapp/shared/banks";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BankError, createBanks, type Banks } from "./banks.ts";
import { account, page, snapshot, startFakePlaid, transaction } from "./fake-plaid.ts";
import { createPlaidClient } from "./plaid-client.ts";
import { currentRevision } from "./queue.ts";
import { startServer, type RunningServer } from "./server.ts";

const TOKEN = "a1".repeat(32);
const AGENT = "b2".repeat(32);
const LINK = "https://secure.plaid.com/hl/again";
const CONNECTIONS = "/api/agent/bank-connections";
const SIGN_IN = "/api/agent/bank-sign-in";

const bank = { id: "item1", name: "Plat\u0007ypus 123456789", syncedAt: "2026-03-01T00:00:00.000Z", skippedAccounts: 1, error: "Couldn't reach Plaid. Try again.", needsSignIn: true };
const IDLE: BankState = { status: "idle", setup: null, linkUrl: null, signInBankId: null, banks: [bank], error: "MARK-section", slots: { used: 1, limit: 10 } };
const WAITING: BankState = { ...IDLE, status: "connecting", linkUrl: LINK, signInBankId: "item1", error: null };

const banks = {
  state: vi.fn(() => WAITING),
  connect: vi.fn(async () => IDLE),
  signIn: vi.fn(async (_bankId: string) => WAITING),
  cancel: vi.fn(() => IDLE),
  sync: vi.fn((_options: { refresh: boolean }) => IDLE),
  close: vi.fn(async () => {}),
} satisfies Banks;

let base: string;
let webRoot: string;
let server: RunningServer;
let sample: RunningServer;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-banks-agent-"));
  webRoot = join(base, "dist");
  await mkdir(webRoot);
  await writeFile(join(webRoot, "index.html"), "x");
  server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT, dir: base, banks } });
  sample = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT, dir: base } });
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
  const token = options.token === undefined ? AGENT : options.token;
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
const nothingCalled = () => {
  for (const fn of [banks.state, banks.connect, banks.signIn, banks.cancel, banks.sync]) expect(fn).not.toHaveBeenCalled();
};

describe.each([["GET", CONNECTIONS, undefined]] as const)("%s %s", (method, path, body) => {
  const options = { method, body };

  it("answers JSON with no-store", async () => {
    const reply = await call(path, options);
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  });

  it.each([["no", null], ["the dashboard's", TOKEN], ["a wrong", "c3".repeat(32)]])("refuses %s token", async (_n, token) => {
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
    for (const other of ["POST", "DELETE", "PUT"]) {
      const reply = await call(path, { method: other });
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe("GET, HEAD");
    }
    nothingCalled();
  });
});

describe("GET bank-connections", () => {
  it("lists the banks without a link, with cleaned names", async () => {
    const reply = await call(CONNECTIONS);
    expect(JSON.parse(reply.body)).toStrictEqual({
      available: true,
      status: "connecting",
      setup: null,
      banks: [{ needsSignIn: true, lastSyncedAt: "2026-03-01T00:00:00.000Z", problem: "Couldn't reach Plaid. Try again.", untrusted: { name: "Plat ypus [number]" } }],
    });
    expect(reply.body).not.toContain("plaid.com");
    expect(banks.signIn).not.toHaveBeenCalled();
    expect(banks.sync).not.toHaveBeenCalled();
  });

  it("shows setup", async () => {
    banks.state.mockReturnValueOnce({ ...IDLE, setup: "Add the keys.", banks: [] });
    expect(JSON.parse((await call(CONNECTIONS)).body)).toStrictEqual({ available: true, status: "idle", setup: "Add the keys.", banks: [] });
  });

  it("refuses any query", async () => {
    for (const query of ["a=1", "bankId=item1", "SECRET", "a=1&a=2"]) {
      const reply = await call(`${CONNECTIONS}?${query}`);
      expect([reply.status, reply.body]).toEqual([400, "Invalid input"]);
    }
    nothingCalled();
    expect((await call(`${CONNECTIONS}?`)).status).toBe(200);
  });

  it("is not available in sample mode", async () => {
    const reply = await call(CONNECTIONS, { on: sample });
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toStrictEqual({ available: false, status: "idle", setup: null, banks: [] });
  });

  it("answers 500 without details to a failure", async () => {
    banks.state.mockImplementationOnce(() => { throw new Error("SECRET"); });
    const reply = await call(CONNECTIONS);
    expect([reply.status, reply.body]).toEqual([500, "Internal error"]);
  });
});

describe("the removed sign-in route", () => {
  it.each([["the agent's", AGENT], ["the dashboard's", TOKEN], ["no", null]])("answers 405 with %s token, calling nothing", async (_n, token) => {
    for (const on of [server, sample]) {
      const reply = await call(SIGN_IN, { method: "POST", body: '{"bankId":"item1"}', token, on });
      expect([reply.status, reply.body]).toEqual([405, "Method not allowed"]);
    }
    nothingCalled();
  });

  it("keeps the agent's token out of every dashboard bank route", async () => {
    for (const [method, path] of [["GET", "/api/banks"], ["POST", "/api/banks/sign-in"], ["POST", "/api/banks/connect"],
      ["POST", "/api/banks/sync"], ["POST", "/api/banks/cancel"]] as const) {
      const reply = await call(path, { method, body: method === "POST" ? "{}" : undefined });
      expect(reply.status, path).toBe(401);
    }
    nothingCalled();
  });
});

/** AC17: the reply has exactly these keys, and no link, item id or slot. */
function expectOnlyFreshness(body: string) {
  const reply = JSON.parse(body) as { banks: object[] };
  expect(Object.keys(reply).sort()).toEqual(["available", "banks", "setup", "status"]);
  for (const one of reply.banks) expect(Object.keys(one).sort()).toEqual(["lastSyncedAt", "needsSignIn", "problem", "untrusted"]);
  expect(body).not.toContain("plaid.com");
  expect(body).not.toContain("item1");
  expect(body).not.toContain("slots");
}

it("keeps keys and tokens out of every reply and file, and the link out of all but the dashboard's", async () => {
  let loggedOut = true;
  const fake = await startFakePlaid(({ path, body }) => {
    const update = path === "/link/token/create" && body.includes("access_token");
    const bodies: Record<string, unknown> = {
      "/link/token/create": update
        ? { link_token: "link-MARK-2", hosted_link_url: LINK }
        : { link_token: "link-MARK", hosted_link_url: "https://secure.plaid.com/hl/new" },
      "/link/token/get": { link_sessions: [{ results: { item_add_results: [{ public_token: "public-MARK", institution: { name: "P", institution_id: "ins_1" } }] } }] },
      "/item/public_token/exchange": { item_id: "item1", access_token: "access-MARK" },
      "/item/get": { item: { error: loggedOut ? { error_code: "ITEM_LOGIN_REQUIRED" } : null } },
      "/accounts/get": { accounts: [account("chk")] },
      "/transactions/sync": page({ added: [transaction("t1")] }),
      "/liabilities/get": { liabilities: {} },
    };
    return { body: bodies[path] ?? {} };
  });
  const data = join(base, "data", "sandbox");
  const config = join(base, "config");
  let hold = false;
  const releases: (() => void)[] = [];
  const real = await createBanks({
    itemsFile: "plaid-items.sandbox.json",
    slotsFile: null,
    client: createPlaidClient({ keys: { clientId: "MARK-id", secret: "MARK-secret" }, baseUrl: fake.url }),
    setup: null,
    dir: data,
    configDir: config,
    wait: (_ms, signal) =>
      hold
        ? new Promise<void>((resolve) => {
            releases.push(resolve);
            signal.addEventListener("abort", () => resolve());
          })
        : Promise.resolve(),
  });
  const running = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT, dir: data, banks: real } });
  const idle = () => vi.waitFor(() => expect(real.state().status).toBe("idle"));
  const dashboard = (path: string, body?: string) => call(path, { method: body === undefined ? "GET" : "POST", body, token: TOKEN, on: running });
  try {
    loggedOut = false;
    hold = true;
    await dashboard("/api/banks/connect", "{}");
    const connecting = await call(CONNECTIONS, { on: running });
    expectOnlyFreshness(connecting.body);
    expect(real.state().linkUrl).toBe("https://secure.plaid.com/hl/new");
    hold = false;
    releases.splice(0).forEach((resolve) => resolve());
    await idle();
    loggedOut = true;
    await dashboard("/api/banks/sync", "{}");
    await idle();
    const marked = await call(CONNECTIONS, { on: running });
    expect(JSON.parse(marked.body).banks[0].needsSignIn).toBe(true);
    hold = true;
    await dashboard("/api/banks/sign-in", '{"bankId":"item1"}');
    expect(fake.seen.filter((r) => r.path === "/link/token/create")).toHaveLength(2);
    const waiting = await call(CONNECTIONS, { on: running });
    expectOnlyFreshness(waiting.body);
    const state = await dashboard("/api/banks");
    expect(JSON.parse(state.body)).toMatchObject({ linkUrl: LINK, signInBankId: "item1" });
    loggedOut = false;
    releases.splice(0).forEach((resolve) => resolve());
    await idle();
    const after = await call(CONNECTIONS, { on: running });
    expect(JSON.parse(after.body).banks[0]).toMatchObject({ needsSignIn: false, problem: null });
    const overview = await dashboard("/api/overview");
    const files = await snapshot(join(base, "data"));
    expect(JSON.stringify([marked, waiting, state, after, overview, files])).not.toContain("MARK");
    expect(JSON.stringify([marked, waiting, after, overview, files])).not.toContain(LINK);
    expect(fake.seen.filter((r) => r.path === "/item/public_token/exchange")).toHaveLength(1);
  } finally {
    await real.close();
    await running.close();
    await fake.close();
  }
});
