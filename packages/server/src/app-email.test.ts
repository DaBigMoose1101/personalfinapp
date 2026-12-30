import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAppEmail, newestTransactionDate } from "./app-email.ts";
import { generateSampleData, writeSampleData } from "./sample.ts";
import { dataSetDir } from "./storage.ts";

let base: string;
beforeEach(async () => { base = await mkdtemp(join(tmpdir(), "finapp-app-email-")); });
afterEach(async () => { await rm(base, { recursive: true, force: true }); });

describe("newestTransactionDate", () => {
  it("is the newest stored date, or null", async () => {
    await expect(newestTransactionDate(join(base, "none"))).resolves.toBeNull();
    await writeSampleData(base, "2026-06-15");
    const newest = generateSampleData("2026-06-15").transactions.map((t) => t.date).sort().at(-1);
    await expect(newestTransactionDate(dataSetDir(base, "sample"))).resolves.toBe(newest);
  });
});

describe("createAppEmail", () => {
  const config = () => join(base, "home", ".config", "personalfinapp");
  it("uses made-up mail in sample mode, reading no inbox file (AC11)", async () => {
    await writeSampleData(base, "2026-06-15");
    await mkdir(config(), { recursive: true });
    await writeFile(join(config(), "email-inboxes.sandbox.json"), "damaged MARK", { mode: 0o600 });
    const email = await createAppEmail(base, join(base, "home"), "sample");
    expect(email.state()).toMatchObject({ sample: true, setup: null, inboxes: [{ name: "Gmail", address: "receipts@example.com" }] });
    const inboxId = email.state().inboxes[0]!.id;
    const page = await email.search({ inboxId, limit: 1, offset: 0 });
    const newest = generateSampleData("2026-06-15").transactions.map((t) => t.date).sort().at(-1)!;
    expect(page.total).toBe(10);
    expect(Date.parse(newest) - Date.parse(page.messages[0]!.receivedAt.slice(0, 10))).toBe(86_400_000);
    await expect(email.read({ inboxId, messageId: page.messages[0]!.messageId })).resolves.toMatchObject({ subject: "Your trip receipt" });
    await email.close();
  });
  it.each(["sandbox", "production"] as const)("reads the %s inbox file", async (set) => {
    await mkdir(config(), { recursive: true });
    const inbox = { id: "00000000-0000-4000-8000-000000000009", provider: "yahoo", address: `${set}@example.com`, password: "p" };
    await writeFile(join(config(), `email-inboxes.${set}.json`), JSON.stringify([inbox]), { mode: 0o600 });
    const email = await createAppEmail(base, join(base, "home"), set);
    expect(email.state()).toMatchObject({ sample: false, inboxes: [{ address: `${set}@example.com`, status: "unchecked" }] });
    expect(await readdir(config())).toEqual([`email-inboxes.${set}.json`]);
    await email.close();
  });
});
