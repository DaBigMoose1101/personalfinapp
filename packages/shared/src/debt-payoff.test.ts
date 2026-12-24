// AC2, AC3, AC4: the payoff comparison.
import { describe, expect, it } from "vitest";
import { debtPayoff, listDebts, orderDebts, payoffMonth, simulatePlan, type KnownDebt } from "./debt-payoff.ts";
import type { Account, DebtInputs, Liability, Transaction } from "./schemas.ts";

const account = (id: string, type: Account["type"], balanceCents: number, name = id): Account => ({
  id, name, institution: "Bank", type, balanceCents, creditLimitCents: null,
});
const lender = (accountId: string, aprPercent: number | null, minimumPaymentCents: number | null): Liability => ({
  accountId, aprPercent, minimumPaymentCents, nextPaymentDueDate: null,
});
const tx = (id: string, date: string): Transaction => ({
  id, accountId: "card", date, amountCents: -1, description: "x", merchant: null, pending: false, pendingTransactionId: null,
});
const inputs = (extraCents = 0, terms: DebtInputs["terms"] = []): DebtInputs => ({ extraCents, terms });
const known = (accountId: string, owedCents: number, aprPercent: number, minimumCents = 0): KnownDebt => ({
  accountId, name: accountId, owedCents, aprPercent, minimumCents, lenderApr: true, lenderMinimum: true,
});

const ASSUMPTIONS = [
  "Assumes no new purchases or fees on these accounts, including cards you pay in full each month.",
  "Assumes rates and minimum payments stay as they are now. Card minimums usually fall as the balance does.",
  "Adds interest once a month, before that month's payment, starting the month after your newest transaction.",
  "When a debt is paid off, its payment moves to the next debt in the order.",
  "Doesn't check that your income covers the payments.",
];

const ACCOUNTS = [account("card", "credit", -100000, "Card"), account("loan", "loan", -50000, "Loan")];
const LIABILITIES = [lender("card", 12, 10000), lender("loan", 0, 10000)];
const TXS = [tx("a", "2026-11-30"), tx("b", "2026-12-22"), tx("c", "2026-12-01")];

describe("listDebts", () => {
  it("takes only card and loan accounts that owe money, in account order, with cleaned names", () => {
    const debts = listDebts(
      [
        account("chk", "checking", -5), account("sav", "savings", -5), account("paid", "credit", 0),
        account("over", "loan", 200), account("l", "loan", -300, "Auto\u202e  Loan"), account("c", "credit", -100),
      ],
      [],
      inputs(),
    );
    expect(debts.map((d) => [d.accountId, d.owedCents])).toEqual([["l", 300], ["c", 100]]);
    expect(debts[0]!.name).not.toContain("\u202e");
    expect(debts[1]).toEqual({ accountId: "c", name: "c", owedCents: 100, aprPercent: null, minimumCents: null, lenderApr: false, lenderMinimum: false });
  });

  it("prefers the lender's value, including 0, and falls back to the user's for each term", () => {
    const accounts = [account("a", "credit", -100), account("b", "credit", -100), account("c", "credit", -100)];
    const debts = listDebts(
      accounts,
      [lender("a", 0, 0), lender("b", null, 500), lender("other", 9, 9)],
      inputs(0, [
        { accountId: "a", aprPercent: 20, minimumPaymentCents: 100 },
        { accountId: "b", aprPercent: 7, minimumPaymentCents: 100 },
        { accountId: "c", aprPercent: 0, minimumPaymentCents: null },
        { accountId: "gone", aprPercent: 1, minimumPaymentCents: 1 },
      ]),
    );
    expect(debts.map((d) => [d.aprPercent, d.minimumCents, d.lenderApr, d.lenderMinimum])).toEqual([
      [0, 0, true, true],
      [7, 500, false, true],
      [0, null, false, false],
    ]);
  });
});

describe("orderDebts", () => {
  const debts = [known("b", 500, 10), known("a", 500, 10), known("C", 500, 10), known("d", 100, 10), known("e", 900, 20), known("f", 500, 30)];
  const ids = (list: KnownDebt[]) => list.map((d) => d.accountId);

  it("orders by rate descending, then owed ascending, then id", () => {
    expect(ids(orderDebts(debts, "highestRate"))).toEqual(["f", "e", "d", "C", "a", "b"]);
  });

  it("orders by owed ascending, then rate descending, then id", () => {
    expect(ids(orderDebts(debts, "smallestBalance"))).toEqual(["d", "f", "C", "a", "b", "e"]);
  });

  it("leaves its argument as it was", () => {
    orderDebts(debts, "smallestBalance");
    expect(ids(debts)).toEqual(["b", "a", "C", "d", "e", "f"]);
  });
});

describe("payoffMonth", () => {
  it.each([
    ["2026-12-22", 6, "2027-06"], ["2026-01-31", 1, "2026-02"], ["2026-11-05", 1, "2026-12"],
    ["2026-11-05", 2, "2027-01"], ["2026-12-01", 12, "2027-12"], ["2026-03-15", 600, "2076-03"],
  ])("%s plus %i is %s", (asOf, months, expected) => {
    expect(payoffMonth(asOf, months)).toBe(expected);
  });

  it("is null without a date", () => {
    expect(payoffMonth(null, 6)).toBeNull();
  });
});

