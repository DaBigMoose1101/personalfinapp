// Spec 017, AC7: the three import routes, over real HTTP.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fakePdf } from "./fake-pdf.ts";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const ID = "11111111-1111-4111-8111-111111111111";
const SAVE = "/api/import/save";
const REMOVE = "/api/import/remove";
const PDF = "/api/import/pdf";

const account = { kind: "new", name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100 };
const rows = [{ date: "2026-02-03", description: "Coffee", amountCents: -450 }];
const save = (patch: Record<string, unknown> = {}) => ({ importId: ID, account, rows, ...patch });

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-import-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, []);
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(path: string, body: string | Buffer | undefined, token: string | null = TOKEN, extra: Record<string, string> = {}, method = "POST"): Promise<Reply> {
  const headers: Record<string, string> = { ...extra };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", fail);
    req.end(body);
  });
}
const post = (path: string, value: unknown) => send(path, JSON.stringify(value));
const revision = async () => JSON.parse((await send("/api/revision", undefined, TOKEN, {}, "GET")).body).revision as number;
const listing = async () => (await readdir(base, { recursive: true })).sort();
const stored = () => readFile(join(dir, "accounts.json"), "utf8");

function expectError(reply: Reply, status: number, body: string) {
  expect([reply.status, reply.body]).toEqual([status, body]);
  expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
}
function json(reply: Reply) {
  expect([reply.status, reply.headers["content-type"]]).toEqual([200, "application/json; charset=utf-8"]);
  expect(reply.headers["cache-control"]).toBe("no-store");
  return JSON.parse(reply.body);
}

describe("save and remove", () => {
  it("saves and removes, replying with the overview", async () => {
    const saved = json(await post(SAVE, save()));
    expect(saved.accounts).toEqual([{ id: `import-account-${ID}`, name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100, creditLimitCents: null }]);
    expect(saved.transactions.map((t: { id: string }) => t.id)).toEqual([`import-${ID}-0`]);
    const existing = { importId: ID, account: { kind: "existing", id: `import-account-${ID}`, balanceCents: null }, rows };
    expect(json(await post(SAVE, existing)).transactions).toHaveLength(1);
    const removed = json(await post(REMOVE, { importId: ID }));
    expect([removed.accounts, removed.transactions]).toEqual([[], []]);
    expectError(await post(REMOVE, { importId: ID }), 404, "That import no longer exists.");
  });

  it.each<[string, unknown]>([
    ["no rows", save({ rows: [] })],
    ["too many rows", save({ rows: Array.from({ length: 5001 }, () => rows[0]) })],
    ["an extra key", save({ secret: 1 })],
    ["a bad id", save({ importId: "../SECRET" })],
    ["an uppercase id", save({ importId: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA" })],
    ["a zero amount", save({ rows: [{ ...rows[0], amountCents: 0 }] })],
    ["a huge amount", save({ rows: [{ ...rows[0], amountCents: 1_000_000_001 }] })],
    ["a fraction", save({ rows: [{ ...rows[0], amountCents: 1.5 }] })],
    ["an old date", save({ rows: [{ ...rows[0], date: "1989-12-31" }] })],
    ["an unreal date", save({ rows: [{ ...rows[0], date: "2026-02-30" }] })],
    ["a long description", save({ rows: [{ ...rows[0], description: "x".repeat(201) }] })],
    ["a row key", save({ rows: [{ ...rows[0], id: "x" }] })],
    ["a long name", save({ account: { ...account, name: "x".repeat(61) } })],
    ["an empty bank", save({ account: { ...account, institution: "" } })],
    ["a numbered name", save({ account: { ...account, name: "Card 123456789" } })],
    ["a control character", save({ account: { ...account, institution: "a\nb" } })],
    ["a bad type", save({ account: { ...account, type: "SECRET" } })],
    ["no balance", save({ account: { ...account, balanceCents: null } })],
  ])("refuses %s without echoing it", async (_name, body) => {
    const before = await stored();
    const reply = await post(SAVE, body);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatch(/^Invalid input(: [A-Za-z0-9.]+)?$/);
    expect(reply.body).not.toContain("SECRET");
    expect(await stored()).toBe(before);
  });

  it("refuses bad JSON and a bad removal", async () => {
    expectError(await send(SAVE, "{SECRET"), 400, "Invalid input");
    expectError(await post(REMOVE, { importId: "SECRET" }), 400, "Invalid input: importId");
    expectError(await post(SAVE, save({ account: { kind: "existing", id: "nope", balanceCents: null } })), 404, "That account wasn't created by an import.");
  });

  it("allows 2 MiB for saving only, and 256 KiB elsewhere", async () => {
    const big = JSON.stringify(save()).padEnd(2 * 1024 * 1024, " ");
    expect((await send(SAVE, big)).status).toBe(200);
    expectError(await send(SAVE, `${big} `), 413, "Request too large");
    const over = JSON.stringify({ importId: ID }).padEnd(256 * 1024 + 1, " ");
    expectError(await send(REMOVE, over), 413, "Request too large");
    expectError(await send("/api/categories/add", over), 413, "Request too large");
  });

  it("reports a damaged file", async () => {
    await writeFile(join(dir, "accounts.json"), "SECRET");
    expectError(await post(SAVE, save()), 500, "accounts.json is damaged: not valid JSON");
  });
});

describe("POST /api/import/pdf", () => {
  it("replies with the lines, writing nothing and keeping the revision", { timeout: 30_000 }, async () => {
    const before = await listing();
    const was = await revision();
    expect(json(await send(PDF, fakePdf([[[50, 700, "01/02"], [200, 700, "5.00"]]])))).toEqual({ lines: ["01/02\t5.00"] });
    expect(await revision()).toBe(was);
    expect(await listing()).toEqual(before);
  });

  it("refuses what is not a PDF without echoing it", async () => {
    expectError(await send(PDF, "SECRET,1"), 400, "That file isn't a PDF the app can read.");
    expectError(await send(PDF, ""), 400, "That file isn't a PDF the app can read.");
  });

  it("takes 10 MiB and no more", { timeout: 30_000 }, async () => {
    const max = 10 * 1024 * 1024;
    expectError(await send(PDF, Buffer.alloc(max, "a")), 400, "That file isn't a PDF the app can read.");
    expectError(await send(PDF, Buffer.alloc(max + 1, "a")), 413, "Request too large");
  });
});

describe.each([SAVE, REMOVE, PDF])("the checks of %s", (path) => {
  it("needs the dashboard's token, the right Host and Origin, and POST", async () => {
    const body = path === PDF ? fakePdf([[[50, 700, "x"]]]) : JSON.stringify(path === SAVE ? save() : { importId: ID });
    const before = await stored();
    expectError(await send(path, body, null), 401, "Unauthorized");
    expectError(await send(path, body, AGENT), 401, "Unauthorized");
    expect((await send(path, body, TOKEN, { Host: "evil.example" })).status).toBe(403);
    expect((await send(path, body, TOKEN, { Origin: "http://evil.example" })).status).toBe(403);
    const get = await send(path, undefined, TOKEN, {}, "GET");
    expect([get.status, get.headers.allow]).toEqual([405, "POST"]);
    expect(await stored()).toBe(before);
    const allowed = await send(path, body);
    expect(allowed.status).toBe(path === REMOVE ? 404 : 200);
    expect(allowed.headers["cache-control"]).toBe("no-store");
  });
});
