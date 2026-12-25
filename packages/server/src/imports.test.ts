// Spec 017, AC8 and AC9: saving and removing imports.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SaveImportInput } from "@finapp/shared/agent-inputs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyBankUpdate } from "./bank-sync.ts";
import { removeImport, saveImport } from "./imports.ts";
import { ChangeError } from "./labeling.ts";
import { readOverview } from "./overview.ts";
import { currentRevision } from "./queue.ts";
import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, readDataFile, readTransactions, RULES_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const ACCOUNT = `import-account-${ID}`;
const plaid = { id: "plaid-1", name: "Checking", institution: "Test Bank", type: "checking" as const, balanceCents: 500, creditLimitCents: null };
const bankTx = { id: "t1", accountId: "plaid-1", date: "2026-01-02", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null };

const fresh = (importId = ID, balanceCents = 1234): SaveImportInput => ({
  importId,
  account: { kind: "new", name: "Card", institution: "Credit Union", type: "credit", balanceCents },
  rows: [
    { date: "2026-02-03", description: "Coffee Cart", amountCents: -450 },
    { date: "2026-01-20", description: "", amountCents: 2000 },
  ],
});
const into = (importId: string, id: string, balanceCents: number | null): SaveImportInput => ({
  importId, account: { kind: "existing", id, balanceCents }, rows: [{ date: "2026-02-10", description: "More", amountCents: -1 }],
});

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-imports-"));
  await writeDataFile(dir, ACCOUNTS_FILE, [plaid]);
  await writeTransactions(dir, "2026-01", [bankTx]);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const accounts = () => readDataFile(dir, ACCOUNTS_FILE);
const ids = async (month: string) => (await readTransactions(dir, month)).map((t) => t.id);
async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}
async function refused(promise: Promise<unknown>, status: number, message: string) {
  const before = await snapshot();
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect([(error as ChangeError).status, (error as ChangeError).message]).toEqual([status, message]);
  expect(await snapshot()).toEqual(before);
}

describe("saveImport", () => {
  it("creates the account and the transactions", async () => {
    const input = fresh();
    const copy = structuredClone(input);
    const was = currentRevision();
    await saveImport(dir, input);
    expect(currentRevision()).toBe(was + 1);
    expect(input).toEqual(copy);
    expect(await accounts()).toEqual([plaid, { id: ACCOUNT, name: "Card", institution: "Credit Union", type: "credit", balanceCents: 1234, creditLimitCents: null }]);
    expect(await readTransactions(dir, "2026-02")).toEqual([
      { id: `import-${ID}-0`, accountId: ACCOUNT, date: "2026-02-03", amountCents: -450, description: "Coffee Cart", merchant: "Coffee Cart", pending: false, pendingTransactionId: null },
    ]);
    expect(await readTransactions(dir, "2026-01")).toEqual([
      bankTx,
      { id: `import-${ID}-1`, accountId: ACCOUNT, date: "2026-01-20", amountCents: 2000, description: "", merchant: null, pending: false, pendingTransactionId: null },
    ]);
  });

  it("never doubles when saved again, and replaces the earlier rows", async () => {
    await saveImport(dir, fresh());
    await saveImport(dir, fresh());
    expect(await accounts()).toHaveLength(2);
    expect(await ids("2026-02")).toEqual([`import-${ID}-0`]);
    expect(await ids("2026-01")).toEqual(["t1", `import-${ID}-1`]);
    await saveImport(dir, { ...fresh(), rows: [{ date: "2026-03-01", description: "Only", amountCents: -5 }] });
    expect(await ids("2026-01")).toEqual(["t1"]);
    expect(await ids("2026-02")).toEqual([]);
    expect(await ids("2026-03")).toEqual([`import-${ID}-0`]);
  });

  it("adds to an imported account, replacing or keeping the balance", async () => {
    await saveImport(dir, fresh());
    await saveImport(dir, into(OTHER, ACCOUNT, null));
    expect((await accounts())[1]!.balanceCents).toBe(1234);
    await saveImport(dir, into(OTHER, ACCOUNT, -999));
    expect((await accounts())[1]!.balanceCents).toBe(-999);
    expect(await ids("2026-02")).toEqual([`import-${ID}-0`, `import-${OTHER}-0`]);
  });

  it("lets an existing rule label imported rows", async () => {
    await writeDataFile(dir, RULES_FILE, { "Coffee Cart": "dining" });
    await saveImport(dir, fresh());
    const overview = await readOverview(dir);
    expect(overview.transactions.find((t) => t.id === `import-${ID}-0`)!.category).toBe("dining");
  });

  it("refuses an account that no import made, or that is missing", async () => {
    const message = "That account wasn't created by an import.";
    await refused(saveImport(dir, into(ID, "plaid-1", 5)), 404, message);
    await refused(saveImport(dir, into(ID, ACCOUNT, 5)), 404, message);
  });

  it.each(["accounts.json", "labels.json", "rules.json", "transactions/2026-01.jsonl"])("changes nothing when %s is damaged", async (name) => {
    await writeFile(join(dir, name), "{nope\n");
    const before = await snapshot();
    await expect(saveImport(dir, fresh())).rejects.toBeInstanceOf(DataFileError);
    expect(await snapshot()).toEqual(before);
  });

  it("survives a bank sync", async () => {
    await saveImport(dir, fresh());
    const account = (await accounts())[1];
    const imported = (await readTransactions(dir, "2026-02"))[0];
    await applyBankUpdate(dir, "item-1", {
      accounts: [{ ...plaid, balanceCents: 900 }], liabilities: [], upserts: [{ ...bankTx, id: "t2", date: "2026-02-05" }],
      removed: ["t1"], moves: {}, cursor: "c1", skippedAccounts: 0, historyComplete: true,
    }, new Date("2026-02-06T00:00:00Z"));
    expect((await accounts()).find((a) => a.id === ACCOUNT)).toEqual(account);
    expect((await readTransactions(dir, "2026-02")).find((t) => t.id === imported!.id)).toEqual(imported);
  });
});

