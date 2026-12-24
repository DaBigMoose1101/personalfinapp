// AC2 to AC4 and AC6.
import { describe, expect, it } from "vitest";
import { cashEffect, cashForecast, dayDate, dayNumber, detectRecurring, recurringDates } from "./forecast.ts";
import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";

describe("dayNumber and dayDate", () => {
  it("counts days from 1970-01-01", () => {
    expect([dayNumber("1970-01-01"), dayNumber("1970-01-02"), dayNumber("1969-12-31")]).toEqual([0, 1, -1]);
    expect([dayDate(0), dayDate(1), dayDate(-1)]).toEqual(["1970-01-01", "1970-01-02", "1969-12-31"]);
  });

  it("round-trips across a leap day", () => {
    const start = dayNumber("2028-02-28");
    expect([1, 2].map((n) => dayDate(start + n))).toEqual(["2028-02-29", "2028-03-01"]);
    expect(dayNumber("2028-03-01") - start).toBe(2);
    for (let day = start - 400; day < start + 400; day++) expect(dayNumber(dayDate(day))).toBe(day);
  });
});

describe("cashEffect", () => {
  const types = ["checking", "savings", "credit", "loan", undefined] as const;

  it("ignores a loan account", () => {
    for (const category of [null, "interest", "loan_payment", "income"] as const) {
      expect(cashEffect("loan", -500, category)).toBe(0);
      expect(cashEffect("loan", 500, category)).toBe(0);
    }
  });

  it("ignores transfers and card payments", () => {
    for (const type of types) {
      for (const category of ["transfer", "card_payment"] as const) {
        expect(cashEffect(type, -500, category)).toBe(0);
        expect(cashEffect(type, 500, category)).toBe(0);
      }
    }
  });

  it("counts a loan payment once, on the account paying it", () => {
    for (const type of ["checking", "savings", undefined] as const) {
      expect(cashEffect(type, -500, "loan_payment")).toBe(-500);
      expect(cashEffect(type, 500, "loan_payment")).toBe(0);
    }
    expect(cashEffect("credit", -500, "loan_payment")).toBe(0);
    expect(cashEffect("credit", 500, "loan_payment")).toBe(0);
  });

  it("counts everything else as it is", () => {
    for (const type of ["checking", "savings", "credit", undefined] as const) {
      for (const category of [null, "dining", "income", "Kids"]) {
        expect(cashEffect(type, -500, category)).toBe(-500);
        expect(cashEffect(type, 500, category)).toBe(500);
      }
    }
  });

  it("never returns -0", () => {
    for (const type of types) {
      expect(Object.is(cashEffect(type, -0, null), 0)).toBe(true);
      expect(Object.is(cashEffect(type, 0, "loan_payment"), 0)).toBe(true);
    }
  });
});

