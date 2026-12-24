// AC2 to AC5: the spending limit, with numbers worked out by hand.
import { describe, expect, it } from "vitest";
import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";
import { spendingLimit, type SpendingLimit } from "./spending-limit.ts";

// Paid every two weeks: 2026-02-06 and 2026-02-20 this month, then 2026-03-06.
const PAY = series(["2026-01-09", "2026-01-23", "2026-02-06", "2026-02-20"], 200000, { merchant: "Employer", category: "income" });
/** A monthly item on this day of December, January and February. */
const monthly = (day: string, cents: number | number[], extra: Omit<Spec, "date" | "cents">) =>
  series([`2025-12-${day}`, `2026-01-${day}`, `2026-02-${day}`], cents, extra);
const RENT = monthly("01", -120000, { merchant: "Landlord", category: "housing" });
/** A monthly item whose next date after January is this day of February. */
const coming = (day: string, cents: number | number[], extra: Omit<Spec, "date" | "cents">) =>
  series([`2025-11-${day}`, `2025-12-${day}`, `2026-01-${day}`], cents, extra);
/** A one-off purchase, which also sets asOf when it is the newest. */
const cafe = (date = "2026-02-24", cents = -500): Spec => ({ date, cents, merchant: "Cafe" });
const BASE = [...PAY, ...RENT, cafe()];

/** The limit, after checking that the items make up the totals and the formula holds. */
function limitOf(specs: Spec[], accounts?: Parameters<typeof dataSet>[1]): SpendingLimit {
  const limit = spendingLimit(dataSet(specs, accounts)).limit!;
  expect(limit).not.toBeNull();
  const sum = (kind: string) => limit.items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amountCents, 0);
  expect([sum("income"), sum("bill"), sum("debt"), sum("savings")]).toEqual(
    [limit.incomeCents, limit.billsCents, limit.debtCents, limit.savingsCents]);
  expect(limit.leftCents).toBe(limit.incomeCents - limit.billsCents - limit.debtCents - limit.savingsCents - limit.spentCents);
  for (const value of Object.values(limit)) expect(Object.is(value, -0)).toBe(false);
  return limit;
}
const rows = (limit: SpendingLimit) => limit.items.map((i) => [i.date, i.name, i.kind, i.amountCents, i.expected]);

