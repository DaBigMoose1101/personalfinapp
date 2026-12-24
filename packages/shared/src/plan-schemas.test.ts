import { describe, expect, it } from "vitest";
import {
  approveBudgetInput, approveGoalInput, proposeBudgetInput, proposeGoalInput, removeBudgetInput, removeGoalInput,
} from "./agent-inputs.ts";
import { MAX_PLAN_CENTS } from "./money.ts";
import { budgetsSchema, goalsSchema, proposalSchema } from "./schemas.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const REFUSED = ["income", "transfer", "card_payment", "loan_payment"];
const goal = { targetCents: 500000, targetDate: null };

describe("plan files", () => {
  it("take each limit and nothing beyond", () => {
    for (const cents of [1, MAX_PLAN_CENTS]) {
      expect(budgetsSchema.safeParse({ dining: cents, Kids: cents }).success).toBe(true);
      expect(goalsSchema.safeParse({ Trip: { targetCents: cents, targetDate: "2027-06-01" } }).success).toBe(true);
    }
    for (const cents of [0, -1, 1.5, MAX_PLAN_CENTS + 1, "100"]) {
      expect(budgetsSchema.safeParse({ dining: cents }).success).toBe(false);
      expect(goalsSchema.safeParse({ Trip: { ...goal, targetCents: cents } }).success).toBe(false);
    }
  });

  it("refuse the four categories, bad names, bad dates and unknown keys", () => {
    for (const category of [...REFUSED, " x "]) expect(budgetsSchema.safeParse({ [category]: 1 }).success).toBe(false);
    for (const name of ["", "x".repeat(61), " Trip", "Trip\n", "card 1234567890"]) {
      expect(goalsSchema.safeParse({ [name]: goal }).success).toBe(false);
    }
    expect(goalsSchema.safeParse({ ["x".repeat(60)]: goal }).success).toBe(true);
    expect(goalsSchema.safeParse({ Trip: { ...goal, targetDate: "2027-02-30" } }).success).toBe(false);
    expect(goalsSchema.safeParse({ Trip: { ...goal, extra: 1 } }).success).toBe(false);
  });
});

describe("proposalSchema", () => {
  const rule = { kind: "rule", merchant: "Shop", category: "income" };
  const budget = { kind: "budget", category: "dining", limitCents: 45000 };
  const goalProposal = { kind: "goal", name: "Trip", ...goal };

  it("takes all three kinds, strictly", () => {
    for (const value of [rule, budget, goalProposal]) {
      expect(proposalSchema.parse(value)).toEqual(value);
      expect(proposalSchema.safeParse({ ...value, extra: 1 }).success).toBe(false);
    }
    for (const value of [
      { ...budget, kind: "other" }, { ...budget, category: "income" }, { ...budget, limitCents: 0 },
      { ...goalProposal, name: "__proto__" }, { ...goalProposal, targetCents: MAX_PLAN_CENTS + 1 },
    ]) {
      expect(proposalSchema.safeParse(value).success).toBe(false);
    }
  });
});

describe("plan inputs", () => {
  const cases = [
    [proposeBudgetInput, { category: "dining", monthlyLimit: "$450" }],
    [proposeGoalInput, { name: "Trip", targetAmount: "5,000.00" }],
    [approveBudgetInput, { id: ID, monthlyLimit: "450.00" }],
    [approveGoalInput, { id: ID, targetAmount: "1", targetDate: null }],
    [removeBudgetInput, { category: "Kids" }],
    [removeGoalInput, { name: "Trip" }],
  ] as const;

  it.each(cases)("accept a good input unchanged and refuse unknown keys", (schema, value) => {
    expect(schema.parse(value)).toEqual(value);
    expect(schema.safeParse({ ...value, extra: 1 }).success).toBe(false);
  });

  it("refuse bad amounts, long text, the four categories and a missing goal date", () => {
    for (const monthlyLimit of ["0", "-1", "1.234", 450, "0".repeat(20) + "1"]) {
      expect(proposeBudgetInput.safeParse({ category: "dining", monthlyLimit }).success).toBe(false);
    }
    for (const category of REFUSED) {
      expect(proposeBudgetInput.safeParse({ category, monthlyLimit: "1" }).success).toBe(false);
      expect(removeBudgetInput.safeParse({ category }).success).toBe(false);
    }
    expect(approveGoalInput.safeParse({ id: ID, targetAmount: "1" }).success).toBe(false);
    expect(approveBudgetInput.safeParse({ id: "../rules", monthlyLimit: "1" }).success).toBe(false);
  });
});