describe("recurringDates", () => {
  const month = (days: number[], lastDate: string) => ({ every: "month" as const, days, lastDate });

  it("gives the first of the next month, with until included", () => {
    const item = month([1], "2026-11-30");
    expect(recurringDates(item, "2026-11-30", "2027-01-01")).toEqual(["2027-01-01"]);
    expect(recurringDates(item, "2026-11-30", "2026-12-31")).toEqual([]);
  });

  it("uses the last day of a month that lacks the day", () => {
    expect(recurringDates(month([31], "2026-12-31"), "2026-12-31", "2027-04-01"))
      .toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });

  it("handles a leap February", () => {
    expect(recurringDates(month([31], "2028-01-31"), "2028-01-31", "2028-03-31")).toEqual(["2028-02-29", "2028-03-31"]);
    expect(recurringDates(month([30], "2028-01-30"), "2028-01-30", "2028-03-30")).toEqual(["2028-02-29", "2028-03-30"]);
  });

  it("steps weeks and fortnights from the last date", () => {
    expect(recurringDates({ every: "week", days: [], lastDate: "2026-03-01" }, "2026-03-01", "2026-03-22"))
      .toEqual(["2026-03-08", "2026-03-15", "2026-03-22"]);
    expect(recurringDates({ every: "two-weeks", days: [], lastDate: "2026-12-18" }, "2026-12-22", "2027-01-15"))
      .toEqual(["2027-01-01", "2027-01-15"]);
  });

  it("moves a late first date to the day after asOf and keeps the rest", () => {
    const item = { every: "week" as const, days: [], lastDate: "2026-03-01" };
    expect(recurringDates(item, "2026-03-10", "2026-03-22")).toEqual(["2026-03-11", "2026-03-15", "2026-03-22"]);
    expect(recurringDates(item, "2026-03-08", "2026-03-15")).toEqual(["2026-03-09", "2026-03-15"]);
    expect(recurringDates(item, "2026-03-10", "2026-03-10")).toEqual([]);
    // The moved date lands on the next scheduled one: it counts once.
    expect(recurringDates(item, "2026-03-14", "2026-03-22")).toEqual(["2026-03-15", "2026-03-22"]);
  });

  it("gives half-month days 15 and 31", () => {
    const item = { every: "half-month" as const, days: [15, 31], lastDate: "2027-01-31" };
    expect(recurringDates(item, "2027-01-31", "2027-03-31"))
      .toEqual(["2027-02-15", "2027-02-28", "2027-03-15", "2027-03-31"]);
  });

  it("counts two days that land on one date once", () => {
    const item = { every: "half-month" as const, days: [30, 31], lastDate: "2027-01-31" };
    expect(recurringDates(item, "2027-01-31", "2027-03-01")).toEqual(["2027-02-28"]);
  });

  it("starts at least 20 days (month) or 9 days (half-month) after the last one", () => {
    expect(recurringDates(month([25], "2026-03-05"), "2026-03-05", "2026-03-31")).toEqual(["2026-03-25"]);
    expect(recurringDates(month([24], "2026-03-05"), "2026-03-05", "2026-04-30")).toEqual(["2026-04-24"]);
    const half = { every: "half-month" as const, days: [10, 24], lastDate: "2026-03-01" };
    expect(recurringDates(half, "2026-03-01", "2026-03-31")).toEqual(["2026-03-10", "2026-03-24"]);
  });
});

/** The recurring items of these transactions, as of the newest one unless given. */
function detect(specs: Spec[], asOf?: string) {
  const data = dataSet(specs);
  return detectRecurring(data, asOf ?? specs.map((s) => s.date).sort().at(-1)!);
}
const one = (specs: Spec[], asOf?: string) => {
  const found = detect(specs, asOf);
  expect(found).toHaveLength(1);
  return found[0]!;
};

const WEEKS = ["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23"];
const FORTNIGHTS = ["2026-02-06", "2026-02-20", "2026-03-06", "2026-03-20"];
const HALVES = ["2026-01-01", "2026-01-16", "2026-02-01", "2026-02-16", "2026-03-01"];
const MONTHS = ["2026-01-05", "2026-02-05", "2026-03-05"];

describe("detectRecurring: cadences", () => {
  it("finds a weekly bill with exactly these keys", () => {
    expect(one(series(WEEKS, -1000))).toStrictEqual({
      name: "Shop", direction: "out", category: null, every: "week", amountCents: 1000, varies: false,
      lastDate: "2026-03-23", nextDate: "2026-03-30",
    });
    expect(detect(series(WEEKS.slice(1), -1000))).toEqual([]);
  });

  it("finds two weeks", () => {
    expect(one(series(FORTNIGHTS, -1000))).toMatchObject({ every: "two-weeks", nextDate: "2026-04-03" });
    expect(detect(series(FORTNIGHTS.slice(1), -1000))).toEqual([]);
  });

  it("requires two-week gaps to add up to about 14 each", () => {
    // Gaps of 15: too long in total for two weeks, so it is twice a month.
    expect(one(series(["2026-01-01", "2026-01-16", "2026-01-31", "2026-02-15"], -1000)).every).toBe("half-month");
    // Gaps of 13: neither.
    expect(detect(series(["2026-01-01", "2026-01-14", "2026-01-27", "2026-02-09"], -1000))).toEqual([]);
  });

  it("finds twice a month", () => {
    expect(one(series(HALVES, -1000))).toMatchObject({ every: "half-month", lastDate: "2026-03-01", nextDate: "2026-03-16" });
    expect(detect(series(HALVES.slice(2), -1000))).toEqual([]);
  });

  it("finds a month", () => {
    expect(one(series(MONTHS, -1000))).toMatchObject({ every: "month", nextDate: "2026-04-05" });
    expect(detect(series(MONTHS.slice(1), -1000))).toEqual([]);
  });

  it("refuses gaps outside every range", () => {
    expect(detect(series(["2026-01-01", "2026-01-25", "2026-02-18"], -1000))).toEqual([]);
    expect(detect(series(["2026-01-01", "2026-02-07", "2026-03-16"], -1000))).toEqual([]);
  });

  it("takes the most common day of the month, a tie going to the latest", () => {
    expect(one(series(["2026-01-10", "2026-02-11", "2026-03-10"], -1000)).nextDate).toBe("2026-04-10");
    expect(one(series(["2026-01-10", "2026-02-11", "2026-03-12"], -1000)).nextDate).toBe("2026-04-12");
    expect(one(series(["2026-01-05", "2026-02-06", "2026-03-05", "2026-04-06"], -1000)).nextDate).toBe("2026-05-06");
  });
});

