// Made-up finances for building and testing without real bank data. Every name is invented.
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { Account, Category, Label, Liability, Transaction } from "@finapp/shared/schemas";
import {
  ACCOUNTS_FILE,
  BUDGETS_FILE,
  CATEGORIES_FILE,
  dataSetDir,
  DEBT_INPUTS_FILE,
  deleteChart,
  deleteMetric,
  deleteProposal,
  GOALS_FILE,
  LABELS_FILE,
  LIABILITIES_FILE,
  listChartIds,
  listMetricIds,
  listProposalIds,
  listTransactionMonths,
  RULES_FILE,
  RECEIPTS_FILE,
  writeDataFile,
  writeTransactions,
} from "./storage.ts";

export interface SampleData {
  accounts: Account[];
  liabilities: Liability[];
  transactions: Transaction[];
  labels: Record<string, Label>;
}

/** A transaction before it has an id. */
interface Entry {
  date: string;
  accountId: string;
  amountCents: number;
  description: string;
  merchant: string | null;
  category: Category;
}

/** Who a transaction is with: the bank's wording, and the clean merchant name if there is one. */
interface Payee {
  text: string;
  merchant: string | null;
}

type Random = () => number;

const CHECKING = "sample-checking";
const SAVINGS = "sample-savings";
const CARD = "sample-card";
const STUDENT_LOAN = "sample-student-loan";
const AUTO_LOAN = "sample-auto-loan";

/** Balances before the first transaction, in cents. */
const OPENING_BALANCES: Record<string, number> = {
  [CHECKING]: 400_000,
  [SAVINGS]: 600_000,
  [CARD]: -500_000,
  [STUDENT_LOAN]: -360_000,
  [AUTO_LOAN]: -1_700_000,
};

const PAYEES = {
  payroll: { text: "DIRECT DEP QUILLSTONE DESIGN PAYROLL", merchant: "Quillstone Design" },
  taxRefund: { text: "DIRECT DEP TAX REFUND", merchant: "Tax Office" },
  rent: { text: "ACH BIRCHWOOD APARTMENTS RENT", merchant: "Birchwood Apartments" },
  electricity: { text: "ACH VALLEY POWER CO", merchant: "Valley Power Co" },
  water: { text: "ACH CLEARWATER UTILITY", merchant: "Clearwater Utility" },
  internet: { text: "ACH FIBERNOOK INTERNET", merchant: "Fibernook Internet" },
  phone: { text: "ACH SKYLARK MOBILE", merchant: "Skylark Mobile" },
  carInsurance: { text: "ACH HARBOR MUTUAL INSURANCE", merchant: "Harbor Mutual Insurance" },
  checkingGrocer: { text: "POS PURCHASE CORNER MARKET", merchant: "Corner Market" },
  cardGrocer: { text: "POS PURCHASE GREENLEAF GROCERS", merchant: "Greenleaf Grocers" },
  dining: { text: "POS PURCHASE COPPER KETTLE DINER", merchant: "Copper Kettle Diner" },
  fuel: { text: "POS PURCHASE PINECREST FUEL", merchant: "Pinecrest Fuel" },
  streaming: { text: "RECURRING STREAMHAVEN", merchant: "Streamhaven" },
  music: { text: "RECURRING TUNEVALE", merchant: "Tunevale" },
  gym: { text: "RECURRING IRONWORKS GYM", merchant: "Ironworks Gym" },
  shopping: { text: "POS PURCHASE BRIGHTFIELD OUTFITTERS", merchant: "Brightfield Outfitters" },
  shoppingRefund: { text: "REFUND BRIGHTFIELD OUTFITTERS", merchant: "Brightfield Outfitters" },
  pharmacy: { text: "POS PURCHASE WILLOW PHARMACY", merchant: "Willow Pharmacy" },
  entertainment: { text: "POS PURCHASE LUMEN CINEMA", merchant: "Lumen Cinema" },
  savingsTransfer: { text: "ONLINE TRANSFER TO SAVINGS", merchant: null },
  cardPayment: { text: "ONLINE CARD PAYMENT", merchant: null },
  autoPayment: { text: "AUTO LOAN PAYMENT", merchant: null },
  studentPayment: { text: "STUDENT LOAN PAYMENT", merchant: null },
  interestCharged: { text: "INTEREST CHARGE", merchant: null },
  interestPaid: { text: "INTEREST PAID", merchant: null },
} satisfies Record<string, Payee>;

