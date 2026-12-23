import { describe, expect, it } from "vitest";
import {
  accountSchema,
  accountsSchema,
  CATEGORIES,
  labelSchema,
  labelsSchema,
  liabilitiesSchema,
  liabilitySchema,
  rulesSchema,
  transactionSchema,
} from "./schemas.ts";

const account = {
  id: "a1",
  name: "Checking",
  institution: "Test Bank",
  type: "checking",
  balanceCents: -5,
  creditLimitCents: null,
};
const liability = {
  accountId: "a1",
  aprPercent: 22.99,
  minimumPaymentCents: 0,
  nextPaymentDueDate: "2026-02-28",
};
const transaction = {
  id: "t1",
  accountId: "a1",
  date: "2024-02-29",
  amountCents: -100,
  description: "",
  merchant: null,
  pending: false,
  pendingTransactionId: null,
};
const label = { category: "dining", setBy: "user" };

const valid = [
  ["account", accountSchema, account],
  ["liability", liabilitySchema, liability],
  ["transaction", transactionSchema, transaction],
  ["label", labelSchema, label],
] as const;

describe("schemas", () => {
  it.each(valid)("%s: accepts a valid example", (_name, schema, value) => {
    expect(schema.parse(value)).toEqual(value);
  });

  it.each(valid)("%s: rejects unknown keys and each missing field", (_name, schema, value) => {
    expect(schema.safeParse({ ...value, extra: 1 }).success).toBe(false);
    for (const key of Object.keys(value)) {
      const copy: Record<string, unknown> = { ...value };
      delete copy[key];
      expect(schema.safeParse(copy).success, key).toBe(false);
    }
  });

  it.each([1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, "1"])("rejects %s as cents", (bad) => {
    expect(accountSchema.safeParse({ ...account, balanceCents: bad }).success).toBe(false);
    expect(accountSchema.safeParse({ ...account, creditLimitCents: bad }).success).toBe(false);
    expect(liabilitySchema.safeParse({ ...liability, minimumPaymentCents: bad }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...transaction, amountCents: bad }).success).toBe(false);
  });

  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "2026-1-1", "2026-01-01T00:00:00Z", ""])(
    "rejects the date %j",
    (bad) => {
      expect(transactionSchema.safeParse({ ...transaction, date: bad }).success).toBe(false);
      expect(liabilitySchema.safeParse({ ...liability, nextPaymentDueDate: bad }).success).toBe(false);
    },
  );

  it("rejects empty strings and negative limits, payments and APR", () => {
    for (const key of ["id", "name", "institution"]) {
      expect(accountSchema.safeParse({ ...account, [key]: "" }).success).toBe(false);
    }
    expect(transactionSchema.safeParse({ ...transaction, merchant: "" }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...transaction, pendingTransactionId: "" }).success).toBe(false);
    expect(accountSchema.safeParse({ ...account, creditLimitCents: -1 }).success).toBe(false);
    expect(liabilitySchema.safeParse({ ...liability, minimumPaymentCents: -1 }).success).toBe(false);
    expect(liabilitySchema.safeParse({ ...liability, aprPercent: -0.1 }).success).toBe(false);
  });

  it("rejects unknown categories", () => {
    expect(CATEGORIES).toHaveLength(18);
    expect(labelSchema.safeParse({ ...label, category: "Unlabeled" }).success).toBe(false);
    expect(labelSchema.safeParse({ ...label, setBy: "bank" }).success).toBe(false);
    expect(rulesSchema.safeParse({ Shop: " pets " }).success).toBe(false);
    expect(rulesSchema.safeParse({ Shop: "dining" }).success).toBe(true);
    expect(rulesSchema.safeParse({ "": "dining" }).success).toBe(false);
    expect(labelsSchema.safeParse({ t1: label }).success).toBe(true);
    expect(labelsSchema.safeParse({ "": label }).success).toBe(false);
  });

  it("rejects duplicate account ids and liability accountIds", () => {
    expect(accountsSchema.safeParse([account, { ...account, id: "a2" }]).success).toBe(true);
    expect(accountsSchema.safeParse([account, account]).success).toBe(false);
    expect(liabilitiesSchema.safeParse([liability, { ...liability, accountId: "a2" }]).success).toBe(true);
    expect(liabilitiesSchema.safeParse([liability, liability]).success).toBe(false);
  });
});
