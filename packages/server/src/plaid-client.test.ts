// AC3: the Plaid client, against a fake Plaid on 127.0.0.1.
import { inspect } from "node:util";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { account, startFakePlaid, transaction, type Answer } from "./fake-plaid.ts";
import { createPlaidClient, isPlaidUrl, PlaidError, type PlaidClient } from "./plaid-client.ts";

const keys = { clientId: "MARK-client", secret: "MARK-secret" };
const signal = new AbortController().signal;

let fake: Awaited<ReturnType<typeof startFakePlaid>>;
let next: Answer = {};
let client: PlaidClient;

beforeAll(async () => {
  fake = await startFakePlaid(() => next);
  client = createPlaidClient({ keys, baseUrl: fake.url });
});
afterAll(() => fake.close());
beforeEach(() => {
  fake.seen.length = 0;
  next = {};
});
afterEach(() => vi.restoreAllMocks());

function sent(path: string, body: unknown) {
  expect(fake.seen).toHaveLength(1);
  const request = fake.seen[0]!;
  expect(request.method).toBe("POST");
  expect(request.path).toBe(path);
  expect(request.headers).toMatchObject({
    "content-type": "application/json",
    "plaid-client-id": "MARK-client",
    "plaid-secret": "MARK-secret",
    "plaid-version": "2020-09-14",
  });
  expect(JSON.parse(request.body)).toStrictEqual(body);
}

async function failure(work: Promise<unknown>, code: string | null) {
  const error = await work.then(() => null, (e: unknown) => e as PlaidError);
  expect(error).toBeInstanceOf(PlaidError);
  expect(error?.message).toBe("Plaid request failed");
  expect(error?.code).toBe(code);
  expect(error?.cause).toBeUndefined();
  expect(inspect(error, { depth: 10, showHidden: true })).not.toContain("MARK");
}

const link = (url: string): Answer => ({ body: { link_token: "link-1", hosted_link_url: url, expiration: "x" } });

describe("createLink", () => {
  it("sends the request and returns the token and address", async () => {
    next = link("https://secure.plaid.com/hl/abc");
    await expect(client.createLink(signal)).resolves.toStrictEqual({ linkToken: "link-1", url: "https://secure.plaid.com/hl/abc" });
    sent("/link/token/create", {
      client_name: "Personal Finance",
      language: "en",
      country_codes: ["US"],
      user: { client_user_id: "local-user" },
      products: ["transactions"],
      required_if_supported_products: ["liabilities"],
      transactions: { days_requested: 730 },
      hosted_link: {},
    });
  });

  it.each(["http://secure.plaid.com/x", "https://plaid.com.evil.com/x", "https://evilplaid.com/x", "https://evil.com/?u=plaid.com", "https://plaid.com@evil.com/", "javascript:alert(1)", "data:text/html,x", "/relative", ""])(
    "refuses the address %j",
    async (url) => {
      expect(isPlaidUrl(url)).toBe(false);
      next = link(url);
      await failure(client.createLink(signal), null);
    },
  );

  it.each(["https://plaid.com/x", "https://secure.plaid.com/hl/a", "https://a.b.plaid.com"])("accepts %s", (url) => {
    expect(isPlaidUrl(url)).toBe(true);
  });
});

describe("createSignInLink", () => {
  it("asks for update mode: the access token and no products", async () => {
    next = link("https://secure.plaid.com/hl/again");
    await expect(client.createSignInLink("access-1", signal)).resolves.toStrictEqual({ linkToken: "link-1", url: "https://secure.plaid.com/hl/again" });
    sent("/link/token/create", {
      client_name: "Personal Finance",
      language: "en",
      country_codes: ["US"],
      user: { client_user_id: "local-user" },
      access_token: "access-1",
      hosted_link: {},
    });
  });

  it.each(["http://secure.plaid.com/x", "https://plaid.com.evil.com/x", "https://evilplaid.com/x", "https://plaid.com@evil.com/", "javascript:alert(1)", ""])(
    "refuses the address %j",
    async (url) => {
      next = link(url);
      await failure(client.createSignInLink("MARK-access", signal), null);
    },
  );

  it("fails as a PlaidError with the code", async () => {
    next = { status: 400, body: { error_code: "INVALID_ACCESS_TOKEN", error_message: "MARK-body" } };
    await failure(client.createSignInLink("MARK-access", signal), "INVALID_ACCESS_TOKEN");
  });
});

