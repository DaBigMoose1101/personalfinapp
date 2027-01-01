// Spec 022, AC3, AC4 and AC6 to AC12: the receipt changes over a real data directory.
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Receipt, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newestTransactionDate } from "./app-email.ts";
import { readAgentReport } from "./agent-api.ts";
import { applyBankUpdate } from "./bank-sync.ts";
import type { Email } from "./email.ts";
import { buildExport } from "./exports.ts";
import { removeImport, saveImport } from "./imports.ts";
import { ChangeError, setUserLabel } from "./labeling.ts";
import { EmailError, GONE_MESSAGE, type MailBody } from "./mail-source.ts";
import { readOverview } from "./overview.ts";
import {
  approveReceipt,
  attachReceipt,
  checkReceiptDate,
  commitReceipts,
  fingerprintOf,
  readReceiptState,
  rejectReceipt,
  settle,
  submitReceipt,
  unmatchReceipt,
} from "./receipts.ts";
import { writeSampleData } from "./sample.ts";
import {
  ACCOUNTS_FILE,
  DataFileError,
  LABELS_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  RECEIPTS_FILE,
  writeDataFile,
  writeTransactions,
} from "./storage.ts";

vi.mock("./storage.ts", async (original) => {
  const actual = await original<typeof import("./storage.ts")>();
  return { ...actual, writeDataFile: vi.fn(actual.writeDataFile) };
});
const actual = await vi.importActual<typeof import("./storage.ts")>("./storage.ts");

const TODAY = "2026-04-01";
const INBOX = "00000000-0000-4000-8000-000000000001";
const INBOX2 = "00000000-0000-4000-8000-000000000002";
const IMPORT = "11111111-1111-4111-8111-111111111111";
const checking = { id: "a1", name: "Checking", institution: "Test Bank", type: "checking" as const, balanceCents: 500000, creditLimitCents: null };
const card = { id: "c1", name: "Card", institution: "Test Bank", type: "credit" as const, balanceCents: -40000, creditLimitCents: 100000 };
const bankTx = (id: string, date: string, amountCents: number, fields: Partial<Transaction> = {}): Transaction => ({
  id, accountId: "a1", date, amountCents, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null, ...fields,
});
const OLD = bankTx("old", "2026-03-01", -100);
const NEWEST = bankTx("newest", "2026-03-25", -200);

let dir: string;
let messages: Map<string, MailBody>;
const read = vi.fn(async ({ messageId }: { inboxId: string; messageId: string }) => {
  const found = messages.get(messageId);
  if (!found) throw new EmailError(GONE_MESSAGE, 400);
  return found;
});
const email = { read } as unknown as Email;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-receipts-"));
  vi.mocked(writeDataFile).mockReset().mockImplementation(actual.writeDataFile);
  read.mockClear();
  messages = new Map();
  await writeDataFile(dir, ACCOUNTS_FILE, [checking, card]);
  await writeTransactions(dir, "2026-03", [OLD, NEWEST]);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

function mail(messageId: string, body = "Total $22.50", subject = "Your receipt", fields: Partial<MailBody> = {}): string {
  messages.set(messageId, {
    messageId, receivedAt: "2026-03-10T12:00:00.000Z", attachments: 0, senderName: "Shop",
    senderAddress: `${messageId}@shop.example`, subject, body, cut: false, ...fields,
  });
  return messageId;
}
const input = (messageId: string, fields: Partial<{ inboxId: string; merchant: string; amount: string; date: string }> = {}) =>
  ({ inboxId: INBOX, messageId, merchant: "Shop", amount: "22.50", date: "2026-03-10", ...fields });
const submit = (messageId: string, fields: Parameters<typeof input>[1] = {}) => submitReceipt(dir, email, input(messageId, fields), TODAY);
const receipts = () => readDataFile(dir, RECEIPTS_FILE);
const one = async (): Promise<Receipt> => (await receipts())[0]!;
const statuses = async () => (await receipts()).map((r) => [r.messageId, r.status, r.transactionId]);
async function bank(...transactions: Transaction[]) {
  await writeTransactions(dir, "2026-03", [OLD, NEWEST, ...transactions]);
}
const approve = async (fields: Partial<{ merchant: string; amount: string; date: string }> = {}) =>
  approveReceipt(dir, { id: (await one()).id, merchant: "Shop", amount: "22.50", date: "2026-03-10", ...fields }, TODAY);

