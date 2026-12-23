// Merchant lookup. Only a fake search service on this computer is ever called.
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangeError } from "./labeling.ts";
import { createSearch, lookupMerchant, lookupQuery, searchService } from "./lookup.ts";
import { writeTransactions } from "./storage.ts";

const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";

describe("lookupQuery", () => {
  it.each([
    ["Corner Market", "Corner Market"],
    ["7-Eleven", "7-Eleven"],
    ["Store #482 Main", "Store #482 Main"],
    ["Shop [number]", "Shop"],
    ["Shop 4821", "Shop"],
    ["Card 12 34 ending", "Card ending"],
    ["Cafe 555.0199 x", "Cafe x"],
    ["Pay pat@example.com now", "Pay now"],
    ["[number] 12345", ""],
    ["#-- 12", ""],
    ["Café Ünal", "Café Ünal"],
  ])("sends %j as %j", (merchant, query) => {
    expect(lookupQuery(merchant)).toBe(query);
  });
});

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
const servers: Server[] = [];
let requests: IncomingMessage[];

async function serve(handler: Handler): Promise<URL> {
  const server = createServer((req, res) => {
    requests.push(req);
    handler(req, res);
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return new URL(`http://127.0.0.1:${(server.address() as { port: number }).port}/search?language=en`);
}
const replying = (body: unknown, status = 200) =>
  serve((_req, res) => res.writeHead(status).end(typeof body === "string" ? body : JSON.stringify(body)));

beforeEach(() => {
  requests = [];
});
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

describe("searchService", () => {
  it("sends only the query and returns cleaned titles and snippets", async () => {
    const url = await replying({
      results: [
        { title: "Acme\u0007 Hardware", content: "Call 555 123 4567", url: "https://evil.example/" },
        { content: "no title" },
        null,
        "text",
        { title: "", content: "" },
        { title: "Long", content: "x".repeat(5000) },
        { title: "No content", content: 7 },
      ],
    });
    const before = url.href;
    const results = await searchService(url, "Acme & Co #1", 1000);
    expect(results).toEqual([
      { title: "Acme Hardware", snippet: "Call [number]" },
      { title: "Long", snippet: "x".repeat(117) + "..." },
      { title: "No content", snippet: "" },
    ]);
    expect(url.href).toBe(before);
    const sent = new URL(requests[0]!.url!, "http://x");
    expect([...sent.searchParams]).toEqual([["language", "en"], ["q", "Acme & Co #1"], ["format", "json"]]);
    expect(requests[0]!.method).toBe("GET");
    expect(requests[0]!.headers.accept).toBe("application/json");
    expect(requests[0]!.headers.authorization).toBeUndefined();
    expect(requests[0]!.headers.cookie).toBeUndefined();
  });

  it("returns at most five", async () => {
    const url = await replying({ results: Array.from({ length: 9 }, (_, i) => ({ title: `T${i}` })) });
    expect((await searchService(url, "a", 1000)).map((r) => r.title)).toEqual(["T0", "T1", "T2", "T3", "T4"]);
  });

  it.each([
    ["an error status", { results: [] }, 500],
    ["not JSON", "<html>", 200],
    ["no results array", { results: "x" }, 200],
    ["a null reply", "null", 200],
    ["a reply over 1 MiB", { results: [], pad: "x".repeat(1024 * 1024) }, 200],
  ])("rejects %s", async (_name, body, status) => {
    await expect(searchService(await replying(body, status), "a", 2000)).rejects.not.toThrow("not implemented");
  });

  it("does not follow a redirect", async () => {
    const url = await serve((_req, res) => res.writeHead(302, { Location: "/elsewhere" }).end());
    await expect(searchService(url, "a", 1000)).rejects.toThrow(TypeError);
    expect(requests).toHaveLength(1);
  });

  it("gives up after the timeout", async () => {
    const url = await serve(() => {});
    await expect(searchService(url, "a", 100)).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

describe("createSearch", () => {
  it("sends each query once, also when asked twice at the same time", async () => {
    const search = createSearch(await replying({ results: [{ title: "A" }] }));
    const [first, second] = await Promise.all([search("a"), search("a")]);
    expect(first).toEqual([{ title: "A", snippet: "" }]);
    expect(second).toEqual(first);
    expect(await search("a")).toEqual(first);
    await search("constructor");
    expect(requests).toHaveLength(2);
  });

  it("tries a failed query again", async () => {
    let calls = 0;
    const url = await serve((_req, res) => res.writeHead(calls++ ? 200 : 500).end('{"results":[]}'));
    const search = createSearch(url);
    await expect(search("a")).rejects.not.toThrow("not implemented");
    expect(await search("a")).toEqual([]);
    expect(requests).toHaveLength(2);
  });
});

describe("lookupMerchant", () => {
  let dir: string;
  const merchants = ["Acme 123456789", "12345", null];
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "finapp-lookup-"));
    await writeTransactions(dir, "2026-02", merchants.map((merchant, i) => ({
      id: `t${i}`, accountId: "a", date: "2026-02-01", amountCents: -987654, description: "SECRET DESCRIPTION", merchant,
      pending: false, pendingTransactionId: null,
    })));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const search = () => vi.fn(async () => [{ title: "Acme", snippet: "Hardware" }]);

  it("searches for the cleaned name and nothing else, writing nothing", async () => {
    const spy = search();
    const before = await readdir(dir, { recursive: true });
    expect(await lookupMerchant(dir, "Acme [number]", spy)).toEqual({
      status: "ok", untrusted: { results: [{ title: "Acme", snippet: "Hardware" }] },
    });
    expect(spy.mock.calls).toEqual([["Acme"]]);
    expect(await readdir(dir, { recursive: true })).toEqual(before);
  });

  it.each([
    "Acme", "Acme 123456789", "Acme [number] 9876.54", "SECRET DESCRIPTION", "constructor", "null",
  ])("refuses %j, which no transaction has, and sends nothing", async (merchant) => {
    const spy = search();
    for (const used of [spy, undefined]) {
      const error = await lookupMerchant(dir, merchant, used).then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(ChangeError);
      expect(error).toMatchObject({ status: 400, message: NO_MATCH });
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it("says when lookup is off", async () => {
    expect(await lookupMerchant(dir, "Acme [number]", undefined)).toEqual({
      status: "off", message: "Lookup isn't set up. If you aren't sure what this merchant is, ask the user.",
    });
  });

  it("sends nothing when no name is left", async () => {
    const spy = search();
    expect(await lookupMerchant(dir, "12345", spy)).toEqual({ status: "ok", untrusted: { results: [] } });
    expect(spy).not.toHaveBeenCalled();
  });

  it("says when the service fails, without its error", async () => {
    const reply = await lookupMerchant(dir, "Acme [number]", async () => {
      throw new Error("SECRETMARKER");
    });
    expect(reply).toEqual({
      status: "unavailable", message: "The lookup didn't work. If you aren't sure what this merchant is, ask the user.",
    });
  });
});
