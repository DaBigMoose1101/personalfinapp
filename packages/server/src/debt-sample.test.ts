// AC6 and AC10: the comparison on the sample set.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { debtPayoff } from "@finapp/shared/debt-payoff";
import { afterEach, describe, expect, it } from "vitest";
import { generateSampleData, writeSampleData } from "./sample.ts";
import { DEBT_INPUTS_FILE, dataSetDir, readDataFile } from "./storage.ts";

const data = generateSampleData("2026-12-22");
const run = (extraCents: number, terms: { accountId: string; aprPercent: number; minimumPaymentCents: number }[] = []) =>
  debtPayoff(data.accounts, data.transactions, data.liabilities, { extraCents, terms });

describe("the sample set", () => {
  it("leaves out the auto loan until its terms are entered", () => {
    const result = run(0);
    expect(result.debts.map((d) => d.accountId)).toEqual(["sample-card", "sample-student-loan", "sample-auto-loan"]);
    for (const plan of [result.highestRate, result.smallestBalance]) {
      expect(plan!.debts.map((d) => d.accountId).sort()).toEqual(["sample-card", "sample-student-loan"]);
    }
  });

  it("orders all three, and highest rate first costs less", () => {
    const result = run(20000, [{ accountId: "sample-auto-loan", aprPercent: 6.9, minimumPaymentCents: 32500 }]);
    expect(result.highestRate!.debts.map((d) => d.accountId)).toEqual(["sample-card", "sample-auto-loan", "sample-student-loan"]);
    expect(result.smallestBalance!.debts.map((d) => d.accountId)).toEqual(["sample-student-loan", "sample-card", "sample-auto-loan"]);
    expect(result.highestRate!.interestCents).toBeLessThan(result.smallestBalance!.interestCents);
  });
});

describe("writeSampleData", () => {
  let dataDir: string | undefined;
  afterEach(async () => {
    if (dataDir) await rm(dataDir, { recursive: true, force: true });
  });

  it("resets the saved debt inputs, even damaged ones", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "finapp-debt-sample-"));
    await writeSampleData(dataDir, "2026-12-22");
    const dir = dataSetDir(dataDir, "sample");
    await writeFile(join(dir, "debt-inputs.json"), "damaged");
    await writeSampleData(dataDir, "2026-12-22");
    expect(await readDataFile(dir, DEBT_INPUTS_FILE)).toEqual({ extraCents: 0, terms: [] });
  });
});