const SEED = 20250103;
/** A Friday on which payroll arrived; it repeats every 14 days in both directions. */
const FIRST_PAYDAY = "2025-01-03";
const DAY_MS = 86_400_000;

/**
 * The computer's local calendar date of `now` as YYYY-MM-DD (getFullYear, getMonth,
 * getDate; not UTC, not toISOString).
 */
export function localDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * The mulberry32 generator. Returns a function giving values in [0, 1); the same seed gives
 * the same sequence. Each call: add 0x6d2b79f5 to the 32-bit state, mix with Math.imul and
 * unsigned shifts, divide the unsigned result by 4294967296.
 */
export function createRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The number of whole days from 1970-01-01 to `date`, computed in UTC.
 * `date` must be a real calendar date written exactly YYYY-MM-DD; otherwise ("2026-02-30",
 * "2026-1-1", "", a trailing space or newline) throws
 * RangeError("today must be a date like 2026-12-31").
 */
function parseDay(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new RangeError("today must be a date like 2026-12-31");
  }
  const [yStr, mStr, dStr] = date.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    throw new RangeError("today must be a date like 2026-12-31");
  }
  return Math.floor(d.getTime() / 86_400_000);
}

/**
 * The inverse of parseDay: day number (days from 1970-01-01, may be negative) to YYYY-MM-DD,
 * in UTC.
 */
