import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RuleProposal } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataFileError, deleteRuleProposal, listProposalIds, listRuleProposals, writeRuleProposal } from "./storage.ts";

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
    await writeRuleProposal(dir, B, { ...RULE, merchant: "Two" });
    await writeRuleProposal(dir, A, RULE);
    expect(await listProposalIds(dir)).toEqual([A, B]);
    expect(await listRuleProposals(dir)).toEqual([
      { id: A, proposal: RULE },
      { id: B, proposal: { ...RULE, merchant: "Two" } },
    ]);
    await deleteRuleProposal(dir, A);
    await deleteRuleProposal(dir, A);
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
    await expect(writeRuleProposal(dir, id, RULE)).rejects.toThrow(new RangeError("Bad proposal id"));
    await expect(deleteRuleProposal(dir, id)).rejects.toThrow(new RangeError("Bad proposal id"));
    expect(await files()).toEqual(["sample", "sample/rules.json"]);
  });
});
