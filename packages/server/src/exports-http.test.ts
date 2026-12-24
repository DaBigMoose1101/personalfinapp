// Spec 016, AC7 and AC8: the two export routes, over real HTTP.
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const GET = "/api/export";
const POST = "/api/agent/export-data";

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-export-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "SecretBankName", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "=SECRETTEXT", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

type Reply = { status: number; headers: IncomingHttpHeaders; bytes: Buffer; body: string };

function send(path: string, token: string | null, method = "GET", body?: string, extra: Record<string, string> = {}): Promise<Reply> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const bytes = Buffer.concat(chunks);
        done({ status: res.statusCode ?? 0, headers: res.headers, bytes, body: bytes.toString("utf8") });
      });
    });
    req.on("error", fail);
    req.end(body);
  });
}

const get = (query: string, token: string | null = TOKEN, extra: Record<string, string> = {}) =>
  send(`${GET}?${query}`, token, "GET", undefined, extra);
const post = (body: unknown, token: string | null = AGENT, extra: Record<string, string> = {}) =>
  send(POST, token, "POST", typeof body === "string" ? body : JSON.stringify(body), extra);
const revision = async () => JSON.parse((await send("/api/revision", TOKEN)).body).revision as number;
const listing = async () => (await readdir(base, { recursive: true })).sort();

describe("GET /api/export", () => {
  it("replies with the CSV file, by default, writing nothing and keeping the revision", async () => {
    const before = await listing();
    const was = await revision();
    const reply = await get("dataSet=accounts");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(reply.headers["content-disposition"]).toBe('attachment; filename="accounts.csv"');
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.body).toBe("\uFEFFAccount,Institution,Type,Balance,Credit limit\r\nSecretBankName,Test Bank,checking,5.00,\r\n");
    expect(await revision()).toBe(was);
    expect(await listing()).toEqual(before);
  });

  it("replies with an Excel file", async () => {
    const reply = await get("dataSet=cash-flow&format=xlsx");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe(XLSX);
    expect(reply.headers["content-disposition"]).toBe('attachment; filename="cash-flow.xlsx"');
    expect(reply.bytes.subarray(0, 2).toString()).toBe("PK");
    expect(Number(reply.headers["content-length"])).toBe(reply.bytes.length);
  });

  it("answers HEAD without a body", async () => {
    const reply = await send(`${GET}?dataSet=rules`, TOKEN, "HEAD");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-disposition"]).toBe('attachment; filename="rules.csv"');
    expect(reply.bytes).toHaveLength(0);
  });

  it("refuses a missing token, the agent's token, a wrong Host or Origin and other methods", async () => {
    expect((await get("dataSet=accounts")).status).toBe(200);
    expect((await get("dataSet=accounts", null)).status).toBe(401);
    expect((await get("dataSet=accounts", AGENT)).status).toBe(401);
    expect((await get("dataSet=accounts", TOKEN, { Host: "evil.example" })).status).toBe(403);
    expect((await get("dataSet=accounts", TOKEN, { Origin: "http://evil.example" })).status).toBe(403);
    for (const method of ["POST", "PUT", "DELETE"]) {
      const reply = await send(`${GET}?dataSet=accounts`, TOKEN, method);
      expect(reply.status).toBe(405);
      expect(reply.headers.allow).toBe("GET, HEAD");
    }
  });

  it.each([
    ["", "Invalid input: dataSet"],
    ["dataSet=zzsecret", "Invalid input: dataSet"],
    ["dataSet=..%2Fzzsecret", "Invalid input: dataSet"],
    ["dataSet=accounts&format=zzsecret", "Invalid input: format"],
    ["dataSet=accounts&zzsecret=1", "Invalid input"],
    ["dataSet=accounts&dataSet=accounts", "Invalid input"],
    ["dataSet=accounts&format=csv&format=xlsx", "Invalid input"],
    ["dataSet=accounts&__proto__=1", "Invalid input"],
  ])("refuses %j without echoing it", async (query, message) => {
    const reply = await get(query);
    expect(reply.status).toBe(400);
    expect(reply.body).toBe(message);
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["content-disposition"]).toBeUndefined();
  });

  it("names a damaged data file", async () => {
    await writeFile(join(dir, "accounts.json"), "nope");
    const reply = await get("dataSet=accounts");
    expect(reply.status).toBe(500);
    expect(reply.body).toContain("accounts.json is damaged");
  });

  it("gives the dashboard the exports folder", async () => {
    expect((await get("dataSet=goals")).status).toBe(200);
    expect(JSON.parse((await send("/api/overview", TOKEN)).body).exportsDir).toBe(join(dir, "exports"));
  });
});

