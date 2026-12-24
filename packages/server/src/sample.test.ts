import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  accountsSchema,
  labelsSchema,
  liabilitiesSchema,
  transactionSchema,
  type Transaction,
} from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRandom, generateSampleData, localDate, writeSampleData, type SampleData } from "./sample.ts";
import {
  ACCOUNTS_FILE,
  dataSetDir,
  LABELS_FILE,
  LIABILITIES_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  RULES_FILE,
} from "./storage.ts";

describe("localDate", () => {
  it.each([
    ["Pacific/Auckland", "2026-12-31T12:00:00Z", "2027-01-01"],
    ["America/Los_Angeles", "2026-03-01T03:00:00Z", "2026-02-28"],
    ["UTC", "2026-01-05T23:59:59Z", "2026-01-05"],
  ])("gives the local date in %s", (zone, instant, expected) => {
    const source = new URL("./sample.ts", import.meta.url).href;
    const code = `const { localDate } = await import(${JSON.stringify(source)});
      process.stdout.write(localDate(new Date(${JSON.stringify(instant)})));`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, TZ: zone, NODE_OPTIONS: "" },
      stdio: "pipe",
    });
    expect(out.toString()).toBe(expected);
  });

  it("pads month and day", () => {
    expect(localDate(new Date(2026, 0, 5, 12))).toBe("2026-01-05");
  });
});