describe("spendingLimit", () => {
  it("gives no date or limit without transactions", () => {
    expect(spendingLimit(dataSet([]))).toEqual({ asOf: null, limit: null });
  });

  it("gives no limit without recurring income", () => {
    expect(spendingLimit(dataSet([...RENT, cafe()]))).toEqual({ asOf: "2026-02-24", limit: null });
  });

  it("works out the month's limit", () => {
    const result = spendingLimit(dataSet(BASE));
    expect(result.asOf).toBe("2026-02-24");
    const limit = limitOf(BASE);
    expect(Object.keys(limit)[0]).toBe("month");
    expect(limit).toEqual({
      month: "2026-02", daysLeft: 5,
      incomeCents: 400000, billsCents: 120000, debtCents: 0, savingsCents: 0, spentCents: 500,
      leftCents: 279500, perDayCents: 55900, perWeekCents: 279500, shortfallCents: 0,
      items: [
        { date: "2026-02-01", name: "Landlord", kind: "bill", amountCents: 120000, expected: false },
        { date: "2026-02-06", name: "Employer", kind: "income", amountCents: 200000, expected: false },
        { date: "2026-02-20", name: "Employer", kind: "income", amountCents: 200000, expected: false },
      ],
      assumptions: [
        "Counts only recurring income, not gifts, bonuses from others or tax refunds.",
        "Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet.",
        "Counts card purchases on the day they are made, so card payments aren't taken off.",
        "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.",
        "Bills that come less than once a month, such as yearly insurance, count only once they are paid.",
        "Leaves $1,200.00 in bills and loan payments due in the first 7 days of next month to next month's limit.",
        "Doesn't look at your account balances.",
      ],
    });
  });

  it("shows the shortfall and a limit of zero when too much is committed", () => {
    const limit = limitOf([...BASE, { date: "2026-02-22", cents: -300000, merchant: "Dentist" }]);
    expect(limit).toMatchObject({ leftCents: -20500, perDayCents: 0, perWeekCents: 0, shortfallCents: 20500 });
  });

  it("gives zero and no shortfall when exactly nothing is left", () => {
    const limit = limitOf([...BASE, { date: "2026-02-22", cents: -279500, merchant: "Dentist" }]);
    expect(limit).toMatchObject({ leftCents: 0, perDayCents: 0, perWeekCents: 0, shortfallCents: 0 });
  });

  it.each([
    ["2026-02-28", "2026-02", 1, 399499, 399499],
    ["2026-02-23", "2026-02", 6, 66583, 399498],
    ["2026-02-22", "2026-02", 7, 57071, 399497],
    // Late payday: it is expected the day after asOf, then on schedule on 2026-03-20.
    ["2026-03-08", "2026-03", 24, 16645, 116515],
  ])("rounds down, with asOf %s", (asOf, month, daysLeft, perDayCents, perWeekCents) => {
    expect(limitOf([...PAY, cafe(asOf, -501)])).toMatchObject({
      month, daysLeft, incomeCents: 400000, spentCents: 501, leftCents: 399499, perDayCents, perWeekCents,
    });
  });

  it("uses a paid bill's actual amount and a coming one's usual amount", () => {
    const limit = limitOf([
      ...BASE,
      ...monthly("22", [-4000, -4000, -4100], { merchant: "Gym" }),
      ...coming("27", [-5000, -5000, -5100], { merchant: "Power", category: "utilities" }),
    ]);
    expect(rows(limit).filter((r) => r[1] === "Gym" || r[1] === "Power")).toEqual([
      ["2026-02-22", "Gym", "bill", 4100, false],
      ["2026-02-27", "Power", "bill", 5000, true],
    ]);
    expect(limit.spentCents).toBe(500);
  });

  it("counts a bill due on the last day of the month and not one due on the next 1st", () => {
    const limit = limitOf([...BASE, ...coming("28", -2000, { merchant: "Last day" })]);
    expect(limit.billsCents).toBe(122000);
    expect(rows(limit)).toContainEqual(["2026-02-28", "Last day", "bill", 2000, true]);
    expect(limit.items.map((i) => i.date)).not.toContain("2026-03-01");
  });

  it("counts spending on the 1st and not on the last day of the month before", () => {
    const limit = limitOf([...BASE,
      { date: "2026-02-01", cents: -3333, merchant: "Grocer" },
      { date: "2026-01-31", cents: -7000, merchant: "Hardware" }]);
    expect(limit.spentCents).toBe(3833);
  });

  it("runs to the 31st of a long month", () => {
    const limit = limitOf([
      ...series(["2026-02-06", "2026-02-20", "2026-03-06", "2026-03-20"], 200000, { merchant: "Employer" }),
      ...series(["2026-03-03", "2026-03-10", "2026-03-17", "2026-03-24"], -1000, { merchant: "Cleaner" }),
      cafe("2026-03-25")]);
    expect(limit).toMatchObject({ month: "2026-03", daysLeft: 7, incomeCents: 400000, billsCents: 5000 });
    expect(rows(limit)).toContainEqual(["2026-03-31", "Cleaner", "bill", 1000, true]);
  });

  it("ends December on the 31st, with later bills in January", () => {
    const limit = limitOf([
      ...series(["2026-11-06", "2026-11-20", "2026-12-04", "2026-12-18"], 200000, { merchant: "Employer" }),
      ...series(["2026-10-01", "2026-11-01", "2026-12-01"], -120000, { merchant: "Landlord", category: "housing" }),
      cafe("2026-12-22")]);
    expect(limit).toMatchObject({
      month: "2026-12", daysLeft: 10, incomeCents: 400000, billsCents: 120000, leftCents: 279500,
      perDayCents: 27950, perWeekCents: 195650,
    });
    expect(limit.assumptions.join(" ")).toContain("Leaves $1,200.00 in bills");
  });

  it("counts the 29th of February in a leap year", () => {
    const limit = limitOf([
      ...series(["2028-01-07", "2028-01-21", "2028-02-04", "2028-02-18"], 200000, { merchant: "Employer" }),
      ...series(["2028-02-01", "2028-02-08", "2028-02-15", "2028-02-22"], -1000, { merchant: "Cleaner" }),
      cafe("2028-02-24")]);
    expect(limit).toMatchObject({ month: "2028-02", daysLeft: 6, billsCents: 5000, leftCents: 394500, perDayCents: 65750 });
    expect(rows(limit)).toContainEqual(["2028-02-29", "Cleaner", "bill", 1000, true]);
  });

  it("counts a loan payment once, as debt", () => {
    const limit = limitOf([...BASE,
      ...monthly("23", -30000, { merchant: "Auto Lender", category: "loan_payment" }),
      { date: "2026-02-23", cents: 30000, accountId: "loan", merchant: "Auto Lender" }]);
    expect(limit).toMatchObject({ debtCents: 30000, billsCents: 120000, spentCents: 500, leftCents: 249500 });
    expect(rows(limit).filter((r) => r[1] === "Auto Lender")).toEqual([["2026-02-23", "Auto Lender", "debt", 30000, false]]);
  });

  it("ignores card payments and gifts, and takes card refunds off spending", () => {
    const limit = limitOf([...BASE,
      { date: "2026-02-21", cents: -25000, merchant: "Card", category: "card_payment" },
      { date: "2026-02-21", cents: 25000, accountId: "card", merchant: "Card", category: "card_payment" },
      { date: "2026-02-21", cents: -2000, accountId: "card", merchant: "Store" },
      { date: "2026-02-22", cents: 1000, accountId: "card", merchant: "Store" },
      { date: "2026-02-22", cents: 50000, merchant: "Grandma" }]);
    expect(limit).toMatchObject({ incomeCents: 400000, spentCents: 1500, leftCents: 278500 });
    expect(limit.items).toHaveLength(3);
  });

  it("counts both of two incomes", () => {
    const limit = limitOf([...BASE, ...coming("27", 30000, { merchant: "Side Gig" })]);
    expect(limit).toMatchObject({ incomeCents: 430000 });
    expect(rows(limit)).toContainEqual(["2026-02-27", "Side Gig", "income", 30000, true]);
  });

  it("sorts items by date, kind, name and amount", () => {
    const limit = limitOf([...BASE,
      ...monthly("01", 30000, { merchant: "Aaa Gig" }),
      ...monthly("01", -900, { merchant: "Zoo Pass" }),
      ...monthly("01", -700, { merchant: "Bank Loan", category: "loan_payment" }),
      ...series(["2025-12-01", "2026-01-01", "2026-02-01"], 800, { accountId: "sav", category: "transfer", merchant: "Aaa Save" }),
      ...series(["2025-12-22", "2026-01-22"], -4000, { merchant: "Gym" }),
      { date: "2026-02-22", cents: -3000, merchant: "Gym" },
      { date: "2026-02-22", cents: -1000, merchant: "Gym" }]);
    expect(rows(limit).map((r) => [r[0], r[1], r[3]])).toEqual([
      ["2026-02-01", "Aaa Gig", 30000],
      ["2026-02-01", "Landlord", 120000],
      ["2026-02-01", "Zoo Pass", 900],
      ["2026-02-01", "Bank Loan", 700],
      ["2026-02-01", "Aaa Save", 800],
      ["2026-02-06", "Employer", 200000],
      ["2026-02-20", "Employer", 200000],
      ["2026-02-22", "Gym", 1000],
      ["2026-02-22", "Gym", 3000],
    ]);
  });

  it("is safe with a transaction id of constructor", () => {
    const data = dataSet([...BASE, { date: "2026-02-22", cents: -700, merchant: "Odd" }, { date: "2026-02-22", cents: 900, accountId: "sav", merchant: "Interest" }]);
    data.transactions[data.transactions.length - 2]!.id = "constructor";
    data.transactions[data.transactions.length - 1]!.id = "toString";
    expect(spendingLimit(data).limit).toMatchObject({ spentCents: 1200, savingsCents: 0 });
  });

  it("changes none of its inputs", () => {
    const data = dataSet([...BASE, ...monthly("23", 40000, { accountId: "sav", category: "transfer", merchant: "To savings" })]);
    const copy = structuredClone(data);
    expect(spendingLimit(data).limit).not.toBeNull();
    expect(data).toEqual(copy);
  });
});