describe("POST /api/agent/export-data", () => {
  it("writes exactly the file the GET gives, privately, and replies without data or full paths", async () => {
    const before = await listing();
    const reply = await post({ dataSet: "transactions" });
    expect(reply.status).toBe(200);
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(JSON.parse(reply.body)).toEqual({ dataSet: "transactions", format: "csv", file: "exports/transactions.csv", rows: 1 });
    expect(reply.body).not.toContain(base);
    expect(reply.body).not.toContain("SECRETTEXT");
    expect(reply.body).not.toContain("SecretBankName");
    expect(await listing()).toEqual([...before, "sample/exports", "sample/exports/transactions.csv"].sort());
    const path = join(dir, "exports", "transactions.csv");
    expect((await stat(join(dir, "exports"))).mode & 0o777).toBe(0o700);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    const download = await get("dataSet=transactions");
    expect((await readFile(path)).equals(download.bytes)).toBe(true);
    expect(download.body).toContain("'=SECRETTEXT");

    await writeFile(path, "old");
    expect((await post({ dataSet: "transactions", format: "csv" })).status).toBe(200);
    expect((await readFile(path)).equals(download.bytes)).toBe(true);
    expect(await readdir(join(dir, "exports"))).toEqual(["transactions.csv"]);
  });

  it("writes Excel with the GET's bytes and raises the revision", async () => {
    const was = await revision();
    expect((await post({ dataSet: "accounts", format: "xlsx" })).status).toBe(200);
    expect(await revision()).toBeGreaterThan(was);
    const download = await get("dataSet=accounts&format=xlsx");
    expect((await readFile(join(dir, "exports", "accounts.xlsx"))).equals(download.bytes)).toBe(true);
  });

  it("refuses bad tokens, Host, Origin, methods and large bodies", async () => {
    const body = { dataSet: "accounts" };
    expect((await post(body, null)).status).toBe(401);
    expect((await post(body, TOKEN)).status).toBe(401);
    expect((await post(body, AGENT, { Host: "evil.example" })).status).toBe(403);
    expect((await post(body, AGENT, { Origin: "http://evil.example" })).status).toBe(403);
    const wrong = await send(POST, AGENT);
    expect(wrong.status).toBe(405);
    expect(wrong.headers.allow).toBe("POST");
    expect((await post(JSON.stringify({ dataSet: "a".repeat(300_000) }))).status).toBe(413);
    expect(await readdir(dir)).not.toContain("exports");
    expect((await post(body)).status).toBe(200);
  });

  it.each([
    [{ dataSet: "../zzsecret" }, "Invalid input: dataSet"],
    [{ dataSet: "../x" }, "Invalid input: dataSet"],
    [{}, "Invalid input: dataSet"],
    [{ dataSet: "accounts", format: "zzsecret" }, "Invalid input: format"],
    [{ dataSet: "accounts", zzsecret: 1 }, "Invalid input"],
    ["zzsecret{", "Invalid input"],
  ])("refuses %j and writes nothing", async (body, message) => {
    // So a refusal only counts when the route itself works.
    expect((await post({ dataSet: "rules" })).status).toBe(200);
    const before = await listing();
    const reply = await post(body);
    expect(reply.status).toBe(400);
    expect(reply.body).toBe(message);
    expect(await listing()).toEqual(before);
  });

  it("names a damaged data file and keeps the earlier export", async () => {
    expect((await post({ dataSet: "accounts" })).status).toBe(200);
    const path = join(dir, "exports", "accounts.csv");
    const earlier = await readFile(path, "utf8");
    await writeFile(join(dir, "accounts.json"), "nope");
    const reply = await post({ dataSet: "accounts" });
    expect(reply.status).toBe(500);
    expect(reply.body).toContain("accounts.json is damaged");
    expect(await readFile(path, "utf8")).toBe(earlier);
  });
});
