// Spec 019, AC3, AC4, AC5 and AC10: the banks of each Plaid set, with a stubbed fetch. Nothing
// here contacts Plaid, and HOME is always a temporary directory.
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppBanks } from "./app-banks.ts";
import type { Banks } from "./banks.ts";
import { fakePlaidFetch, snapshot } from "./fake-plaid.ts";
import { startServer } from "./server.ts";

const SETS = ["sandbox", "production"] as const;
const URLS = { sandbox: "https://sandbox.plaid.com/", production: "https://production.plaid.com/" };
const SECRETS = { sandbox: "MARK-sandbox-secret", production: "MARK-production-secret" };
const NAMES = { sandbox: "PLAID_SECRET", production: "PLAID_PRODUCTION_SECRET" };
const realFetch = globalThis.fetch;

let base: string;
let home: string;
let dataDir: string;
let config: string;
let plaid: ReturnType<typeof fakePlaidFetch>;
const opened: Banks[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-app-banks-"));
  home = join(base, "home");
  dataDir = join(base, "data");
  config = join(home, ".config", "personalfinapp");
  await mkdir(config, { recursive: true });
  plaid = fakePlaidFetch();
  vi.stubGlobal("fetch", plaid.fetch);
});
afterEach(async () => {
  for (const banks of opened.splice(0)) await banks.close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(base, { recursive: true, force: true });
});

const env = (...sets: (typeof SETS)[number][]) =>
  writeFile(join(config, ".env"), `PLAID_CLIENT_ID=MARK-id\n${sets.map((s) => `${NAMES[s]}=${SECRETS[s]}\n`).join("")}`, { mode: 0o600 });

async function open(set: (typeof SETS)[number]) {
  const banks = await createAppBanks(dataDir, home, set);
  opened.push(banks);
  return banks;
}
const idle = (banks: Banks) => vi.waitFor(() => expect(banks.state().status).toBe("idle"), { timeout: 8000 });
async function connect(banks: Banks) {
  await banks.connect();
  await idle(banks);
  banks.sync({ refresh: false });
  await idle(banks);
}

describe.each(SETS)("createAppBanks for %s", (set) => {
  const other = set === "sandbox" ? "production" : "sandbox";

  it("makes no request while starting", async () => {
    await env(...SETS);
    const banks = await open(set);
    expect(banks.state()).toMatchObject({ setup: null, banks: [], slots: set === "production" ? { used: 0, limit: 10 } : null });
    expect(plaid.fetch).not.toHaveBeenCalled();
  });

  it("sends only its own secret, only to its own address", { timeout: 20_000 }, async () => {
    await env(...SETS);
    const banks = await open(set);
    await connect(banks);
    expect(banks.state()).toMatchObject({ error: null, banks: [{ name: "Platypus", error: null }] });
    expect(plaid.calls.length).toBeGreaterThan(5);
    for (const call of plaid.calls) {
      expect(call.url.startsWith(URLS[set]), call.url).toBe(true);
      expect(call.secret).toBe(SECRETS[set]);
      expect(JSON.stringify(call)).not.toContain(SECRETS[other]);
    }
  });

  it("names its missing secret and requests nothing when only the other is set", async () => {
    await env(other);
    const banks = await open(set);
    expect(banks.state().setup).toBe(`Add PLAID_CLIENT_ID and ${NAMES[set]} to ~/.config/personalfinapp/.env, then restart the app.`);
    await expect(banks.connect()).rejects.toMatchObject({ status: 409 });
    expect(plaid.fetch).not.toHaveBeenCalled();
  });

  it("leaves the other set's files byte-identical", { timeout: 20_000 }, async () => {
    await env(...SETS);
    const items = JSON.stringify([{ itemId: "kept", accessToken: "access-kept", institutionId: "ins_kept", institution: "Kept" }]);
    await writeFile(join(config, `plaid-items.${other}.json`), items, { mode: 0o600 });
    await mkdir(join(dataDir, other), { recursive: true });
    await writeFile(join(dataDir, other, "accounts.json"), "[]  ");
    const before = await snapshot(join(dataDir, other));
    const banks = await open(set);
    await connect(banks);
    expect(banks.state().banks).toHaveLength(1);
    expect(await readFile(join(config, `plaid-items.${other}.json`), "utf8")).toBe(items);
    expect(await snapshot(join(dataDir, other))).toEqual(before);
    expect(Object.keys(await snapshot(join(dataDir, set)))).toContain("accounts.json");
    expect((await stat(join(config, `plaid-items.${set}.json`))).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(plaid.calls)).not.toContain("access-kept");
  });
});

describe("a production run", () => {
  it("asks for 730 days of transactions and liabilities only", async () => {
    await env("production");
    const banks = await open("production");
    await banks.connect();
    const create = plaid.calls[0]!;
    expect(create.url).toBe("https://production.plaid.com/link/token/create");
    expect(create.body.transactions).toStrictEqual({ days_requested: 730 });
    expect(create.body.products).toStrictEqual(["transactions"]);
    expect(create.body.required_if_supported_products).toStrictEqual(["liabilities"]);
  });

  it("puts no key or token in a reply, output or data file", { timeout: 20_000 }, async () => {
    await env(...SETS);
    const output: unknown[] = [];
    for (const name of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, name).mockImplementation((...args) => void output.push(args));
    }
    for (const stream of [process.stdout, process.stderr]) {
      const write = stream.write.bind(stream);
      vi.spyOn(stream, "write").mockImplementation((...args: Parameters<typeof write>) => (output.push(String(args[0])), write(...args)));
    }
    const banks = await open("production");
    await connect(banks);
    await mkdir(join(base, "dist"));
    await writeFile(join(base, "dist", "index.html"), "x");
    const server = await startServer({
      port: 0, webRoot: join(base, "dist"),
      api: { token: "a1".repeat(32), agentToken: "b2".repeat(32), dir: join(dataDir, "production"), banks },
    });
    try {
      const replies: string[] = [];
      for (const [path, token] of [["/api/banks", "a1"], ["/api/overview", "a1"], ["/api/agent/bank-connections", "b2"],
        ["/api/agent/accounts", "b2"], ["/api/agent/transactions", "b2"]] as const) {
        const reply = await realFetch(server.url + path, { headers: { Authorization: `Bearer ${token.repeat(32)}` } });
        expect(reply.status, path).toBe(200);
        replies.push(await reply.text());
      }
      expect(replies[1]).toContain('"dataSet":"production"');
      expect(JSON.stringify([replies, banks.state(), await snapshot(dataDir), output])).not.toContain("MARK");
      expect(await readFile(join(config, "plaid-slots.production.json"), "utf8")).not.toContain("MARK");
    } finally {
      await server.close();
    }
  });
});