async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}
async function refused(run: () => Promise<unknown>, status: number, message: string) {
  const before = await snapshot();
  const error = await run().then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect([(error as ChangeError).status, (error as ChangeError).message]).toEqual([status, message]);
  expect(await snapshot()).toEqual(before);
}
const update = (upserts: Transaction[], removed: string[] = []) => ({
  accounts: [checking, card], skippedAccounts: 0, upserts, removed, moves: {}, liabilities: [], cursor: "c", historyComplete: true,
});
const sync = (upserts: Transaction[], removed: string[] = []) => applyBankUpdate(dir, "item-1", update(upserts, removed), new Date("2026-04-01T10:00:00.000Z"));
const rows = (...amounts: number[]): Parameters<typeof saveImport>[1] => ({
  importId: IMPORT,
  account: { kind: "new", name: "Imported", institution: "Credit Union", type: "checking", balanceCents: 100 },
  rows: amounts.map((amountCents) => ({ date: "2026-03-11", description: "Shop", amountCents })),
});
async function everyStored(): Promise<string[]> {
  const ids: string[] = [];
  for (const month of await listTransactionMonths(dir)) ids.push(...(await readTransactions(dir, month)).map((t) => t.id));
  return ids;
}
async function merchantRows(dataSet: "transactions", merchant: string) {
  const { body } = await buildExport(dir, { dataSet, format: "csv" });
  return body.toString("utf8").split("\n").filter((line) => line.includes(merchant)).length;
}

describe("fingerprintOf", () => {
  it("hashes the raw arrival time, sender, subject and body", () => {
    mail("1-1", "Body 123456789", "Subject https://x.example");
    const m = messages.get("1-1")!;
    const expected = createHash("sha256").update(JSON.stringify([m.receivedAt, m.senderAddress, m.subject, m.body])).digest("hex");
    expect(fingerprintOf(m)).toBe(expected);
    expect(fingerprintOf({ ...m, messageId: "9-9", senderName: "x" })).toBe(expected);
    expect(fingerprintOf({ ...m, body: "Body 123456780" })).not.toBe(expected);
  });
});

describe("checkReceiptDate", () => {
  const list = [NEWEST, OLD];
  it("accepts from the earliest bank date to today", () => {
    expect(() => checkReceiptDate("2026-03-01", TODAY, list)).not.toThrow();
    expect(() => checkReceiptDate(TODAY, TODAY, list)).not.toThrow();
  });
  it.each([
    ["2026-04-02", list, "That date is in the future. Submit it once it has been paid."],
    ["2026-02-28", list, "That date is before your bank data starts."],
    ["2026-03-10", [], "That date is before your bank data starts."],
  ])("refuses %s", (date, transactions, message) => {
    expect(() => checkReceiptDate(date, TODAY, transactions)).toThrowError(expect.objectContaining({ message, status: 400 }));
  });
});

describe("readReceiptState and commitReceipts", () => {
  const approved: Receipt = {
    id: "22222222-2222-4222-8222-222222222222", inboxId: INBOX, messageId: "1-1", fingerprint: "a".repeat(64), subject: "s",
    receivedAt: "2026-03-10T12:00:00.000Z", merchant: "Shop", amountCents: 2250, date: "2026-03-10", mentionsRefund: false,
    status: "approved", transactionId: null, declinedIds: [],
  };

  it("reads the bank transactions without email expenses", async () => {
    await writeDataFile(dir, RECEIPTS_FILE, [approved]);
    const state = await readReceiptState(dir);
    expect(state.receipts).toEqual([approved]);
    expect(state.labels).toEqual({});
    expect(state.bank.map((t) => t.id).sort()).toEqual(["newest", "old"]);
    await writeFile(join(dir, RECEIPTS_FILE.name), "[{}]");
    await expect(readReceiptState(dir)).rejects.toBeInstanceOf(DataFileError);
  });

  it("writes nothing when nothing changes", async () => {
    const before = await snapshot();
    const state = await readReceiptState(dir);
    await expect(commitReceipts(dir, state, state.receipts)).resolves.toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it("settles, then writes labels before receipts", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250));
    await writeDataFile(dir, LABELS_FILE, { [`email-expense-${approved.id}`]: { category: "dining", setBy: "user" } });
    await writeDataFile(dir, RECEIPTS_FILE, [approved]);
    const state = await readReceiptState(dir);
    vi.mocked(writeDataFile).mockClear();
    const result = await commitReceipts(dir, state, state.receipts);
    expect(result.map((r) => r.transactionId)).toEqual(["t1"]);
    expect(vi.mocked(writeDataFile).mock.calls.map((call) => call[1].name)).toEqual(["labels.json", "email-receipts.json"]);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({ t1: { category: "dining", setBy: "user" } });
  });

  it("settle attaches a waiting receipt", async () => {
    await writeDataFile(dir, RECEIPTS_FILE, [{ ...approved, status: "open" }]);
    await bank(bankTx("t1", "2026-03-11", -2250));
    await settle(dir);
    expect(await statuses()).toEqual([["1-1", "attached", "t1"]]);
  });
});

