// Test support only: made-up Plaid records, a hand-made PlaidClient and a fake Plaid server on
// 127.0.0.1.
import { readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { join, relative } from "node:path";
import type { PlaidAccount, PlaidTransaction } from "@finapp/shared/plaid-map";
import { vi } from "vitest";
import type { PlaidClient, TransactionPage } from "./plaid-client.ts";

export function account(id: string, fields: Partial<PlaidAccount> = {}, current: number | null = 100): PlaidAccount {
  return {
    account_id: id,
    name: `Account ${id}`,
    type: "depository",
    subtype: "checking",
    balances: { current, available: null, limit: null, iso_currency_code: "USD" },
    ...fields,
  };
}

export function transaction(id: string, fields: Partial<PlaidTransaction> = {}): PlaidTransaction {
  return {
    transaction_id: id,
    account_id: "chk",
    amount: 12.34,
    iso_currency_code: "USD",
    date: "2026-03-10",
    authorized_date: null,
    name: `TXN ${id}`,
    merchant_name: "Shop",
    pending: false,
    pending_transaction_id: null,
    personal_finance_category: null,
    ...fields,
  };
}

export function page(fields: Partial<TransactionPage> = {}): TransactionPage {
  return {
    added: [],
    modified: [],
    removed: [],
    next_cursor: "cursor-1",
    has_more: false,
    transactions_update_status: "HISTORICAL_UPDATE_COMPLETE",
    ...fields,
  };
}

/** A PlaidClient of vi.fn()s with harmless defaults. */
export function fakeClient() {
  return {
    createLink: vi.fn<PlaidClient["createLink"]>(async () => ({ linkToken: "link-MARK", url: "https://secure.plaid.com/hl/x" })),
    createSignInLink: vi.fn<PlaidClient["createSignInLink"]>(async () => ({ linkToken: "link-MARK-2", url: "https://secure.plaid.com/hl/again" })),
    needsSignIn: vi.fn<PlaidClient["needsSignIn"]>(async () => false),
    linkResult: vi.fn<PlaidClient["linkResult"]>(async () => ({ status: "waiting" })),
    exchange: vi.fn<PlaidClient["exchange"]>(async () => ({ itemId: "item-1", accessToken: "access-MARK-1" })),
    accounts: vi.fn<PlaidClient["accounts"]>(async () => [account("chk")]),
    liabilities: vi.fn<PlaidClient["liabilities"]>(async () => ({})),
    refresh: vi.fn<PlaidClient["refresh"]>(async () => {}),
    removeItem: vi.fn<PlaidClient["removeItem"]>(async () => {}),
    transactionPage: vi.fn<PlaidClient["transactionPage"]>(async () => page({ added: [transaction("t1")] })),
  };
}

/** Every file under `dir`, path to content. */
export async function snapshot(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out[relative(dir, path)] = await readFile(path, "utf8");
  }
  return out;
}

export type Seen = { method: string; path: string; headers: IncomingHttpHeaders; body: string };
export type Answer = { status?: number; body?: unknown; raw?: string; headers?: Record<string, string>; hang?: boolean };

/** A fake Plaid: `answer` decides each reply; `seen` records each request. */
export async function startFakePlaid(answer: (request: Seen) => Answer) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const request = { method: req.method ?? "", path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks).toString() };
      seen.push(request);
      const a = answer(request);
      if (a.hang) return;
      res.writeHead(a.status ?? 200, { "Content-Type": "application/json", ...a.headers });
      res.end(a.raw ?? JSON.stringify(a.body ?? {}));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    seen,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

export type FetchedCall = { url: string; secret: string | null; body: Record<string, unknown> };

/**
 * A stand-in for global fetch that plays Plaid for one new bank, with MARK tokens. `calls` records
 * every request; nothing leaves the process.
 */
export function fakePlaidFetch() {
  const calls: FetchedCall[] = [];
  const bodies: Record<string, unknown> = {
    "/link/token/create": { link_token: "link-MARK", hosted_link_url: "https://secure.plaid.com/hl/new" },
    "/link/token/get": {
      link_sessions: [{ results: { item_add_results: [{ public_token: "public-MARK", institution: { name: "Platypus", institution_id: "ins_new" } }] } }],
    },
    "/item/public_token/exchange": { item_id: "item-new", access_token: "access-MARK-new" },
    "/item/get": { item: { error: null } },
    "/accounts/get": { accounts: [account("chk")] },
    "/transactions/sync": page({ added: [transaction("t1")] }),
    "/liabilities/get": { liabilities: {} },
  };
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ url, secret: headers["PLAID-SECRET"] ?? null, body: JSON.parse(init.body as string) });
    return new Response(JSON.stringify(bodies[new URL(url).pathname] ?? {}));
  });
  return { fetch, calls };
}