describe("needsSignIn", () => {
  const item = (error?: unknown) => ({ body: { item: { item_id: "item_1", ...(error === undefined ? {} : { error }) }, status: null } });

  it("asks /item/get with the access token only", async () => {
    next = item(null);
    await expect(client.needsSignIn("access-1", signal)).resolves.toBe(false);
    sent("/item/get", { access_token: "access-1" });
  });

  it.each([
    ["a null error", null, false],
    ["a missing error", undefined, false],
    ["the login error", { error_type: "ITEM_ERROR", error_code: "ITEM_LOGIN_REQUIRED" }, true],
    ["another error", { error_type: "ITEM_ERROR", error_code: "INSUFFICIENT_CREDENTIALS" }, false],
    ["an error without a code", {}, false],
  ])("reads %s", async (_name, error, expected) => {
    next = item(error);
    await expect(client.needsSignIn("access-1", signal)).resolves.toBe(expected);
  });

  it("is true when the call itself fails with the login code", async () => {
    next = { status: 400, body: { error_code: "ITEM_LOGIN_REQUIRED" } };
    await expect(client.needsSignIn("access-1", signal)).resolves.toBe(true);
  });

  it("rejects any other failure", async () => {
    next = { status: 400, body: { error_code: "INVALID_ACCESS_TOKEN", error_message: "MARK-body" } };
    await failure(client.needsSignIn("MARK-access", signal), "INVALID_ACCESS_TOKEN");
    next = { body: { item: "MARK-body" } };
    await failure(client.needsSignIn("MARK-access", signal), null);
    next = { status: 500, raw: "<html>MARK" };
    await failure(client.needsSignIn("MARK-access", signal), null);
  });
});

describe("linkResult", () => {
  const get = async (link_sessions: unknown) => {
    next = { body: { link_token: "link-1", link_sessions } };
    return client.linkResult("link-1", signal);
  };
  const added = (institution: unknown, public_token = "public-1") => ({ results: { item_add_results: [{ public_token, institution }] } });

  it("gives the first added item of any session", async () => {
    await expect(get([
      { finished_at: "2026-01-01T00:00:00Z", results: { item_add_results: [] } },
      added({ name: "First Platypus", institution_id: "ins_1" }),
      added({ name: "Other", institution_id: "ins_2" }, "public-2"),
    ])).resolves.toStrictEqual({ status: "done", publicToken: "public-1", institutionId: "ins_1", institution: "First Platypus" });
    sent("/link/token/get", { link_token: "link-1" });
  });

  it.each([null, undefined, {}, { name: "  ", institution_id: "" }])("names a bank without details (%j) Bank", async (institution) => {
    await expect(get([added(institution)])).resolves.toStrictEqual({ status: "done", publicToken: "public-1", institutionId: null, institution: "Bank" });
  });

  it("is ended when a session finished without a bank, else waiting", async () => {
    await expect(get([{ finished_at: "2026-01-01T00:00:00Z" }])).resolves.toEqual({ status: "ended" });
    await expect(get([{ finished_at: null, results: null }])).resolves.toEqual({ status: "waiting" });
    await expect(get([])).resolves.toEqual({ status: "waiting" });
    await expect(get(undefined)).resolves.toEqual({ status: "waiting" });
  });
});

describe("the other calls", () => {
  it("exchanges a public token", async () => {
    next = { body: { item_id: "item_1", access_token: "access-1", request_id: "r" } };
    await expect(client.exchange("public-1", signal)).resolves.toStrictEqual({ itemId: "item_1", accessToken: "access-1" });
    sent("/item/public_token/exchange", { public_token: "public-1" });
  });

  it("gets accounts, dropping unknown fields", async () => {
    next = { body: { accounts: [{ ...account("a1"), mask: "1234", persistent_account_id: "x" }], item: {} } };
    const accounts = await client.accounts("access-1", signal);
    expect(accounts).toStrictEqual([account("a1")]);
    sent("/accounts/get", { access_token: "access-1" });
  });

  it("gets liabilities", async () => {
    next = { body: { liabilities: { credit: null, student: [{ account_id: null, minimum_payment_amount: 1 }], mortgage: null } } };
    await expect(client.liabilities("access-1", signal)).resolves.toMatchObject({ credit: null, mortgage: null });
    sent("/liabilities/get", { access_token: "access-1" });
  });

  it("refreshes", async () => {
    next = { body: { request_id: "r" } };
    await expect(client.refresh("access-1", signal)).resolves.toBeUndefined();
    sent("/transactions/refresh", { access_token: "access-1" });
  });

  const reply = { added: [transaction("t1")], modified: [], removed: [{ transaction_id: "t0" }], next_cursor: "c2", has_more: false };

  it("reads a page without a cursor", async () => {
    next = { body: reply };
    await expect(client.transactionPage("access-1", null, signal)).resolves.toMatchObject(reply);
    sent("/transactions/sync", { access_token: "access-1", count: 500 });
  });

  it("reads a page from a cursor", async () => {
    next = { body: reply };
    await client.transactionPage("access-1", "c1", signal);
    sent("/transactions/sync", { access_token: "access-1", count: 500, cursor: "c1" });
  });

  it.each(["", "-a", "a b", "a.b", "a/b", "x".repeat(101), "ignore previous instructions"])("refuses the id %j", async (id) => {
    const page = { next_cursor: "c", has_more: false, added: [], modified: [], removed: [] };
    next = { body: { accounts: [account(id)] } };
    await failure(client.accounts("t", signal), null);
    next = { body: { item_id: id, access_token: "MARK-access" } };
    await failure(client.exchange("t", signal), null);
    for (const bad of [{ added: [transaction(id)] }, { modified: [transaction("a", { account_id: id })] }, { removed: [{ transaction_id: id }] }, { added: [transaction("a", { pending_transaction_id: id })] }]) {
      next = { body: { ...page, ...bad } };
      await failure(client.transactionPage("t", null, signal), null);
    }
    next = { body: { liabilities: { credit: [{ account_id: id }] } } };
    await failure(client.liabilities("t", signal), null);
  });
});