describe("submitReceipt", () => {
  it("stores a suggestion with the cleaned subject and no body", async () => {
    mail("1-1", "Total $22.50\nSECRETBODY", "Receipt 123456789\nsee https://x.example/a");
    await expect(submit("1-1")).resolves.toEqual({ result: "suggested", mentionsRefund: false, possibleDuplicate: false });
    expect(await one()).toMatchObject({
      inboxId: INBOX, messageId: "1-1", fingerprint: fingerprintOf(messages.get("1-1")!), subject: "Receipt [number] see [link]",
      receivedAt: "2026-03-10T12:00:00.000Z", merchant: "Shop", amountCents: 2250, date: "2026-03-10", status: "open",
      transactionId: null, declinedIds: [],
    });
    expect((await one()).id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await readFile(join(dir, RECEIPTS_FILE.name), "utf8")).not.toContain("SECRETBODY");
  });

  it("attaches the one match, leaving bank files and the user's label byte-identical (AC4)", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250));
    await setUserLabel(dir, { transactionId: "t1", category: "dining" });
    const before = await snapshot();
    mail("1-1");
    await expect(submit("1-1")).resolves.toEqual({ result: "attached", mentionsRefund: false, possibleDuplicate: false });
    expect(await statuses()).toEqual([["1-1", "attached", "t1"]]);
    expect((await snapshot()).filter(([name]) => !name!.endsWith(RECEIPTS_FILE.name))).toEqual(before);
  });

  it("says when the user picks, and warns about refunds and duplicates", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250));
    mail("1-1");
    mail("1-2", "Total $22.50\n\n\nAsk\nus about a refund");
    await expect(submit("1-1")).resolves.toEqual({ result: "user-picks", mentionsRefund: false, possibleDuplicate: false });
    await expect(submit("1-2")).resolves.toEqual({ result: "user-picks", mentionsRefund: true, possibleDuplicate: true });
  });

  it.each([
    ["Total $5.00", {}, "That amount isn't in the email. Use the total charged, exactly as written."],
    ["Total EUR 22.50", {}, "That amount isn't clearly in US dollars, so it can't be recorded."],
    ["We've refunded $22.50", {}, "That looks like a refund, so it can't be recorded as an expense."],
    ["Total $22.50", { date: "2026-04-02" }, "That date is in the future. Submit it once it has been paid."],
    ["Total $22.50", { date: "2026-02-28" }, "That date is before your bank data starts."],
  ])("refuses %s %j and changes no file (AC3)", async (body, fields, message) => {
    mail("1-1", body);
    await refused(() => submit("1-1", fields), 400, message);
  });

  it("passes on the inbox's error and writes nothing", async () => {
    const before = await snapshot();
    await expect(submit("1-99")).rejects.toThrow(GONE_MESSAGE);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses the same email in every status, without reading it, and under a new inbox id (AC8)", async () => {
    mail("1-1");
    await submit("1-1");
    const known = "That email was already submitted. Don't submit it again.";
    for (const step of [async () => {}, () => approve(), async () => rejectReceipt(dir, (await one()).id)]) {
      await step();
      read.mockClear();
      await refused(() => submit("1-1"), 400, known);
      expect(read).not.toHaveBeenCalled();
      await refused(() => submit("1-1", { inboxId: INBOX2 }), 400, known);
    }
    await sync([bankTx("t1", "2026-03-11", -2250)]);
    expect(await statuses()).toEqual([["1-1", "rejected", null]]);
  });

  it("stores one of two submissions of the same email made at once", async () => {
    mail("1-1");
    const results = await Promise.allSettled([submit("1-1"), submit("1-1")]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await receipts()).toHaveLength(1);
  });

  it("stops at 100 waiting receipts", async () => {
    await writeDataFile(dir, RECEIPTS_FILE, Array.from({ length: 100 }, (_, i): Receipt => ({
      id: `33333333-3333-4333-8333-${String(i).padStart(12, "0")}`, inboxId: INBOX, messageId: `2-${i}`,
      fingerprint: String(i).padStart(64, "0"), subject: "s", receivedAt: "2026-03-10T12:00:00.000Z", merchant: "Shop",
      amountCents: 7, date: "2026-03-10", mentionsRefund: false, status: "open", transactionId: null, declinedIds: [],
    })));
    mail("1-1");
    await refused(() => submit("1-1"), 400, "100 receipts are waiting. Ask the user to review them in the dashboard first.");
  });

  it("is emptied by sample data (AC16)", async () => {
    const sample = join(dir, "sample");
    await writeSampleData(dir, TODAY);
    const today = await newestTransactionDate(sample);
    mail("1-1");
    await submitReceipt(sample, email, input("1-1", { date: today! }), TODAY);
    expect(await readDataFile(sample, RECEIPTS_FILE)).toHaveLength(1);
    await writeSampleData(dir, TODAY);
    expect(await readDataFile(sample, RECEIPTS_FILE)).toEqual([]);
  });
});