function formatDay(day: number): string {
  const ms = day * 86_400_000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/**
 * The first day of the month 12 months before `today`'s month:
 * "2026-12-22" -> "2025-12-01", "2024-02-29" -> "2023-02-01".
 */
function coverageStart(today: string): string {
  const dayNum = parseDay(today);
  const d = new Date(dayNum * 86_400_000);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  d.setUTCFullYear(year - 1);
  d.setUTCMonth(month);
  d.setUTCDate(1);
  return formatDay(Math.floor(d.getTime() / 86_400_000));
}

/**
 * The first date with day of month `dayOfMonth` (1 to 28) strictly after `today`.
 * ("2026-12-22", 15) -> "2027-01-15"; ("2026-12-11", 12) -> "2026-12-12";
 * ("2026-12-12", 12) -> "2027-01-12".
 */
function nextDueDate(today: string, dayOfMonth: number): string {
  const todayDayNum = parseDay(today);
  const todayD = new Date(todayDayNum * 86_400_000);
  const todayDate = todayD.getUTCDate();

  let year = todayD.getUTCFullYear();
  let month = todayD.getUTCMonth();

  if (dayOfMonth <= todayDate) {
    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
  }

  const candidate = new Date(Date.UTC(year, month, dayOfMonth));
  return formatDay(Math.floor(candidate.getTime() / 86_400_000));
}

/**
 * A whole number from `min` to `max`, both included, using one call of `random`.
 */
function randomCents(random: Random, min: number, max: number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

/**
 * Builds an Entry. `description` is the payee's text, a space, then the date's month and day
 * as four digits ("2026-04-12" -> "... 0412"). `merchant` is payee.merchant.
 */
function makeEntry(
  date: string,
  accountId: string,
  amountCents: number,
  payee: Payee,
  category: Category,
): Entry {
  const suffix = `${date.slice(5, 7)}${date.slice(8)}`;
  return {
    date,
    accountId,
    amountCents,
    description: `${payee.text} ${suffix}`,
    merchant: payee.merchant,
    category,
  };
}

/**
 * Money moving between two of the user's accounts: two entries (made with makeEntry) on the
 * same date with the same payee and category, first -amountCents on `fromId`, then
 * +amountCents on `toId`. `amountCents` is positive.
 */
function pairEntries(
  date: string,
  fromId: string,
  toId: string,
  amountCents: number,
  payee: Payee,
  category: Category,
): Entry[] {
  return [
    makeEntry(date, fromId, -amountCents, payee, category),
    makeEntry(date, toId, amountCents, payee, category),
  ];
}

/**
 * The CHECKING income and bills falling on `date` (none on most days). Amounts in cents;
 * money out is negative. Ranges are inclusive and use randomCents.
 * - every 14 days counted from FIRST_PAYDAY, before and after it: +235000, payroll, "income"
 * - April 10: +81200, taxRefund, "income"
 * - 1st: -165000, rent, "housing"
 * - 8th: -(8500..16000), electricity, "utilities"
 * - 10th: -4000, water, "utilities"
 * - 14th: -6500, internet, "utilities"
 * - 18th: -4500, phone, "utilities"
 * - 9th: -12800, carInsurance, "insurance"
 * - every Saturday: -(9000..14500), checkingGrocer, "groceries"
 */
function checkingEntries(date: string, random: Random): Entry[] {
  const entries: Entry[] = [];
  const dayNum = parseDay(date);
  const firstPaydayNum = parseDay(FIRST_PAYDAY);
  const dow = new Date(dayNum * DAY_MS).getUTCDay();
  const dayOfMonth = Number(date.slice(8));

  // Payday: every 14 days from FIRST_PAYDAY
  if ((dayNum - firstPaydayNum) % 14 === 0) {
    entries.push(makeEntry(date, CHECKING, 235000, PAYEES.payroll, "income"));
  }

  // April 10: tax refund
  if (date.endsWith("-04-10")) {
    entries.push(makeEntry(date, CHECKING, 81200, PAYEES.taxRefund, "income"));
  }

  // 1st: rent
  if (dayOfMonth === 1) {
    entries.push(makeEntry(date, CHECKING, -165000, PAYEES.rent, "housing"));
  }

  // 8th: electricity (random range)
  if (dayOfMonth === 8) {
    entries.push(makeEntry(date, CHECKING, -randomCents(random, 8500, 16000), PAYEES.electricity, "utilities"));
  }

  // 10th: water
  if (dayOfMonth === 10) {
    entries.push(makeEntry(date, CHECKING, -4000, PAYEES.water, "utilities"));
  }

  // 14th: internet
  if (dayOfMonth === 14) {
    entries.push(makeEntry(date, CHECKING, -6500, PAYEES.internet, "utilities"));
  }

  // 18th: phone
  if (dayOfMonth === 18) {
    entries.push(makeEntry(date, CHECKING, -4500, PAYEES.phone, "utilities"));
  }

  // 9th: car insurance
  if (dayOfMonth === 9) {
    entries.push(makeEntry(date, CHECKING, -12800, PAYEES.carInsurance, "insurance"));
  }

  // Saturday: groceries (random range)
  if (dow === 6) {
    entries.push(makeEntry(date, CHECKING, -randomCents(random, 9000, 14500), PAYEES.checkingGrocer, "groceries"));
  }

  return entries;
}

/**
 * The payments from CHECKING to other accounts falling on `date`, each made with pairEntries.
 * - 16th: 40000 to SAVINGS, savingsTransfer, "transfer"
 * - 15th: 140000 to CARD, cardPayment, "card_payment"
 * - 5th: 32500 to AUTO_LOAN, autoPayment, "loan_payment"
 * - 12th: 11000 to STUDENT_LOAN, studentPayment, "loan_payment"
 */
function paymentEntries(date: string): Entry[] {
  const dayOfMonth = Number(date.slice(8));
  const entries: Entry[] = [];

  if (dayOfMonth === 16) {
    entries.push(...pairEntries(date, CHECKING, SAVINGS, 40000, PAYEES.savingsTransfer, "transfer"));
  }
  if (dayOfMonth === 15) {
    entries.push(...pairEntries(date, CHECKING, CARD, 140000, PAYEES.cardPayment, "card_payment"));
  }
  if (dayOfMonth === 5) {
    entries.push(...pairEntries(date, CHECKING, AUTO_LOAN, 32500, PAYEES.autoPayment, "loan_payment"));
  }
  if (dayOfMonth === 12) {
    entries.push(...pairEntries(date, CHECKING, STUDENT_LOAN, 11000, PAYEES.studentPayment, "loan_payment"));
  }

  return entries;
}

/**
 * The CARD purchases and refund falling on `date`. Purchases are negative. Ranges are
 * inclusive and use randomCents.
 * - every Wednesday: -(6000..11000), cardGrocer, "groceries"
 * - every Tuesday, Friday and Sunday: -(1200..4500), dining, "dining"
 * - one more dining purchase of the same range when `date` equals `today`, whatever the weekday
 *   (so a Tuesday `today` has two)
 * - every Monday: -(3200..5200), fuel, "transport"
 * - 3rd: -1599, streaming, "subscriptions"
 * - 11th: -1099, music, "subscriptions"
 * - 2nd: -3500, gym, "subscriptions"
 * - 6th, 17th and 24th: -(2500..12000), shopping, "shopping"
 * - the date 45 days before `today`: +3850, shoppingRefund, "shopping"
 * - 13th: -(1200..4800), pharmacy, "health"
 * - 7th and 21st: -(2000..5000), entertainment, "entertainment"
 */
function cardEntries(date: string, today: string, random: Random): Entry[] {
  const entries: Entry[] = [];
  const dayNum = parseDay(date);
  const dow = new Date(dayNum * DAY_MS).getUTCDay();
  const dayOfMonth = Number(date.slice(8));
  const refundDate = formatDay(parseDay(today) - 45);

  // Every Wednesday (3): groceries
  if (dow === 3) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 6000, 11000), PAYEES.cardGrocer, "groceries"));
  }

  // Every Tuesday (2), Friday (5), Sunday (0): dining
  if (dow === 2 || dow === 5 || dow === 0) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 1200, 4500), PAYEES.dining, "dining"));
  }

  // Extra dining on `today` regardless of weekday
  if (date === today) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 1200, 4500), PAYEES.dining, "dining"));
  }

  // Every Monday (1): fuel
  if (dow === 1) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 3200, 5200), PAYEES.fuel, "transport"));
  }

  // 3rd: streaming
  if (dayOfMonth === 3) {
    entries.push(makeEntry(date, CARD, -1599, PAYEES.streaming, "subscriptions"));
  }

  // 11th: music
  if (dayOfMonth === 11) {
    entries.push(makeEntry(date, CARD, -1099, PAYEES.music, "subscriptions"));
  }

  // 2nd: gym
  if (dayOfMonth === 2) {
    entries.push(makeEntry(date, CARD, -3500, PAYEES.gym, "subscriptions"));
  }

  // 6th, 17th, 24th: shopping
  if (dayOfMonth === 6 || dayOfMonth === 17 || dayOfMonth === 24) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 2500, 12000), PAYEES.shopping, "shopping"));
  }

  // 45 days before today: shopping refund
  if (date === refundDate) {
    entries.push(makeEntry(date, CARD, 3850, PAYEES.shoppingRefund, "shopping"));
  }

  // 13th: pharmacy
  if (dayOfMonth === 13) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 1200, 4800), PAYEES.pharmacy, "health"));
  }

  // 7th and 21st: entertainment
  if (dayOfMonth === 7 || dayOfMonth === 21) {
    entries.push(makeEntry(date, CARD, -randomCents(random, 2000, 5000), PAYEES.entertainment, "entertainment"));
  }

  return entries;
}