describe("detectRecurring: amounts", () => {
  const bill = (amounts: number[], extra: Omit<Spec, "date" | "cents"> = {}) =>
    detect(series(MONTHS, amounts.map((a) => -a), extra));

  it("allows an ordinary bill 5% either way", () => {
    expect(bill([10000, 10000, 10500])).toMatchObject([{ amountCents: 10000, varies: true }]);
    expect(bill([10000, 10000, 9500])).toHaveLength(1);
    expect(bill([10000, 10000, 10501])).toEqual([]);
    expect(bill([10000, 10000, 9499], { category: "dining" })).toEqual([]);
  });

  it("allows household bills and income from half to double", () => {
    for (const category of ["housing", "utilities", "insurance", "subscriptions", "loan_payment"] as const) {
      expect(bill([10000, 10000, 20000], { category })).toHaveLength(1);
      expect(bill([10000, 10000, 5000], { category })).toHaveLength(1);
      expect(bill([10000, 10000, 20001], { category })).toEqual([]);
      expect(bill([10000, 10000, 4999], { category })).toEqual([]);
    }
    expect(detect(series(MONTHS, [10000, 10000, 20000]))).toHaveLength(1);
    expect(detect(series(MONTHS, [10000, 10000, 20001]))).toEqual([]);
  });

  it("rounds the median of an even count", () => {
    expect(one(series(WEEKS, [-1000, -1000, -1001, -1001])).amountCents).toBe(1001);
  });

  it("accepts one misfit, leaving it out of the amount", () => {
    const dates = ["2026-01-05", "2026-02-05", "2026-03-05", "2026-04-05"];
    expect(one(series(dates, [-1000, -99999, -1000, -1000]))).toMatchObject({ amountCents: 1000, varies: false });
    // The newest does not fit but keeps the schedule, so it counts as the last date.
    expect(one(series(dates, [-1000, -1000, -1000, -99999])).lastDate).toBe("2026-04-05");
  });

  it("refuses two misfits", () => {
    const dates = ["2026-01-05", "2026-02-05", "2026-03-05", "2026-04-05", "2026-05-05"];
    expect(detect(series(dates, [-1000, -99999, -1000, -99999, -1000]))).toEqual([]);
  });

  it("leaves out a bonus between paydays", () => {
    const pay = series(FORTNIGHTS, 235000);
    expect(one([...pay, { date: "2026-03-10", cents: 1000000 }])).toMatchObject({
      direction: "in", every: "two-weeks", amountCents: 235000, lastDate: "2026-03-20",
    });
    expect(one([...pay, { date: "2026-03-25", cents: 1000000 }])).toMatchObject({ lastDate: "2026-03-20", nextDate: "2026-04-03" });
  });

  it("merges one day's transactions into one occurrence", () => {
    const specs = [...series(MONTHS, -500), ...series(MONTHS, -500)];
    expect(one(specs)).toMatchObject({ amountCents: 1000, every: "month" });
    expect(detect(series(["2026-03-05", "2026-03-05", "2026-03-05"], -500))).toEqual([]);
  });

  it("looks only at the newest six", () => {
    const dates = [1, 2, 3, 4, 5, 6, 7, 8].map((m) => `2026-0${m}-05`);
    expect(one(series(dates, [-99999, -5, -1000, -1000, -1000, -1000, -1000, -1000]))).toMatchObject({ amountCents: 1000, varies: false });
  });
});