describe("the user's choices", () => {
  const GONE = "That receipt is no longer waiting.";
  const UNKNOWN = "44444444-4444-4444-8444-444444444444";

  it("lists several matches, and picking one attaches it and the other receipt's (AC5, AC6)", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250));
    mail("1-1");
    mail("1-2");
    await submit("1-1");
    await submit("1-2");
    const overview = await readOverview(dir);
    expect(overview.receiptChoices.map((c) => c.candidateIds)).toEqual([["t1", "t2"], ["t1", "t2"]]);
    expect(overview.receiptSuggestions).toEqual([]);
    await attachReceipt(dir, { id: (await one()).id, transactionId: "t2" });
    expect(await statuses()).toEqual([["1-1", "attached", "t2"], ["1-2", "attached", "t1"]]);
    const after = await readOverview(dir);
    expect(after.transactions.find((t) => t.id === "t2")!.receipt).toEqual(
      { id: (await one()).id, merchant: "Shop", date: "2026-03-10", subject: "Your receipt" });
  });

  it("moves an approved expense's label to the transaction the user picks", async () => {
    mail("1-1");
    await submit("1-1");
    await approve();
    await setUserLabel(dir, { transactionId: `email-expense-${(await one()).id}`, category: "dining" });
    await sync([bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250)]);
    await attachReceipt(dir, { id: (await one()).id, transactionId: "t2" });
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({ t2: { category: "dining", setBy: "user" } });
  });

  it("refuses a pick that isn't a candidate or a receipt that isn't waiting", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250));
    mail("1-1");
    await submit("1-1");
    const { id } = await one();
    await refused(() => attachReceipt(dir, { id, transactionId: "newest" }), 404, "That transaction no longer matches. Pick again.");
    await refused(() => attachReceipt(dir, { id: UNKNOWN, transactionId: "t1" }), 404, GONE);
    await rejectReceipt(dir, id);
    await refused(() => attachReceipt(dir, { id, transactionId: "t1" }), 404, GONE);
    await refused(() => rejectReceipt(dir, id), 404, GONE);
    await refused(() => rejectReceipt(dir, UNKNOWN), 404, GONE);
    await refused(() => unmatchReceipt(dir, id), 404, GONE);
    await refused(() => approve(), 404, GONE);
  });

  it("makes a choice a suggestion with None of these", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250));
    mail("1-1");
    await submit("1-1");
    await unmatchReceipt(dir, (await one()).id);
    expect((await one()).declinedIds).toEqual(["t1", "t2"]);
    const overview = await readOverview(dir);
    expect(overview.receiptChoices).toEqual([]);
    expect(overview.receiptSuggestions.map((s) => s.merchant)).toEqual(["Shop"]);
  });

  it("unmatches an attached receipt, which may match elsewhere", async () => {
    await bank(bankTx("t1", "2026-03-11", -2250));
    mail("1-1");
    await submit("1-1");
    await unmatchReceipt(dir, (await one()).id);
    expect(await one()).toMatchObject({ status: "open", transactionId: null, declinedIds: ["t1"] });
    await sync([bankTx("t3", "2026-03-12", -2250)]);
    expect(await statuses()).toEqual([["1-1", "attached", "t3"]]);
  });

  it("counts an expense only once approved, once everywhere, with the edits (AC7)", async () => {
    mail("1-1");
    const before = await readOverview(dir);
    await submit("1-1");
    const waiting = await readOverview(dir);
    for (const key of ["transactions", "cashFlow", "spending", "forecast", "costCuts"] as const) expect(waiting[key]).toEqual(before[key]);
    await approve({ merchant: "Corner Shop", amount: "30.00", date: "2026-03-12" });
    const after = await readOverview(dir);
    const { id } = await one();
    expect(after.transactions.filter((t) => t.merchant === "Corner Shop")).toEqual([expect.objectContaining({
      id: `email-expense-${id}`, accountId: "email-receipts", date: "2026-03-12", amountCents: -3000,
      receipt: { id, merchant: "Corner Shop", date: "2026-03-12", subject: "Your receipt" },
    })]);
    expect(after.cashFlow[0]!.outCents).toBe(before.cashFlow[0]!.outCents + 3000);
    expect(after.spending[0]).not.toEqual(before.spending[0]);
    await writeFile(join(dir, "budgets.json"), JSON.stringify({ dining: 10000 }));
    await setUserLabel(dir, { transactionId: `email-expense-${id}`, category: "dining" });
    expect((await readOverview(dir)).budgets).toEqual([{ category: "dining", limitCents: 10000, spentCents: 3000 }]);
    expect(await merchantRows("transactions", "Corner Shop")).toBe(1);
    expect(await everyStored()).toEqual(["old", "newest"]);
  });

  it("changes no report when rejected, and drops an approved expense's label", async () => {
    mail("1-1");
    const before = await readOverview(dir);
    await submit("1-1");
    await approve();
    await setUserLabel(dir, { transactionId: `email-expense-${(await one()).id}`, category: "dining" });
    await rejectReceipt(dir, (await one()).id);
    const after = await readOverview(dir);
    expect(after.transactions).toEqual(before.transactions);
    expect(after.cashFlow).toEqual(before.cashFlow);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({});
  });

  it("checks the dates again on approval", async () => {
    mail("1-1");
    await submit("1-1");
    await refused(() => approve({ date: "2026-04-02" }), 400, "That date is in the future. Submit it once it has been paid.");
    await refused(() => approve({ date: "2026-02-01" }), 400, "That date is before your bank data starts.");
  });
});