/**
 * The interest falling on `date`, given each account's posted balance just before it.
 * Each amount is Math.round(Math.abs(balance) * annualPercent / 1200).
 * - 20th: CARD at 22.99; 5th: AUTO_LOAN at 6.9; 12th: STUDENT_LOAN at 5.5. Only when the
 *   balance is below 0. Negative amount, interestCharged, "interest".
 * - 28th: SAVINGS at 4. Only when the balance is above 0. Positive amount, interestPaid, "income".
 * No entry when the amount rounds to 0.
 */
function interestEntries(date: string, balances: Record<string, number>): Entry[] {
  const entries: Entry[] = [];
  const dayOfMonth = Number(date.slice(8));

  if (dayOfMonth === 20) {
    const balance = balances[CARD];
    if (balance !== undefined && balance < 0) {
      const amount = Math.round(Math.abs(balance) * 22.99 / 1200);
      if (amount > 0) {
        entries.push(makeEntry(date, CARD, -amount, PAYEES.interestCharged, "interest"));
      }
    }
  }

  if (dayOfMonth === 5) {
    const balance = balances[AUTO_LOAN];
    if (balance !== undefined && balance < 0) {
      const amount = Math.round(Math.abs(balance) * 6.9 / 1200);
      if (amount > 0) {
        entries.push(makeEntry(date, AUTO_LOAN, -amount, PAYEES.interestCharged, "interest"));
      }
    }
  }

  if (dayOfMonth === 12) {
    const balance = balances[STUDENT_LOAN];
    if (balance !== undefined && balance < 0) {
      const amount = Math.round(Math.abs(balance) * 5.5 / 1200);
      if (amount > 0) {
        entries.push(makeEntry(date, STUDENT_LOAN, -amount, PAYEES.interestCharged, "interest"));
      }
    }
  }

  if (dayOfMonth === 28) {
    const balance = balances[SAVINGS];
    if (balance !== undefined && balance > 0) {
      const amount = Math.round(Math.abs(balance) * 4 / 1200);
      if (amount > 0) {
        entries.push(makeEntry(date, SAVINGS, amount, PAYEES.interestPaid, "income"));
      }
    }
  }

  return entries;
}