describe("detectRecurring: names and groups", () => {
  it("names a transaction without a merchant by the words without digits", () => {
    const specs = MONTHS.map((date, i) => ({
      date, cents: -32500, merchant: null, description: `AUTO LOAN PAYMENT 0${i + 1}05`, category: "loan_payment" as const,
    }));
    expect(one(specs)).toMatchObject({ name: "AUTO LOAN PAYMENT", category: "loan_payment" });
  });

  it("skips a transaction with no words at all", () => {
    expect(detect(series(MONTHS, -1000, { merchant: null, description: "0405 A1" }))).toEqual([]);
  });

  it("handles a merchant named constructor and ids like it", () => {
    const data = dataSet(series(MONTHS, -1000, { merchant: "constructor" }));
    data.transactions[0]!.id = "constructor";
    data.transactions[1]!.id = "__proto__";
    expect(detectRecurring(data, "2026-03-05")).toMatchObject([{ name: "constructor", category: null }]);
  });

  it("cleans the name", () => {
    expect(one(series(MONTHS, -1000, { merchant: "Shop\u202e\n1234567890" })).name).toBe("Shop [number]");
  });

  it("counts pending transactions", () => {
    const specs = series(MONTHS, -1000);
    specs[2]!.pending = true;
    expect(one(specs).every).toBe("month");
  });

  it("ignores transfers, card payments, loan accounts and card refunds", () => {
    expect(detect(series(MONTHS, -1000, { category: "transfer" }))).toEqual([]);
    expect(detect(series(MONTHS, -1000, { category: "card_payment" }))).toEqual([]);
    expect(detect(series(MONTHS, -1000, { accountId: "loan", category: "interest" }))).toEqual([]);
    expect(detect(series(MONTHS, 1000, { accountId: "card" }))).toEqual([]);
  });

  it("keeps money in and money out of one name apart, income first", () => {
    const found = detect([...series(MONTHS, -1000), ...series(MONTHS, 5000)]);
    expect(found.map((r) => [r.direction, r.amountCents])).toEqual([["in", 5000], ["out", 1000]]);
  });

  it("sorts by next date, then name", () => {
    const found = detect([
      ...series(MONTHS, -1000, { merchant: "b" }),
      ...series(["2026-01-03", "2026-02-03", "2026-03-03"], -1000, { merchant: "z" }),
      ...series(MONTHS, -1000, { merchant: "a" }),
    ]);
    expect(found.map((r) => r.name)).toEqual(["z", "a", "b"]);
  });

  it("takes the category of the newest labeled transaction", () => {
    const specs = series(MONTHS, -1000);
    specs[0]!.category = "health";
    specs[1]!.category = "fees";
    expect(one(specs).category).toBe("fees");
  });
});

describe("detectRecurring: ended items", () => {
  const other = (date: string): Spec => ({ date, cents: -7, merchant: "Once" });

  it.each([
    ["week", WEEKS, "2026-04-02", "2026-04-03"],
    ["two-weeks", FORTNIGHTS, "2026-04-08", "2026-04-09"],
    ["half-month", HALVES, "2026-03-21", "2026-03-22"],
    ["month", MONTHS, "2026-04-15", "2026-04-16"],
  ])("keeps a late %s item through its grace period", (every, dates, last, after) => {
    const kept = one([...series(dates, -1000), other(last)]);
    expect(kept.every).toBe(every);
    expect(kept.nextDate).toBe(dayDate(dayNumber(last) + 1));
    expect(detect([...series(dates, -1000), other(after)])).toEqual([]);
  });

  it("changes none of its inputs", () => {
    const data = dataSet([...series(MONTHS, -1000), ...series(MONTHS, 5000, { category: "income" })].reverse());
    const before = structuredClone(data);
    detectRecurring(data, "2026-03-05");
    cashForecast(data);
    expect(data).toEqual(before);
  });
});