describe("settling after syncs and imports", () => {
  async function approvedExpense() {
    mail("1-1");
    await submit("1-1");
    await approve();
    await setUserLabel(dir, { transactionId: `email-expense-${(await one()).id}`, category: "dining" });
  }
  const countsOnce = async (transactionId: string) => {
    const overview = await readOverview(dir);
    expect(overview.transactions.filter((t) => t.amountCents === -2250).map((t) => t.id)).toEqual([transactionId]);
    expect(await statuses()).toEqual([["1-1", "attached", transactionId]]);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({ [transactionId]: { category: "dining", setBy: "user" } });
    expect((await everyStored()).filter((id) => id.startsWith("email-expense-"))).toEqual([]);
  };

  it("counts an approved expense once after a sync (AC9, AC11)", async () => {
    await approvedExpense();
    await sync([bankTx("t1", "2026-03-11", -2250)]);
    await countsOnce("t1");
  });

  it("counts it once after a statement import (AC9, AC11)", async () => {
    await approvedExpense();
    await saveImport(dir, rows(-2250));
    await countsOnce(`import-${IMPORT}-0`);
  });

  it("turns it into a choice with two matches (AC9)", async () => {
    await approvedExpense();
    await sync([bankTx("t1", "2026-03-11", -2250), bankTx("t2", "2026-03-12", -2250)]);
    expect(await statuses()).toEqual([["1-1", "open", null]]);
    const overview = await readOverview(dir);
    expect(overview.transactions.filter((t) => t.amountCents === -2250).map((t) => t.id).sort()).toEqual(["t1", "t2"]);
    expect(overview.receiptChoices).toHaveLength(1);
  });

  it("ends the same when a sync is interrupted before the sync state and repeated (AC9)", async () => {
    await approvedExpense();
    vi.mocked(writeDataFile).mockImplementation(async (d, file, value) => {
      if (file.name === "sync-state.json") throw new Error("interrupted");
      return actual.writeDataFile(d, file, value);
    });
    await expect(sync([bankTx("t1", "2026-03-11", -2250)])).rejects.toThrow("interrupted");
    vi.mocked(writeDataFile).mockImplementation(actual.writeDataFile);
    await sync([bankTx("t1", "2026-03-11", -2250)]);
    await countsOnce("t1");
  });

  it("keeps the receipt from pending to posted, even with another amount (AC10)", async () => {
    await sync([bankTx("p", "2026-03-11", -2250, { pending: true })]);
    mail("1-1");
    await submit("1-1");
    await sync([bankTx("q", "2026-03-12", -2900, { pendingTransactionId: "p" })], ["p"]);
    expect(await statuses()).toEqual([["1-1", "attached", "q"]]);
  });

  it("does not match a declined pending transaction again once posted (AC10)", async () => {
    await sync([bankTx("p", "2026-03-11", -2250, { pending: true })]);
    mail("1-1");
    await submit("1-1");
    await unmatchReceipt(dir, (await one()).id);
    await sync([bankTx("q", "2026-03-12", -2250, { pendingTransactionId: "p" })], ["p"]);
    expect(await statuses()).toEqual([["1-1", "open", null]]);
  });

  it("reopens a removed import's receipts (AC10, AC11)", async () => {
    await saveImport(dir, rows(-2250));
    mail("1-1");
    await submit("1-1");
    expect(await statuses()).toEqual([["1-1", "attached", `import-${IMPORT}-0`]]);
    await removeImport(dir, IMPORT);
    expect(await statuses()).toEqual([["1-1", "open", null]]);
    expect(await everyStored()).toEqual(["old", "newest"]);
  });

  it("stops a sync and an import before any write when the receipts are damaged", async () => {
    await writeFile(join(dir, RECEIPTS_FILE.name), "{");
    const before = await snapshot();
    await expect(sync([bankTx("t1", "2026-03-11", -2250)])).rejects.toBeInstanceOf(DataFileError);
    await expect(saveImport(dir, rows(-2250))).rejects.toBeInstanceOf(DataFileError);
    expect(await snapshot()).toEqual(before);
  });
});