/**
 * True only for a CARD purchase (accountId CARD, amountCents below 0, category not
 * "interest") dated `today` or the day before.
 */
function isPending(entry: Entry, today: string): boolean {
  if (entry.accountId !== CARD) return false;
  if (entry.amountCents >= 0) return false;
  if (entry.category === "interest") return false;
  const entryDay = parseDay(entry.date);
  const todayDay = parseDay(today);
  return entryDay === todayDay || entryDay === todayDay - 1;
}

/**
 * Turns entries (already in date order) into transactions with ids "sample-txn-0001" upward
 * (at least four digits), in the same order. `pending` comes from isPending and
 * pendingTransactionId is null. Transaction objects have no `category` field. Every
 * transaction gets labels[id] = { category, setBy: "agent" }, except pending ones and
 * "shopping" ones.
 */
function toRecords(
  entries: Entry[],
  today: string,
): { transactions: Transaction[]; labels: Record<string, Label> } {
  const transactions: Transaction[] = [];
  const labels: Record<string, Label> = {};

  for (const [i, entry] of entries.entries()) {
    const pending = isPending(entry, today);
    const txnId = `sample-txn-${String(i + 1).padStart(4, "0")}`;

    const txn: Transaction = {
      id: txnId,
      accountId: entry.accountId,
      date: entry.date,
      amountCents: entry.amountCents,
      description: entry.description,
      merchant: entry.merchant,
      pending,
      pendingTransactionId: null,
    };

    transactions.push(txn);

    if (!pending && entry.category !== "shopping") {
      labels[txnId] = { category: entry.category, setBy: "agent" };
    }
  }

  return { transactions, labels };
}

/**
 * The five accounts, in this order, with balanceCents taken from `balances` by id.
 * creditLimitCents is 1000000 on the card and null elsewhere. institution is
 * "Lakeside Credit Union" for checking and savings, "Summit Card Services" for the card,
 * "Meadow Lending" for both loans.
 * CHECKING "Everyday Checking" checking; SAVINGS "Rainy Day Savings" savings;
 * CARD "Rewards Card" credit; STUDENT_LOAN "Student Loan" loan; AUTO_LOAN "Auto Loan" loan.
 */
