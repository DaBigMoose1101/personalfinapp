import { describe, expect, it } from "vitest";
import { labelTransactionsInput, lookupMerchantInput, proposalIdInput, proposeRuleInput, removeRuleInput, setLabelInput } from "./agent-inputs.ts";
import { CATEGORIES } from "./categories.ts";
import { categorySchema, ruleProposalSchema } from "./schemas.ts";

const label = (transactionId: string) => ({ transactionId, category: "dining" });
const items = (n: number) => Array.from({ length: n }, (_, i) => label(`t${i}`));

// These check schemas and constants, which the skeleton already holds.
describe("change inputs", () => {
  it("takes 1 to 100 labels with different ids", () => {
    for (const n of [1, 100]) expect(labelTransactionsInput.safeParse({ labels: items(n) }).success).toBe(true);
    for (const n of [0, 101]) expect(labelTransactionsInput.safeParse({ labels: items(n) }).success).toBe(false);
    const repeated = labelTransactionsInput.safeParse({ labels: [label("a"), label("a")] });
    expect(repeated.error?.issues[0]?.path).toEqual(["labels"]);
  });

  it("refuses __proto__, long text, extra keys and bad ids", () => {
    expect(setLabelInput.safeParse(label("__proto__")).success).toBe(false);
    expect(setLabelInput.safeParse(label("x".repeat(201))).success).toBe(false);
    expect(setLabelInput.safeParse({ ...label("a"), more: 1 }).success).toBe(false);
    expect(proposeRuleInput.safeParse({ merchant: "__proto__", category: "fees" }).success).toBe(false);
    expect(proposeRuleInput.safeParse({ merchant: "x".repeat(241), category: "fees" }).success).toBe(false);
    expect(removeRuleInput.safeParse({ merchant: "" }).success).toBe(false);
    expect(proposalIdInput.safeParse({ id: "../rules" }).success).toBe(false);
  });

  it("keeps one list of categories and a strict proposal", () => {
    expect(categorySchema.options).toEqual([...CATEGORIES]);
    const proposal = { kind: "rule", merchant: "Shop", category: "fees" };
    expect(ruleProposalSchema.safeParse(proposal).success).toBe(true);
    expect(ruleProposalSchema.safeParse({ ...proposal, kind: "budget" }).success).toBe(false);
    expect(ruleProposalSchema.safeParse({ ...proposal, extra: 1 }).success).toBe(false);
  });
});

describe("lookup input", () => {
  it("takes one merchant and nothing else", () => {
    expect(lookupMerchantInput.safeParse({ merchant: "Shop" }).success).toBe(true);
    for (const bad of [{ merchant: "" }, { merchant: "__proto__" }, { merchant: "x".repeat(241) }, { merchant: "a", amount: 1 }]) {
      expect(lookupMerchantInput.safeParse(bad).success).toBe(false);
    }
  });
});
