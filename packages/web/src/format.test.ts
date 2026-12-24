import type { Account } from "@finapp/shared/schemas";
import { afterEach, describe, expect, it } from "vitest";
import { categoryLabel, formatBalance, formatDateTime, formatDay, formatMonth } from "./format.ts";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe("formatDay and formatMonth", () => {
  it.each(["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"])("give the same day and month in %s", (tz) => {
    process.env.TZ = tz;
    expect(formatDay("2026-12-22")).toBe("Dec 22, 2026");
    expect(formatDay("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatMonth("2026-12")).toBe("December 2026");
    expect(formatMonth("2026-01")).toBe("January 2026");
  });
});

describe("categoryLabel", () => {
  it.each([
    ["card_payment", "Card payment"],
    ["loan_payment", "Loan payment"],
    ["dining", "Dining"],
    ["other", "Other"],
    [null, "Unlabeled"],
  ] as const)("names %s %s", (category, text) => {
    expect(categoryLabel(category)).toBe(text);
  });
});

describe("formatBalance", () => {
  const account = (type: Account["type"], balanceCents: number): Account => ({
    id: "a", name: "A", institution: "B", type, balanceCents, creditLimitCents: null,
  });

  it.each([
    ["credit", -300000, "$3,000.00 owed"],
    ["loan", -5, "$0.05 owed"],
    ["credit", 1000, "$10.00"],
    ["credit", 0, "$0.00"],
    ["loan", -0, "$0.00"],
    ["checking", -2500, "-$25.00"],
    ["savings", 600000, "$6,000.00"],
  ] as const)("shows a %s balance of %d as %s", (type, cents, text) => {
    expect(formatBalance(account(type, cents))).toBe(text);
  });
});

describe("categoryLabel with the user's own categories", () => {
  it("shows their names unchanged", () => {
    for (const name of ["kids", "my_stuff", "constructor"]) expect(categoryLabel(name)).toBe(name);
  });
});

describe("formatDateTime", () => {
  it.each(["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"])("shows local time in the dashboard's style in %s", (tz) => {
    process.env.TZ = tz;
    expect(formatDateTime(new Date(2026, 11, 23, 15, 4, 5).toISOString())).toMatch(/^Dec 23, 2026, 3:04\sPM$/);
    expect(formatDateTime(new Date(2026, 0, 1, 0, 0).toISOString())).toMatch(/^Jan 1, 2026, 12:00\sAM$/);
  });
});