function sampleAccounts(balances: Record<string, number>): Account[] {
  return [
    {
      id: CHECKING,
      name: "Everyday Checking",
      institution: "Lakeside Credit Union",
      type: "checking",
      balanceCents: balances[CHECKING]!,
      creditLimitCents: null,
    },
    {
      id: SAVINGS,
      name: "Rainy Day Savings",
      institution: "Lakeside Credit Union",
      type: "savings",
      balanceCents: balances[SAVINGS]!,
      creditLimitCents: null,
    },
    {
      id: CARD,
      name: "Rewards Card",
      institution: "Summit Card Services",
      type: "credit",
      balanceCents: balances[CARD]!,
      creditLimitCents: 1000000,
    },
    {
      id: STUDENT_LOAN,
      name: "Student Loan",
      institution: "Meadow Lending",
      type: "loan",
      balanceCents: balances[STUDENT_LOAN]!,
      creditLimitCents: null,
    },
    {
      id: AUTO_LOAN,
      name: "Auto Loan",
      institution: "Meadow Lending",
      type: "loan",
      balanceCents: balances[AUTO_LOAN]!,
      creditLimitCents: null,
    },
  ];
}

/**
 * Three liabilities, in this order; due dates come from nextDueDate.
 * CARD: aprPercent 22.99, minimumPaymentCents 15000, due on the 15th.
 * STUDENT_LOAN: aprPercent 5.5, minimumPaymentCents 11000, due on the 12th.
 * AUTO_LOAN: aprPercent, minimumPaymentCents and nextPaymentDueDate all null.
 */
function sampleLiabilities(today: string): Liability[] {
  return [
    {
      accountId: CARD,
      aprPercent: 22.99,
      minimumPaymentCents: 15000,
      nextPaymentDueDate: nextDueDate(today, 15),
    },
    {
      accountId: STUDENT_LOAN,
      aprPercent: 5.5,
      minimumPaymentCents: 11000,
      nextPaymentDueDate: nextDueDate(today, 12),
    },
    {
      accountId: AUTO_LOAN,
      aprPercent: null,
      minimumPaymentCents: null,
      nextPaymentDueDate: null,
    },
  ];
}

/**
 * A year of made-up finances from coverageStart(today) through `today`, nothing later.
 * Pure: no clock, disk or Math.random; the same `today` gives deeply equal output. An invalid
 * date throws parseDay's RangeError (call parseDay(today) first).
 *
 * Use one createRandom(SEED) for everything, and start balances as a copy of
 * OPENING_BALANCES (never change the constant). For each day in order:
 * 1. interestEntries(date, balances) using the balances at the start of the day,
 * 2. then checkingEntries, paymentEntries, cardEntries,
 * and for each of those entries, in that order, keep it and add its amount to its account's
 * balance unless isPending. Then return accounts from sampleAccounts(balances), liabilities
 * from sampleLiabilities(today), and transactions and labels from toRecords.
 */
export function generateSampleData(today: string): SampleData {
  parseDay(today);

  const random = createRandom(SEED);
  const balances = { ...OPENING_BALANCES };
  const start = coverageStart(today);

  const allEntries: Entry[] = [];
  let dayNum = parseDay(start);
  const todayNum = parseDay(today);

  while (dayNum <= todayNum) {
    const date = formatDay(dayNum);

    // Collect all entries for this day in order
    const dayEntries = [
      ...interestEntries(date, balances),
      ...checkingEntries(date, random),
      ...paymentEntries(date),
      ...cardEntries(date, today, random),
    ];

    allEntries.push(...dayEntries);

    // Update balances for non-pending entries
    for (const entry of dayEntries) {
      if (!isPending(entry, today)) {
        balances[entry.accountId] = balances[entry.accountId]! + entry.amountCents;
      }
    }

    dayNum++;
  }

  const { transactions, labels } = toRecords(allEntries, today);

  return {
    accounts: sampleAccounts(balances),
    liabilities: sampleLiabilities(today),
    transactions,
    labels,
  };
}

