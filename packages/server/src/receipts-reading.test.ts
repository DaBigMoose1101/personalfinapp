// Spec 022: how the receipts appear when data is read.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Receipt, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readBankSources, readLabelSources, receiptLists, receiptRefs } from "./overview.ts";
import { RECEIPTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const id = (n: number) => `55555555-5555-4555-8555-${String(n).padStart(12, "0")}`;
const receipt = (n: number, fields: Partial<Receipt> = {}): Receipt => ({
  id: id(n), inboxId: "i", messageId: `1-${n}`, fingerprint: String(n).padStart(64, "0"), subject: `Subject ${n}`,
  receivedAt: "2026-03-10T12:00:00.000Z", merchant: `Shop ${n}`, amountCents: 100 * n, date: "2026-03-10", mentionsRefund: false,
  status: "open", transactionId: null, declinedIds: [], ...fields,
});
const tx = (txId: string, amountCents: number): Transaction => ({
  id: txId, accountId: "a1", date: "2026-03-10", amountCents, description: "d", merchant: null, pending: false,
  pendingTransactionId: null,
});

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-reading-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("readLabelSources", () => {
  it("adds the approved expenses that readBankSources leaves out", async () => {
    await writeTransactions(dir, "2026-03", [tx("t1", -100)]);
    await writeDataFile(dir, RECEIPTS_FILE, [receipt(1), receipt(2, { status: "approved" })]);
    expect((await readLabelSources(dir)).transactions.map((t) => t.id)).toEqual(["t1", `email-expense-${id(2)}`]);
    expect((await readBankSources(dir)).transactions.map((t) => t.id)).toEqual(["t1"]);
  });
});

describe("receiptLists", () => {
  it("splits open receipts into suggestions and choices, newest first, then id", () => {
    const receipts = [
      receipt(1, { date: "2026-03-09" }),
      receipt(3),
      receipt(2, { mentionsRefund: true }),
      receipt(4, { amountCents: 500 }),
      receipt(5, { status: "approved" }),
      receipt(6, { status: "rejected" }),
      receipt(7, { status: "attached", transactionId: "taken", amountCents: 500 }),
    ];
    const bank = [tx("a", -500), tx("b", -500), tx("taken", -500)];
    const lists = receiptLists(receipts, bank);
    expect(lists.receiptSuggestions.map((s) => s.id)).toEqual([id(2), id(3), id(1)]);
    expect(lists.receiptSuggestions[0]).toStrictEqual({
      id: id(2), merchant: "Shop 2", amountCents: 200, date: "2026-03-10", subject: "Subject 2",
      receivedAt: "2026-03-10T12:00:00.000Z", mentionsRefund: true, possibleDuplicate: false,
    });
    expect(lists.receiptChoices).toStrictEqual([{
      id: id(4), merchant: "Shop 4", amountCents: 500, date: "2026-03-10", subject: "Subject 4",
      receivedAt: "2026-03-10T12:00:00.000Z", mentionsRefund: false, possibleDuplicate: true, candidateIds: ["a", "b"],
    }]);
  });
});

describe("receiptRefs", () => {
  it("maps attached and approved receipts to their transactions", () => {
    const refs = receiptRefs([
      receipt(1), receipt(2, { status: "approved" }), receipt(3, { status: "attached", transactionId: "t1" }),
      receipt(4, { status: "rejected" }),
    ]);
    expect([...refs]).toEqual([
      [`email-expense-${id(2)}`, { id: id(2), merchant: "Shop 2", date: "2026-03-10", subject: "Subject 2" }],
      ["t1", { id: id(3), merchant: "Shop 3", date: "2026-03-10", subject: "Subject 3" }],
    ]);
  });
});