describe("savings", () => {
  const into = (day: string, merchant: string, cents = 40000) => monthly(day, cents, { accountId: "sav", category: "transfer", merchant });

  it("counts a monthly transfer into savings once when done", () => {
    const limit = limitOf([...BASE, ...into("23", "To savings"), ...monthly("23", -40000, { merchant: "To savings", category: "transfer" })]);
    expect(limit).toMatchObject({ savingsCents: 40000, spentCents: 500, billsCents: 120000, leftCents: 239500 });
    expect(rows(limit).filter((r) => r[2] === "savings")).toEqual([["2026-02-23", "To savings", "savings", 40000, false]]);
  });

  it("counts one still to come", () => {
    const limit = limitOf([...BASE, ...coming("27", 10000, { accountId: "sav", category: "transfer", merchant: "Holiday fund" })]);
    expect(limit).toMatchObject({ savingsCents: 10000, incomeCents: 400000, leftCents: 269500 });
    expect(rows(limit)).toContainEqual(["2026-02-27", "Holiday fund", "savings", 10000, true]);
  });

  it("counts recurring savings interest as income, not savings", () => {
    const limit = limitOf([...BASE, ...monthly("23", 300, { accountId: "sav", merchant: "Interest" })]);
    expect(limit).toMatchObject({ savingsCents: 0, incomeCents: 400300 });
    expect(rows(limit)).toContainEqual(["2026-02-23", "Interest", "income", 300, false]);
  });

  it("ignores a one-off transfer in, and transfers out", () => {
    const limit = limitOf([...BASE,
      { date: "2026-02-22", cents: 15000, accountId: "sav", category: "transfer", merchant: "Once" },
      ...monthly("23", -5000, { accountId: "sav", category: "transfer", merchant: "Back out" }),
      ...monthly("21", 7000, { accountId: "chk", category: "transfer", merchant: "Into checking" })]);
    expect(limit).toMatchObject({ savingsCents: 0, spentCents: 500, incomeCents: 400000, leftCents: 279500 });
    expect(limit.items).toHaveLength(3);
  });
});