describe("simulatePlan", () => {
  it("is null for no debts", () => {
    expect(simulatePlan([], 100, null)).toBeNull();
  });

  it("rounds interest to the nearest cent, half up", () => {
    // 50 cents at 12% is half a cent of interest.
    expect(simulatePlan([known("a", 50, 12)], 1000, null)!.interestCents).toBe(1);
    expect(simulatePlan([known("a", 49, 12)], 1000, null)!.interestCents).toBe(0);
  });

  it("pays off in exactly 600 months, but not in 601", () => {
    expect(simulatePlan([known("a", 600, 0, 1)], 1, null)!.months).toBe(600);
    expect(simulatePlan([known("a", 601, 0, 1)], 1, null)).toBeNull();
  });

  it("gives up on a balance above 100,000,000 dollars", () => {
    expect(simulatePlan([known("a", 10_000_000_001, 0)], 20_000_000_000, null)).toBeNull();
    expect(simulatePlan([known("a", 10_000_000_000, 0)], 20_000_000_000, null)!.months).toBe(1);
  });

  it("splits what is left over several debts in one month", () => {
    const plan = simulatePlan([known("a", 100, 0, 10), known("b", 100, 0, 10), known("c", 100, 0, 10)], 250, "2026-01-01")!;
    expect(plan.debts.map((d) => d.months)).toEqual([1, 1, 2]);
    expect(plan).toMatchObject({ months: 2, firstPaidMonths: 1, paidCents: 300, interestCents: 0, payoffMonth: "2026-03" });
  });
});

describe("debtPayoff", () => {
  it("compares the two orders (AC2)", () => {
    const result = debtPayoff(ACCOUNTS, TXS, LIABILITIES, inputs(10000));
    expect(result).toMatchObject({ asOf: "2026-12-22", extraCents: 10000, monthlyCents: 30000, assumptions: ASSUMPTIONS });
    expect(result.debts.map((d) => d.accountId)).toEqual(["card", "loan"]);
    const debts = (plan: typeof result.highestRate) => plan!.debts.map((d) => [d.name, d.months, d.payoffMonth]);
    expect(result.highestRate).toMatchObject({ months: 6, payoffMonth: "2027-06", interestCents: 3112, paidCents: 153112, firstPaidMonths: 5 });
    expect(debts(result.highestRate)).toEqual([["Card", 6, "2027-06"], ["Loan", 5, "2027-05"]]);
    expect(result.highestRate!.debts.map((d) => d.interestCents)).toEqual([3112, 0]);
    expect(result.smallestBalance).toMatchObject({ months: 6, payoffMonth: "2027-06", interestCents: 3727, paidCents: 153727, firstPaidMonths: 3 });
    expect(debts(result.smallestBalance)).toEqual([["Loan", 3, "2027-03"], ["Card", 6, "2027-06"]]);
  });

  it("leaves a debt with a missing term out of both plans and the monthly total", () => {
    const accounts = [...ACCOUNTS, account("auto", "loan", -900)];
    const result = debtPayoff(accounts, TXS, [...LIABILITIES, lender("auto", null, 5000)], inputs(10000));
    expect(result.monthlyCents).toBe(30000);
    expect(result.debts).toHaveLength(3);
    for (const plan of [result.highestRate, result.smallestBalance]) {
      expect(plan!.debts.map((d) => d.accountId).sort()).toEqual(["card", "loan"]);
    }
  });

  it("has no monthly total or plans when nothing is included", () => {
    const result = debtPayoff(ACCOUNTS, TXS, [], inputs(10000));
    expect(result).toMatchObject({ extraCents: 10000, monthlyCents: 0, highestRate: null, smallestBalance: null });
  });

  it("works with no debts and ignores positive and zero balances", () => {
    const result = debtPayoff([account("card", "credit", 0), account("loan", "loan", 5)], [], LIABILITIES, inputs());
    expect(result).toEqual({ asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: ASSUMPTIONS });
  });

  it("gives months but no payoff month without transactions", () => {
    const result = debtPayoff(ACCOUNTS, [], LIABILITIES, inputs(10000));
    expect(result.asOf).toBeNull();
    expect(result.highestRate).toMatchObject({ months: 6, payoffMonth: null });
    expect(result.highestRate!.debts.map((d) => d.payoffMonth)).toEqual([null, null]);
  });

  it("changes none of its inputs", () => {
    const args = [ACCOUNTS, TXS, LIABILITIES, inputs(10000, [{ accountId: "card", aprPercent: 1, minimumPaymentCents: 1 }])] as const;
    const before = JSON.stringify(args);
    debtPayoff(...args);
    expect(JSON.stringify(args)).toBe(before);
  });

  it.each([
    ["interest outgrows the minimum", 24, 2000],
    ["every payment is zero", 0, 0],
    ["an absurd rate", 1e9, 2000],
    ["a rate that overflows", 1e308, 2000],
  ])("gives null plans when %s (AC4)", (_name, apr, minimum) => {
    const result = debtPayoff([account("c", "credit", -100000)], [], [lender("c", apr, minimum)], inputs());
    expect(result.highestRate).toBeNull();
    expect(result.smallestBalance).toBeNull();
    expect(result.monthlyCents).toBe(minimum);
  });
});