/** Ninety days of history to 2026-03-31: a salary, rent and one $90 purchase on the card. */
const PAY = series(["2026-01-15", "2026-02-15", "2026-03-15"], 200000, { merchant: "Employer", category: "income" });
const RENT = series(["2026-01-01", "2026-02-01", "2026-03-01"], -100000, { merchant: "Landlord", category: "housing" });
const STORE: Spec = { date: "2026-02-10", cents: -9000, merchant: "Store", accountId: "card" };
const IGNORED: Spec[] = [
  { date: "2026-03-31", cents: -50000, merchant: null, description: "TO SAVINGS", category: "transfer" },
  { date: "2026-03-20", cents: -999, merchant: null, description: "INTEREST CHARGE", accountId: "loan", category: "interest" },
  { date: "2026-03-20", cents: -4000, merchant: null, description: "PAY CARD", category: "card_payment" },
  { date: "2026-03-21", cents: 5000, merchant: "Gift" },
];
const BASE = [...PAY, ...RENT, STORE, ...IGNORED];
const accounts = (card = -20000) => [
  account("chk", "checking", 100000), account("sav", "savings", 50000), account("card", "credit", card), account("loan", "loan", -500000),
];
const forecastOf = (specs: Spec[], card?: number) => cashForecast(dataSet(specs, accounts(card))).forecast!;