/** Writes BUDGETS_FILE and GOALS_FILE of data set directory `dir` as {} with writeDataFile. */
async function clearPlans(dir: string): Promise<void> {
  await writeDataFile(dir, BUDGETS_FILE, {});
  await writeDataFile(dir, GOALS_FILE, {});
}

/**
 * Writes DEBT_INPUTS_FILE of data set directory `dir` as DEBT_INPUTS_FILE.empty() with
 * writeDataFile (so a damaged file is replaced).
 */
async function clearDebtInputs(dir: string): Promise<void> {
  await writeDataFile(dir, DEBT_INPUTS_FILE, DEBT_INPUTS_FILE.empty());
}

/**
 * Deletes every saved metric of data set directory `dir`: deleteMetric for each id from
 * listMetricIds (so damaged ones too, and no other file).
 */
async function clearMetrics(dir: string): Promise<void> {
  const ids = await listMetricIds(dir);
  for (const id of ids) {
    await deleteMetric(dir, id);
  }
}

/**
 * Generates the data for `today` (before touching the disk, so an invalid date changes
 * nothing) and writes it to dataSetDir(dataDir, "sample"):
 * 1. removes the transactions/<month>.jsonl files already there (the months from
 *    listTransactionMonths) and no other file,
 * 2. writes ACCOUNTS_FILE, LIABILITIES_FILE, LABELS_FILE, RULES_FILE as {}, RECEIPTS_FILE and CATEGORIES_FILE as [] with
 *    writeDataFile, BUDGETS_FILE and GOALS_FILE as {} with clearPlans, and DEBT_INPUTS_FILE with clearDebtInputs,
 * 3. writes each month's transactions with writeTransactions,
 * 4. deletes the sample set's waiting proposals: deleteProposal for each id from
 *    listProposalIds (so damaged ones too, and no other file),
 * 5. deletes the sample set's charts: deleteChart for each id from listChartIds (so damaged ones
 *    too, and no other file),
 * 6. deletes the sample set's metrics with clearMetrics.
 * Touches nothing outside the sample directory. Resolves to the generated data.
 */
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  const data = generateSampleData(today);
  const dir = dataSetDir(dataDir, "sample");

  // 1. Remove old transaction month files in the sample set
  const oldMonths = await listTransactionMonths(dir);
  for (const month of oldMonths) {
    await rm(join(dir, "transactions", month + ".jsonl"));
  }

  // 2. Write data files
  await writeDataFile(dir, ACCOUNTS_FILE, data.accounts);
  await writeDataFile(dir, LIABILITIES_FILE, data.liabilities);
  await writeDataFile(dir, LABELS_FILE, data.labels);
  await writeDataFile(dir, RULES_FILE, {});
  await writeDataFile(dir, RECEIPTS_FILE, []);
  await writeDataFile(dir, CATEGORIES_FILE, []);
  await clearPlans(dir);
  await clearDebtInputs(dir);

  // 3. Write each month's transactions
  const monthMap: Record<string, Transaction[]> = {};
  for (const txn of data.transactions) {
    const month = txn.date.slice(0, 7);
    if (!monthMap[month]) {
      monthMap[month] = [];
    }
    monthMap[month].push(txn);
  }

  for (const [month, list] of Object.entries(monthMap)) {
    await writeTransactions(dir, month, list);
  }

  // 4. Delete the sample set's waiting proposals
  const proposalIds = await listProposalIds(dir);
  for (const id of proposalIds) {
    await deleteProposal(dir, id);
  }

  // 5. Delete the sample set's charts
  const chartIds = await listChartIds(dir);
  for (const id of chartIds) {
    await deleteChart(dir, id);
  }

  // 6. Delete the sample set's metrics
  await clearMetrics(dir);

  return data;
}