describe("assumptions", () => {
  const withCard = (balance: number) => [account("chk", "checking"), account("sav", "savings"), account("card", "credit", balance), account("loan", "loan", -99999)];
  const owes = "You owe $123.45 on credit cards now. Paying that down would leave less to spend.";
  const later = (amount: string) => `Leaves ${amount} in bills and loan payments due in the first 7 days of next month to next month's limit.`;
  const NO_RENT = [...PAY, cafe()];

  it("states credit card debt only when there is some", () => {
    expect(limitOf(BASE, withCard(-12345)).assumptions[3]).toBe(owes);
    expect(limitOf(BASE, withCard(-12345)).assumptions).toHaveLength(8);
    for (const balance of [0, 12345]) {
      expect(limitOf(BASE, withCard(balance)).assumptions.join(" ")).not.toContain("You owe");
    }
  });

  it("states a later bill due on the 7th of next month", () => {
    const limit = limitOf([...NO_RENT, ...monthly("07", -6000, { merchant: "Water" })]);
    expect(limit.assumptions.slice(-2)).toEqual([later("$60.00"), "Doesn't look at your account balances."]);
    expect(limit.billsCents).toBe(6000);
  });

  it("leaves out a bill due on the 8th of next month, and income", () => {
    const limit = limitOf([...NO_RENT, ...monthly("08", -6000, { merchant: "Water" }), ...monthly("02", 100, { merchant: "Side Gig" })]);
    expect(limit.assumptions).toHaveLength(6);
    expect(limit.assumptions.join(" ")).not.toContain("Leaves");
  });

  it("adds up bills and loan payments, the 1st included", () => {
    const limit = limitOf([...BASE, ...monthly("05", -30000, { merchant: "Lender", category: "loan_payment" })]);
    expect(limit.assumptions).toContain(later("$1,500.00"));
  });
});