describe("cashForecast", () => {
  it("fills asOf and recurring", () => {
    const result = cashForecast(dataSet(BASE, accounts()));
    expect(result).toMatchObject({ asOf: "2026-03-31", unavailable: null });
    expect(result.recurring.map((r) => r.name)).toEqual(["Employer", "Landlord"]);
  });

  it("gives the three points, each adding up", () => {
    const forecast = forecastOf(BASE);
    expect(forecast.startCents).toBe(150000);
    expect(forecast.points).toStrictEqual([
      { days: 30, date: "2026-04-30", inCents: 200000, billsCents: 100000, otherCents: 3000, balanceCents: 247000 },
      { days: 60, date: "2026-05-30", inCents: 400000, billsCents: 200000, otherCents: 6000, balanceCents: 344000 },
      { days: 90, date: "2026-06-29", inCents: 600000, billsCents: 300000, otherCents: 9000, balanceCents: 441000 },
    ]);
    for (const p of forecast.points) expect(forecast.startCents + p.inCents - p.billsCents - p.otherCents).toBe(p.balanceCents);
  });

  it("finds the lowest point", () => {
    expect(forecastOf(BASE).lowest).toEqual({ date: "2026-04-14", balanceCents: 48600 });
  });

  it("takes the earliest of equal lowest points", () => {
    expect(forecastOf([...PAY, ...RENT]).lowest).toEqual({ date: "2026-04-01", balanceCents: 50000 });
  });

  it("lists the next 30 days", () => {
    expect(forecastOf(BASE).upcoming).toStrictEqual([
      { date: "2026-04-01", name: "Landlord", direction: "out", amountCents: 100000 },
      { date: "2026-04-15", name: "Employer", direction: "in", amountCents: 200000 },
    ]);
  });

  it("orders one day as income first, then by name, and includes day 30 only", () => {
    const at = (merchant: string, cents: number) => series(["2026-01-30", "2026-02-28", "2026-03-30"], cents, { merchant });
    const upcoming = forecastOf([...at("b", -100), ...at("a", -100), ...at("z", 100), ...RENT, ...PAY, { date: "2026-03-31", cents: -1, merchant: "x" }]).upcoming;
    expect(upcoming.filter((u) => u.date === "2026-04-30").map((u) => u.name)).toEqual(["z", "a", "b"]);
    expect(upcoming.some((u) => u.date > "2026-04-30")).toBe(false);
  });

  it("states its assumptions in order", () => {
    const specs = [...BASE, { date: "2026-03-31", cents: -1, merchant: "Now", pending: true }];
    expect(forecastOf(specs).assumptions).toEqual([
      "Starts with $1,500.00 in checking and savings.",
      "Expects the recurring income and bills listed here to repeat on schedule at their usual amounts.",
      "Takes off about $1.00 a day for all other spending, the average over the last 90 days.",
      "Leaves out income that doesn't repeat, such as gifts, bonuses and tax refunds.",
      "Counts card purchases on the day they are made, so card payments aren't taken off again.",
      "You owe $200.00 on credit cards now. Paying that down would take extra cash.",
      "Counts loan payments, but not transfers between your accounts.",
      "Some transactions are pending and may not be in the balances yet.",
    ]);
  });

  it("leaves out the card and pending sentences when they don't apply", () => {
    const pendingOnCard = { ...STORE, pending: true };
    for (const card of [0, 5000]) {
      const list = forecastOf([...PAY, ...RENT, pendingOnCard], card).assumptions;
      expect(list).toHaveLength(6);
      expect(list.join(" ")).not.toMatch(/You owe|are pending/);
    }
  });

  it("keeps recurring transactions out of other spending", () => {
    const forecast = forecastOf([...PAY, ...RENT]);
    expect(forecast.points.map((p) => p.otherCents)).toEqual([0, 0, 0]);
    expect(forecast.assumptions[2]).toContain("$0.00 a day");
    // Every transaction of a recurring group, the misfit too.
    const extra = forecastOf([...PAY, ...RENT, { date: "2026-03-20", cents: -900000, merchant: "Landlord" }]);
    expect(extra.points[2]!.otherCents).toBe(0);
  });

  it("gives 0, never less, when refunds exceed spending", () => {
    const forecast = forecastOf([...BASE, { date: "2026-03-10", cents: 20000, merchant: "Store", accountId: "card" }]);
    for (const p of forecast.points) expect(Object.is(p.otherCents, 0)).toBe(true);
  });

  it("averages over the last 90 days only", () => {
    const before = { date: "2025-12-31", cents: -900000, merchant: "Old" };
    expect(forecastOf([...BASE, before]).points[2]!.otherCents).toBe(9000);
    const first = { date: "2026-01-01", cents: -900, merchant: "First" };
    expect(forecastOf([...BASE, first]).points[2]!.otherCents).toBe(9900);
  });

  it("counts spending on an account that is no longer listed", () => {
    const gone = { date: "2026-03-10", cents: -900, merchant: "Once", accountId: "gone" };
    expect(forecastOf([...BASE, gone]).points[2]!.otherCents).toBe(9900);
    const refund = { date: "2026-03-10", cents: 900, merchant: "Once", accountId: "gone" };
    expect(forecastOf([...BASE, refund]).points[2]!.otherCents).toBe(9000);
  });

  it("uses the days there are when there are fewer than 90", () => {
    const forecast = forecastOf([{ date: "2026-03-02", cents: -3000 }, { date: "2026-03-31", cents: -3000, merchant: "Other" }]);
    expect(forecast.assumptions[2]).toBe("Takes off about $2.00 a day for all other spending, the average over the last 30 days.");
    expect(forecast.points.map((p) => p.otherCents)).toEqual([6000, 12000, 18000]);
  });

  it("refuses 29 days of history and accepts 30", () => {
    const run = (first: string) => cashForecast(dataSet([{ date: first, cents: -1 }, { date: "2026-03-31", cents: -1 }]));
    expect(run("2026-03-03")).toMatchObject({ unavailable: "short-history", forecast: null, asOf: "2026-03-31" });
    expect(run("2026-03-02").unavailable).toBeNull();
    expect(run("2026-03-02").forecast).not.toBeNull();
  });

  it("still lists recurring items when unavailable", () => {
    const short = cashForecast(dataSet(series(WEEKS, -1000)));
    expect(short.unavailable).toBe("short-history");
    expect(short.recurring).toHaveLength(1);
    const noCash = cashForecast(dataSet(series(MONTHS, -1000, { accountId: "card" }), [account("card", "credit")]));
    expect(noCash).toMatchObject({ unavailable: "no-cash-account", forecast: null });
    expect(noCash.recurring).toHaveLength(1);
  });

  it("handles no data", () => {
    expect(cashForecast({ accounts: [], transactions: [], labels: {} }))
      .toStrictEqual({ asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null });
    expect(cashForecast(dataSet([])))
      .toStrictEqual({ asOf: null, recurring: [], unavailable: "short-history", forecast: null });
  });
});