describe("createRandom", () => {
  it("is mulberry32", () => {
    const random = createRandom(1);
    expect([random(), random(), random()]).toEqual([
      0.6270739405881613, 0.002735721180215478, 0.5274470399599522,
    ]);
  });

  it("repeats for a seed and stays in [0, 1)", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const values = Array.from({ length: 2000 }, () => a());
    expect(values).toEqual(Array.from({ length: 2000 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(1990);
  });
});

describe("generateSampleData input", () => {
  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "2026-1-1", "", "today", "2026-12-22 ", "2026-12-22\n", "2026-12-22T00:00:00Z"])(
    "rejects %j",
    (today) => {
      let caught: unknown;
      try {
        generateSampleData(today);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(RangeError);
      expect((caught as RangeError).message).toBe("today must be a date like 2026-12-31");
    },
  );
});

const OPENING: Record<string, number> = {
  "sample-checking": 400_000,
  "sample-savings": 600_000,
  "sample-card": -500_000,
  "sample-student-loan": -360_000,
  "sample-auto-loan": -1_700_000,
};

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

describe.each([
  ["2026-12-22", "2025-12-01"],
  ["2026-03-01", "2025-03-01"],
  ["2024-02-29", "2023-02-01"],
])("sample data for %s", (today, start) => {
  let data: SampleData | undefined;
  const get = () => (data ??= generateSampleData(today));
  const days: string[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);

  const on = (date: string, account: string, text: string) =>
    get().transactions.filter(
      (t) => t.date === date && t.accountId === `sample-${account}` && t.description.startsWith(text),
    );

  it("is identical across calls, without Math.random or the clock", () => {
    const first = generateSampleData(today);
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random used");
    });
    vi.useFakeTimers({ now: new Date("2001-01-01T00:00:00Z") });
    try {
      expect(generateSampleData(today)).toEqual(first);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("passes the schemas with known ids, in order, within the range", () => {
    const { accounts, liabilities, transactions, labels } = get();
    accountsSchema.parse(accounts);
    liabilitiesSchema.parse(liabilities);
    labelsSchema.parse(labels);
    for (const t of transactions) transactionSchema.parse(t);
    const accountIds = new Set(accounts.map((a) => a.id));
    expect([...accountIds]).toEqual(Object.keys(OPENING));
    expect(liabilities.every((l) => accountIds.has(l.accountId))).toBe(true);
    expect(transactions.map((t) => t.id)).toEqual(
      transactions.map((_, i) => `sample-txn-${String(i + 1).padStart(4, "0")}`),
    );
    const ids = new Set(transactions.map((t) => t.id));
    expect(Object.keys(labels).every((id) => ids.has(id))).toBe(true);
    let previous = start;
    for (const t of transactions) {
      expect(accountIds.has(t.accountId)).toBe(true);
      expect(t.date >= previous && t.date <= today).toBe(true);
      expect(t.pendingTransactionId).toBeNull();
      previous = t.date;
    }
    expect(transactions[0]!.date).toBe(start);
  });

  it("has the fixed bills, transfers and payments on every due day", () => {
    const bills: [number[], string, string, number, number, string, string | null][] = [
      [[1], "checking", "ACH BIRCHWOOD", -165000, -165000, "housing", "Birchwood Apartments"],
      [[8], "checking", "ACH VALLEY POWER", -16000, -8500, "utilities", "Valley Power Co"],
      [[10], "checking", "ACH CLEARWATER", -4000, -4000, "utilities", "Clearwater Utility"],
      [[14], "checking", "ACH FIBERNOOK", -6500, -6500, "utilities", "Fibernook Internet"],
      [[18], "checking", "ACH SKYLARK", -4500, -4500, "utilities", "Skylark Mobile"],
      [[9], "checking", "ACH HARBOR", -12800, -12800, "insurance", "Harbor Mutual Insurance"],
      [[16], "checking", "ONLINE TRANSFER TO SAVINGS", -40000, -40000, "transfer", null],
      [[16], "savings", "ONLINE TRANSFER TO SAVINGS", 40000, 40000, "transfer", null],
      [[15], "checking", "ONLINE CARD PAYMENT", -140000, -140000, "card_payment", null],
      [[15], "card", "ONLINE CARD PAYMENT", 140000, 140000, "card_payment", null],
      [[5], "checking", "AUTO LOAN PAYMENT", -32500, -32500, "loan_payment", null],
      [[5], "auto-loan", "AUTO LOAN PAYMENT", 32500, 32500, "loan_payment", null],
      [[12], "checking", "STUDENT LOAN PAYMENT", -11000, -11000, "loan_payment", null],
      [[12], "student-loan", "STUDENT LOAN PAYMENT", 11000, 11000, "loan_payment", null],
      [[3], "card", "RECURRING STREAMHAVEN", -1599, -1599, "subscriptions", "Streamhaven"],
      [[11], "card", "RECURRING TUNEVALE", -1099, -1099, "subscriptions", "Tunevale"],
      [[2], "card", "RECURRING IRONWORKS", -3500, -3500, "subscriptions", "Ironworks Gym"],
      [[6, 17, 24], "card", "POS PURCHASE BRIGHTFIELD", -12000, -2500, "shopping", "Brightfield Outfitters"],
      [[13], "card", "POS PURCHASE WILLOW", -4800, -1200, "health", "Willow Pharmacy"],
      [[7, 21], "card", "POS PURCHASE LUMEN", -5000, -2000, "entertainment", "Lumen Cinema"],
    ];
    const { labels } = get();
    for (const date of days) {
      for (const [due, account, text, min, max, category, merchant] of bills) {
        const found = on(date, account, text);
        if (!due.includes(Number(date.slice(8)))) {
          expect(found, `${text} ${date}`).toHaveLength(0);
          continue;
        }
        expect(found, `${text} ${date}`).toHaveLength(1);
        const t = found[0]!;
        expect(t.amountCents).toBeGreaterThanOrEqual(min);
        expect(t.amountCents).toBeLessThanOrEqual(max);
        expect(t.merchant).toBe(merchant);
        expect(t.description).toBe(t.description.replace(/ \d{4}$/, "") + ` ${date.slice(5, 7)}${date.slice(8)}`);
        if (!t.pending && category !== "shopping") {
          expect(labels[t.id]).toEqual({ category, setBy: "agent" });
        }
      }
    }
  });

  it("has payroll, the tax refund, weekly spending and the shopping refund", () => {
    const payday = (date: string) => (Date.parse(date) - Date.parse("2025-01-03")) % (14 * 86_400_000) === 0;
    for (const date of days) {
      const pay = on(date, "checking", "DIRECT DEP QUILLSTONE");
      expect(pay.map((t) => t.amountCents), date).toEqual(payday(date) ? [235000] : []);
      expect(on(date, "checking", "DIRECT DEP TAX").map((t) => t.amountCents), date).toEqual(
        date.endsWith("-04-10") ? [81200] : [],
      );
      const weekly: [string, string, boolean, number, number][] = [
        ["checking", "POS PURCHASE CORNER", weekday(date) === 6, 9000, 14500],
        ["card", "POS PURCHASE GREENLEAF", weekday(date) === 3, 6000, 11000],
        ["card", "POS PURCHASE PINECREST", weekday(date) === 1, 3200, 5200],
      ];
      for (const [account, text, due, min, max] of weekly) {
        const found = on(date, account, text);
        expect(found, `${text} ${date}`).toHaveLength(due ? 1 : 0);
        for (const t of found) {
          expect(-t.amountCents).toBeGreaterThanOrEqual(min);
          expect(-t.amountCents).toBeLessThanOrEqual(max);
        }
      }
      const dining = on(date, "card", "POS PURCHASE COPPER");
      expect(dining, date).toHaveLength(([0, 2, 5].includes(weekday(date)) ? 1 : 0) + (date === today ? 1 : 0));
      for (const t of dining) {
        expect(-t.amountCents).toBeGreaterThanOrEqual(1200);
        expect(-t.amountCents).toBeLessThanOrEqual(4500);
      }
      expect(on(date, "card", "REFUND").map((t) => t.amountCents), date).toEqual(
        date === addDays(today, -45) ? [3850] : [],
      );
    }
    const amounts = new Set(
      get().transactions.filter((t) => t.description.startsWith("POS PURCHASE COPPER")).map((t) => t.amountCents),
    );
    expect(amounts.size).toBeGreaterThan(50);
  });

  it("marks only recent card purchases pending, and leaves them and shopping unlabeled", () => {
    const { transactions, labels } = get();
    const yesterday = addDays(today, -1);
    for (const t of transactions) {
      const expected =
        t.accountId === "sample-card" && t.amountCents < 0 && t.date >= yesterday && !t.description.startsWith("INTEREST");
      expect(t.pending, t.description + t.date).toBe(expected);
      const shopping = t.description.includes("BRIGHTFIELD");
      expect(labels[t.id] === undefined, t.description + t.date).toBe(t.pending || shopping);
      if (labels[t.id]) expect(labels[t.id]!.setBy).toBe("agent");
    }
    expect(transactions.some((t) => t.pending)).toBe(true);
  });

  it("pairs every transfer and payment with one opposite entry", () => {
    const { transactions, labels } = get();
    const moves = transactions.filter((t) =>
      ["transfer", "card_payment", "loan_payment"].includes(labels[t.id]?.category ?? ""),
    );
    expect(moves.length).toBeGreaterThan(80);
    for (const t of moves) {
      const opposite = transactions.filter(
        (o) =>
          o.date === t.date &&
          o.accountId !== t.accountId &&
          o.amountCents === -t.amountCents &&
          labels[o.id]?.category === labels[t.id]!.category,
      );
      expect(opposite).toHaveLength(1);
    }
  });

  it("charges and pays interest on the balance just before it, and keeps balances sane", () => {
    const { accounts, transactions, labels } = get();
    const balance = { ...OPENING };
    const seen: Record<string, number> = {};
    const rate: Record<string, [number, number]> = {
      "sample-card": [22.99, 20],
      "sample-auto-loan": [6.9, 5],
      "sample-student-loan": [5.5, 12],
      "sample-savings": [4, 28],
    };
    const checkEndOfDay = (date: string) => {
      expect(balance["sample-checking"], date).toBeGreaterThanOrEqual(0);
      expect(balance["sample-savings"], date).toBeGreaterThanOrEqual(0);
      expect(balance["sample-card"], date).toBeGreaterThanOrEqual(-1_000_000);
      expect(balance["sample-card"], date).toBeLessThanOrEqual(0);
    };
    let date = start;
    for (const t of transactions as Transaction[]) {
      if (t.date !== date) checkEndOfDay(date);
      date = t.date;
      if (t.description.startsWith("INTEREST")) {
        const [apr, day] = rate[t.accountId]!;
        const saving = t.accountId === "sample-savings";
        const amount = Math.round((Math.abs(balance[t.accountId]!) * apr) / 1200);
        expect(Number(t.date.slice(8))).toBe(day);
        expect(t.amountCents).toBe(saving ? amount : -amount);
        expect(t.merchant).toBeNull();
        expect(t.pending).toBe(false);
        expect(labels[t.id]!.category).toBe(saving ? "income" : "interest");
        seen[t.accountId] = (seen[t.accountId] ?? 0) + 1;
      }
      if (!t.pending) balance[t.accountId]! += t.amountCents;
    }
    checkEndOfDay(date);
    for (const [id, [, day]] of Object.entries(rate)) {
      expect(seen[id], id).toBe(days.filter((d) => Number(d.slice(8)) === day).length);
    }
    expect(Object.fromEntries(accounts.map((a) => [a.id, a.balanceCents]))).toEqual(balance);
  });

  it("describes the accounts and liabilities", () => {
    const { accounts, liabilities } = get();
    expect(accounts.map((a) => [a.name, a.type, a.creditLimitCents])).toEqual([
      ["Everyday Checking", "checking", null],
      ["Rainy Day Savings", "savings", null],
      ["Rewards Card", "credit", 1_000_000],
      ["Student Loan", "loan", null],
      ["Auto Loan", "loan", null],
    ]);
    const next = (day: number) => days.length && [...Array(62).keys()]
      .map((i) => addDays(today, i + 1))
      .find((d) => Number(d.slice(8)) === day)!;
    expect(liabilities).toEqual([
      { accountId: "sample-card", aprPercent: 22.99, minimumPaymentCents: 15000, nextPaymentDueDate: next(15) },
      { accountId: "sample-student-loan", aprPercent: 5.5, minimumPaymentCents: 11000, nextPaymentDueDate: next(12) },
      { accountId: "sample-auto-loan", aprPercent: null, minimumPaymentCents: null, nextPaymentDueDate: null },
    ]);
  });
});

describe("payoff inputs on 2026-12-22", () => {
  it("has the card at the highest APR and the student loan owing the least", () => {
    const { accounts, liabilities } = generateSampleData("2026-12-22");
    const highest = [...liabilities].sort((a, b) => (b.aprPercent ?? -1) - (a.aprPercent ?? -1))[0]!;
    expect(highest.accountId).toBe("sample-card");
    const owed = accounts.filter((a) => a.balanceCents < 0).sort((a, b) => b.balanceCents - a.balanceCents);
    expect(owed).toHaveLength(3);
    expect(owed[0]!.id).toBe("sample-student-loan");
  });
});

describe("due dates", () => {
  it.each([
    ["2026-12-11", "2026-12-15", "2026-12-12"],
    ["2026-12-12", "2026-12-15", "2027-01-12"],
    ["2026-12-15", "2027-01-15", "2027-01-12"],
  ])("are strictly after %s", (today, card, student) => {
    const { liabilities } = generateSampleData(today);
    expect(liabilities.map((l) => l.nextPaymentDueDate)).toEqual([card, student, null]);
  });
});

describe("writeSampleData", () => {
  let dataDir: string;
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "finapp-sample-"));
  });
  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  async function put(name: string, text: string) {
    await mkdir(join(dataDir, name, ".."), { recursive: true });
    await writeFile(join(dataDir, name), text);
  }

  it("writes the generated data and returns it", async () => {
    const data = await writeSampleData(dataDir, "2026-12-22");
    expect(data).toEqual(generateSampleData("2026-12-22"));
    const dir = dataSetDir(dataDir, "sample");
    expect(await readDataFile(dir, ACCOUNTS_FILE)).toEqual(data.accounts);
    expect(await readDataFile(dir, LIABILITIES_FILE)).toEqual(data.liabilities);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual(data.labels);
    expect(await readDataFile(dir, RULES_FILE)).toEqual({});
    expect(await readFile(join(dir, "rules.json"), "utf8")).toBe("{}\n");
    const months = await listTransactionMonths(dir);
    expect(months).toHaveLength(13);
    const read = (await Promise.all(months.map((m) => readTransactions(dir, m)))).flat();
    const byId = (a: Transaction, b: Transaction) => (a.id < b.id ? -1 : 1);
    expect(read.sort(byId)).toEqual(data.transactions);
    expect((await readdir(dataDir)).sort()).toEqual(["sample"]);
  });

  it("removes only old month files in the sample set", async () => {
    const keep = [
      "production/transactions/2001-01.jsonl",
      "production/accounts.json",
      "sandbox/transactions/2001-01.jsonl",
      "sample/notes.txt",
      "sample/transactions/notes.txt",
      "sample/transactions/2001-13.jsonl",
      "sample/transactions/2001-01.jsonl.bak",
      "sample/2001-01.jsonl",
      "other.txt",
    ];
    for (const name of keep) await put(name, "keep");
    await put("sample/transactions/2001-01.jsonl", "old");
    await put("sample/rules.json", '{"A":"dining"}');
    await writeSampleData(dataDir, "2026-12-22");
    for (const name of keep) expect(await readFile(join(dataDir, name), "utf8"), name).toBe("keep");
    await expect(readFile(join(dataDir, "sample/transactions/2001-01.jsonl"))).rejects.toThrow("ENOENT");
    expect(await readFile(join(dataDir, "sample/rules.json"), "utf8")).toBe("{}\n");
  });

  it("removes the sample set's waiting proposals, even damaged ones, and nothing else", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const keep = ["sample/proposals/notes.json", `sample/proposals/${id}.txt`, `production/proposals/${id}.json`];
    for (const name of keep) await put(name, "keep");
    await put(`sample/proposals/${id}.json`, "damaged");
    await writeSampleData(dataDir, "2026-12-22");
    for (const name of keep) expect(await readFile(join(dataDir, name), "utf8"), name).toBe("keep");
    expect((await readdir(join(dataDir, "sample/proposals"))).sort()).toEqual([`${id}.txt`, "notes.json"]);
  });

  it("removes the sample set's charts, even damaged ones, and nothing else", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const keep = ["sample/charts/notes.json", `sample/charts/${id}.txt`, `production/charts/${id}.json`];
    for (const name of keep) await put(name, "keep");
    await put(`sample/charts/${id}.json`, "damaged");
    await writeSampleData(dataDir, "2026-12-22");
    for (const name of keep) expect(await readFile(join(dataDir, name), "utf8"), name).toBe("keep");
    expect((await readdir(join(dataDir, "sample/charts"))).sort()).toEqual([`${id}.txt`, "notes.json"]);
  });

  it("empties the user's categories", async () => {
    await put("sample/categories.json", '["Kids"]');
    await writeSampleData(dataDir, "2026-12-22");
    expect(await readFile(join(dataDir, "sample/categories.json"), "utf8")).toBe("[]\n");
  });

  it("empties the sample set's budgets and goals only, and removes every kind of suggestion", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    await put("sample/budgets.json", '{"dining":100}');
    await put("sample/goals.json", "damaged");
    await put(`sample/proposals/${id}.json`, '{"kind":"budget","category":"dining","limitCents":1}');
    await put("sandbox/budgets.json", "keep");
    await writeSampleData(dataDir, "2026-12-22");
    for (const name of ["budgets.json", "goals.json"]) {
      expect(await readFile(join(dataDir, "sample", name), "utf8")).toBe("{}\n");
    }
    expect(await readdir(join(dataDir, "sample/proposals"))).toEqual([]);
    expect(await readFile(join(dataDir, "sandbox/budgets.json"), "utf8")).toBe("keep");
  });

  it("changes nothing for an invalid date", async () => {
    await put("sample/transactions/2001-01.jsonl", "old");
    await expect(writeSampleData(dataDir, "2026-02-30")).rejects.toThrow("today must be a date like 2026-12-31");
    expect(await readdir(dataDir, { recursive: true })).toHaveLength(3);
  });
});
