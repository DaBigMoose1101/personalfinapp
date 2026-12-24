import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RuleProposal } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataFileError, deleteProposal, listProposalIds, listProposals, listRuleProposals, writeProposal } from "./storage.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "abcdefab-2222-4222-8222-222222222222";
const RULE: RuleProposal = { kind: "rule", merchant: "Shop", category: "shopping" };
const BAD_IDS = ["../rules", "..", "", A.toUpperCase().replace("1", "A"), `${A}\n`, `${A}/x`, `../${A}`];

let base: string;
let dir: string;
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-proposals-"));
  dir = join(base, "sample");
});
afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

const files = async () => (await readdir(base, { recursive: true })).sort();

describe("rule proposal files", () => {
  it("writes, lists by id and deletes", async () => {
    await writeProposal(dir, B, { ...RULE, merchant: "Two" });
    await writeProposal(dir, A, RULE);
    expect(await listProposalIds(dir)).toEqual([A, B]);
    expect(await listRuleProposals(dir)).toEqual([
      { id: A, proposal: RULE },
      { id: B, proposal: { ...RULE, merchant: "Two" } },
    ]);
    await deleteProposal(dir, A);
    await deleteProposal(dir, A);
    expect(await listProposalIds(dir)).toEqual([B]);
  });

  it("gives [] for a missing directory and creates nothing", async () => {
    expect(await listProposalIds(dir)).toEqual([]);
    expect(await listRuleProposals(dir)).toEqual([]);
    expect(await files()).toEqual([]);
  });

  it("ignores other names and directories", async () => {
    const folder = join(dir, "proposals");
    await mkdir(join(folder, `${B}.json`), { recursive: true });
    for (const name of ["notes.json", `${A}.txt`, `${A}.json.tmp`, "ABCDEFAB-2222-4222-8222-222222222222.json"]) {
      await writeFile(join(folder, name), "junk");
    }
    expect(await listProposalIds(dir)).toEqual([]);
    expect(await listRuleProposals(dir)).toEqual([]);
  });

  it.each(["not json", '{"kind":"rule","merchant":"SECRETMARKER","category":" nope "}'])("rejects a damaged file: %s", async (text) => {
    await mkdir(join(dir, "proposals"), { recursive: true });
    await writeFile(join(dir, "proposals", `${A}.json`), text);
    expect(await listProposalIds(dir)).toEqual([A]);
    const error = await listRuleProposals(dir).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(DataFileError);
    expect(String(error)).not.toContain("SECRETMARKER");
  });

  it.each(BAD_IDS)("refuses the id %j and touches nothing", async (id) => {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "rules.json"), "{}");
    await expect(writeProposal(dir, id, RULE)).rejects.toThrow(new RangeError("Bad proposal id"));
    await expect(deleteProposal(dir, id)).rejects.toThrow(new RangeError("Bad proposal id"));
    expect(await files()).toEqual(["sample", "sample/rules.json"]);
  });
});

describe("proposals of every kind", () => {
  const BUDGET = { kind: "budget", category: "dining", limitCents: 45000 } as const;
  const GOAL = { kind: "goal", name: "Trip", targetCents: 100, targetDate: null } as const;
  const C = "cccccccc-3333-4333-8333-333333333333";

  it("lists all kinds by id, and only the rules as rules", async () => {
    await writeProposal(dir, C, GOAL);
    await writeProposal(dir, B, RULE);
    await writeProposal(dir, A, BUDGET);
    expect(await listProposals(dir)).toEqual([
      { id: A, proposal: BUDGET },
      { id: B, proposal: RULE },
      { id: C, proposal: GOAL },
    ]);
    expect(await listRuleProposals(dir)).toEqual([{ id: B, proposal: RULE }]);
  });

  it("refuses to write an invalid one", async () => {
    await expect(writeProposal(dir, A, { ...BUDGET, category: "income" })).rejects.toThrow(DataFileError);
    expect(await files()).toEqual([]);
    expect(await listProposals(dir)).toEqual([]);
  });
});