describe("removeImport", () => {
  it("removes the transactions, their labels and the emptied account only", async () => {
    await saveImport(dir, fresh());
    await writeDataFile(dir, LABELS_FILE, {
      t1: { category: "fees", setBy: "user" },
      [`import-${ID}-0`]: { category: "dining", setBy: "user" },
    });
    await removeImport(dir, ID);
    expect(await accounts()).toEqual([plaid]);
    expect(await ids("2026-01")).toEqual(["t1"]);
    expect(await ids("2026-02")).toEqual([]);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({ t1: { category: "fees", setBy: "user" } });
  });

  it("keeps an account that another import still uses", async () => {
    await saveImport(dir, fresh());
    await saveImport(dir, into(OTHER, ACCOUNT, null));
    await removeImport(dir, ID);
    expect(await accounts()).toHaveLength(2);
    expect(await ids("2026-02")).toEqual([`import-${OTHER}-0`]);
    await removeImport(dir, OTHER);
    expect(await accounts()).toEqual([plaid]);
  });

  it("leaves another empty imported account alone", async () => {
    const orphan = { id: "import-account-orphan", name: "Old", institution: "Bank", type: "savings" as const, balanceCents: 7, creditLimitCents: null };
    await writeDataFile(dir, ACCOUNTS_FILE, [plaid, orphan]);
    await saveImport(dir, fresh());
    await removeImport(dir, ID);
    expect(await accounts()).toEqual([plaid, orphan]);
  });

  it("refuses an unknown import", async () => {
    await refused(removeImport(dir, ID), 404, "That import no longer exists.");
    await saveImport(dir, fresh());
    await removeImport(dir, ID);
    await refused(removeImport(dir, ID), 404, "That import no longer exists.");
  });

  it("changes nothing when a file is damaged", async () => {
    await saveImport(dir, fresh());
    await writeFile(join(dir, "labels.json"), "{nope\n");
    const before = await snapshot();
    await expect(removeImport(dir, ID)).rejects.toBeInstanceOf(DataFileError);
    expect(await snapshot()).toEqual(before);
  });
});