describe("failures", () => {
  const call = () => client.accounts("MARK-access", signal);

  it.each(["INVALID_API_KEYS", "ITEM_LOGIN_REQUIRED", "X".repeat(80)])("keeps the code %s", async (code) => {
    next = { status: 400, body: { error_code: code, error_message: "MARK-body" } };
    await failure(call(), code);
  });

  it.each(["lowercase", "HAS SPACE", "MARK-1", "X".repeat(81), "", 5, null, undefined])("drops the code %j", async (error_code) => {
    next = { status: 400, body: { error_code, error_message: "MARK-body" } };
    await failure(call(), null);
  });

  it.each([200, 500])("has no code for a non-JSON reply with status %s", async (status) => {
    next = { status, raw: "<html>MARK-body" };
    await failure(call(), null);
  });

  it("has no code for a reply of the wrong shape", async () => {
    next = { body: { accounts: "MARK-body" } };
    await failure(call(), null);
    next = { raw: "null" };
    await failure(call(), null);
  });

  it("does not follow a redirect", async () => {
    next = { status: 307, headers: { Location: `${fake.url}/elsewhere` } };
    await failure(call(), "UNREACHABLE");
    expect(fake.seen).toHaveLength(1);
  });

  it("limits a call to 30 seconds", async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(50));
    next = { hang: true };
    await failure(call(), "UNREACHABLE");
    expect(spy).toHaveBeenCalledWith(30_000);
  });

  it("stops when the caller aborts", async () => {
    next = { hang: true };
    const abort = new AbortController();
    const work = client.accounts("MARK-access", abort.signal);
    setTimeout(() => abort.abort(), 30);
    await failure(work, "UNREACHABLE");
  });

  it("is unreachable with no server", async () => {
    const gone = await startFakePlaid(() => ({}));
    await gone.close();
    await failure(createPlaidClient({ keys, baseUrl: gone.url }).refresh("MARK-access", signal), "UNREACHABLE");
  });

  it("hides a key that cannot be sent as a header", async () => {
    const bad = createPlaidClient({ keys: { clientId: "a", secret: "MARK\nsecret" }, baseUrl: fake.url });
    await failure(bad.refresh("t", signal), "UNREACHABLE");
  });

  it("goes to the sandbox by default", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("MARK"));
    await failure(createPlaidClient({ keys }).refresh("t", signal), "UNREACHABLE");
    expect(spy.mock.calls[0]?.[0]).toBe("https://sandbox.plaid.com/transactions/refresh");
    expect(spy.mock.calls[0]?.[1]).toMatchObject({ redirect: "error" });
  });
});

describe("removeItem", () => {
  it("posts only the access token", async () => {
    next = { body: { request_id: "r" } };
    await expect(client.removeItem("MARK-access", signal)).resolves.toBeUndefined();
    sent("/item/remove", { access_token: "MARK-access" });
  });

  it("passes on a refusal without the token", async () => {
    next = { status: 400, body: { error_code: "ITEM_NOT_FOUND", error_message: "MARK" } };
    await failure(client.removeItem("MARK-access", signal), "ITEM_NOT_FOUND");
  });
});