describe("today stays the bank's (AC12)", () => {
  it("leaves asOf alone for an approved expense after the newest bank transaction", async () => {
    await writeDataFile(dir, ACCOUNTS_FILE, [checking, card]);
    mail("1-1");
    const before = await readOverview(dir);
    await submit("1-1", { date: "2026-03-30" });
    await approve({ date: "2026-03-30" });
    const after = await readOverview(dir);
    expect(after.transactions[0]!.date).toBe("2026-03-30");
    expect(before.forecast.asOf).toBe("2026-03-25");
    expect(after.forecast.asOf).toBe("2026-03-25");
    expect(after.spendingLimit.asOf).toBe(before.spendingLimit.asOf);
    expect(after.costCuts.asOf).toBe(before.costCuts.asOf);
    expect(after.debtPayoff.asOf).toBe(before.debtPayoff.asOf);
    for (const name of ["forecast", "spending-limit", "cost-cuts", "debt-payoff"]) {
      const reply = await readAgentReport(dir, name, "");
      expect(reply.status).toBe(200);
      expect(reply.body, name).not.toContain("2026-03-30");
    }
    expect(await newestTransactionDate(dir)).toBe("2026-03-25");
  });
});

describe("the weekly budget and email expenses (spec 024, AC9)", () => {
  it("ignores an approved expense dated after the newest bank transaction", async () => {
    const before = (await readOverview(dir, "2026-03-31")).weeklyBudget;
    mail("1-1");
    await submit("1-1");
    await approve({ date: "2026-03-31" });
    const after = await readOverview(dir, "2026-03-31");
    expect(after.transactions.some((t) => t.date === "2026-03-31")).toBe(true);
    expect([after.weeklyBudget.newestDate, after.weeklyBudget.spentCents]).toEqual(["2026-03-25", 0]);
    expect(after.weeklyBudget).toEqual(before);
  });
});
