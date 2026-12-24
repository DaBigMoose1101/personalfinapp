// How much is left to spend per day and per week until the next payday, following the "Spending
// limit" rule in docs/architecture.md. Pure: nothing is stored, nothing reads the clock, and no
// input is changed. Money is integer cents and never -0. Only types from schemas, so the web
// bundle has no zod.
import { dayDate, dayNumber, detectItems, otherSpending, recurringDates, type DetectedItem } from "./forecast.ts";
import { formatCents } from "./money.ts";
import type { DataSet } from "./reports.ts";

export type LimitItem = {
  date: string;
  /** Bank text, cleaned. */
  name: string;
  kind: "income" | "bill" | "debt" | "savings";
  /** Always positive. */
  amountCents: number;
  /** False: already happened; true: still to come. */
  expected: boolean;
};
export type SpendingLimit = {
  /** Name of the income that sets the pay period (bank text). */
  payer: string;
  /** Its last payday. */
  periodStart: string;
  /** Not part of the period. */
  nextPayday: string;
  /** nextPayday - asOf, at least 1. */
  daysLeft: number;
  incomeCents: number;
  billsCents: number;
  debtCents: number;
  savingsCents: number;
  spentCents: number;
  /** May be negative. */
  leftCents: number;
  /** The next three are all at least 0. */
  perDayCents: number;
  perWeekCents: number;
  shortfallCents: number;
  items: LimitItem[];
  assumptions: string[];
};
/** `limit` is null without recurring income. */
export type SpendingLimitResult = { asOf: string | null; limit: SpendingLimit | null };

/** The order of items with the same date. */
const KIND_ORDER: Record<LimitItem["kind"], number> = { income: 0, bill: 1, debt: 2, savings: 3 };

// FACTORY:BEGIN main-income
/**
 * The income that sets the pay period: of the items with direction "in", the one with the largest
 * amountCents; a tie goes to the earlier nextDate, then the smaller name (plain <, not
 * localeCompare). null if there is no "in" item. `found` may be in any order and is not changed.
 */
function mainIncome(found: DetectedItem[]): DetectedItem | null {
  const incomeItems = found.filter(item => item.direction === "in");
  if (incomeItems.length === 0) return null;

  return incomeItems.reduce((best, current) => {
    if (current.amountCents > best.amountCents) return current;
    if (current.amountCents < best.amountCents) return best;
    // Tie: earlier nextDate
    if (current.nextDate < best.nextDate) return current;
    if (current.nextDate > best.nextDate) return best;
    // Tie: smaller name (plain <)
    if (current.name < best.name) return current;
    return best;
  });
}
// FACTORY:END main-income

// FACTORY:BEGIN savings-data
/**
 * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
 * where `transactions` is a new array keeping, in order, only those of data.transactions that have
 * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
 * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
 * safe). Changes none of its inputs.
 */
function savingsData(data: DataSet): DataSet {
  const filteredTransactions = data.transactions.filter(tx => {
    if (tx.amountCents <= 0) return false;
    const account = data.accounts.find(acc => acc.id === tx.accountId);
    if (!account || account.type !== "savings") return false;
    if (!Object.hasOwn(data.labels, tx.id)) return false;
    return data.labels[tx.id]!.category === "transfer";
  });

  return {
    accounts: data.accounts,
    transactions: filteredTransactions,
    labels: {},
  };
}
// FACTORY:END savings-data

// FACTORY:BEGIN limit-items
/**
 * Everything counted this pay period. `found` are the recurring items of all the data, `saved`
 * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
 * item of `found` it is "income" if direction is "in", "debt" if direction is "out" and category is
 * "loan_payment", and "bill" for any other "out". Each item gives, with its name and kind:
 * - one entry with expected false per transaction of data.transactions whose id is in item.ids
 *   and whose date is from periodStart to asOf, both included: that transaction's date and
 *   Math.abs(amountCents) (not the item's usual amount);
 * - one entry with expected true per date of recurringDates(item, asOf, the day before
 *   nextPayday), with the item's amountCents. (recurringDates is empty if that day is not after
 *   asOf.)
 * Each entry has exactly the keys date, name, kind, amountCents, expected. Sorted by date, then
 * kind (KIND_ORDER), then name (plain <), then amountCents ascending. Changes none of its inputs.
 */
function limitItems(
  data: DataSet,
  found: DetectedItem[],
  saved: DetectedItem[],
  periodStart: string,
  asOf: string,
  nextPayday: string,
): LimitItem[] {
  const items: LimitItem[] = [];

  // Helper to determine kind for a found item
  const getFoundKind = (item: DetectedItem): LimitItem["kind"] => {
    if (item.direction === "in") return "income";
    if (item.direction === "out" && item.category === "loan_payment") return "debt";
    return "bill";
  };

  // Helper to add entries for an item
  const addItemEntries = (item: DetectedItem, kind: LimitItem["kind"]) => {
    // Transactions in the period (periodStart to asOf, both inclusive)
    for (const tx of data.transactions) {
      if (item.ids.includes(tx.id) && tx.date >= periodStart && tx.date <= asOf) {
        items.push({
          date: tx.date,
          name: item.name,
          kind,
          amountCents: Math.abs(tx.amountCents),
          expected: false,
        });
      }
    }

    // Recurring dates after asOf up to the day before nextPayday
    const dayBeforeNextPayday = dayDate(dayNumber(nextPayday) - 1);
    const recurring = recurringDates(item, asOf, dayBeforeNextPayday);
    for (const date of recurring) {
      items.push({
        date,
        name: item.name,
        kind,
        amountCents: item.amountCents,
        expected: true,
      });
    }
  };

  // Process found items
  for (const item of found) {
    const kind = getFoundKind(item);
    addItemEntries(item, kind);
  }

  // Process saved items (all are "savings" kind)
  for (const item of saved) {
    addItemEntries(item, "savings");
  }

  // Sort by date, kind (KIND_ORDER), name (plain <), amountCents ascending
  items.sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    const kindCompare = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (kindCompare !== 0) return kindCompare;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return a.amountCents - b.amountCents;
  });

  return items;
}
// FACTORY:END limit-items

// FACTORY:BEGIN later-bills
/**
 * The bills and loan payments due in the 7 days from the next payday: the sum of amountCents over
 * every date of recurringDates(item, asOf, the date 6 days after nextPayday) that is on or after
 * nextPayday, for each item of `found` with direction "out". 0 if there are none. Never -0.
 */
function laterBillsCents(found: DetectedItem[], asOf: string, nextPayday: string): number {
  const sixDaysAfter = dayDate(dayNumber(nextPayday) + 6);
  let total = 0;
  for (const item of found) {
    if (item.direction !== "out") continue;
    const dates = recurringDates(item, asOf, sixDaysAfter);
    for (const date of dates) {
      if (date >= nextPayday) {
        total += item.amountCents;
      }
    }
  }
  return total || 0;
}
// FACTORY:END later-bills

// FACTORY:BEGIN limit-assumptions
/**
 * The assumptions as sentences, in this order, amounts from formatCents:
 * 1. "Counts only recurring income, not gifts, bonuses from others or tax refunds."
 * 2. "Expects bills and income still to come at their usual amounts."
 * 3. "Counts card purchases on the day they are made, so card payments aren't taken off."
 * 4. Only if the balanceCents of the "credit" accounts sum to less than 0:
 *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus
 *    that sum; loan accounts don't count)
 * 5. "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside."
 * 6. Only if laterCents > 0: `Doesn't set money aside for $L in bills and loan payments due in the
 *    7 days from your next payday.` (L is laterCents)
 * 7. "Doesn't look at your account balances."
 * formatCents already includes the "$".
 */
function limitAssumptions(data: DataSet, laterCents: number): string[] {
  const assumptions: string[] = [
    "Counts only recurring income, not gifts, bonuses from others or tax refunds.",
    "Expects bills and income still to come at their usual amounts.",
    "Counts card purchases on the day they are made, so card payments aren't taken off.",
  ];

  const creditSum = data.accounts
    .filter(acc => acc.type === "credit")
    .reduce((sum, acc) => sum + acc.balanceCents, 0);
  if (creditSum < 0) {
    assumptions.push(`You owe ${formatCents(-creditSum)} on credit cards now. Paying that down would leave less to spend.`);
  }

  assumptions.push("Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.");

  if (laterCents > 0) {
    assumptions.push(`Doesn't set money aside for ${formatCents(laterCents)} in bills and loan payments due in the 7 days from your next payday.`);
  }

  assumptions.push("Doesn't look at your account balances.");

  return assumptions;
}
// FACTORY:END limit-assumptions

// FACTORY:BEGIN spending-limit
/**
 * The spending limit. data.labels holds effective labels. Changes none of its inputs.
 * 1. asOf is the newest transaction date (never the clock). No transactions:
 *    { asOf: null, limit: null }.
 * 2. found = detectItems(data, asOf); income = mainIncome(found). If null: { asOf, limit: null }.
 * 3. payer = income.name, periodStart = income.lastDate, nextPayday = income.nextDate,
 *    daysLeft = dayNumber(nextPayday) - dayNumber(asOf). The period is periodStart to the day
 *    before nextPayday, both included.
 * 4. saved = detectItems(savingsData(data), asOf).
 * 5. items = limitItems(data, found, saved, periodStart, asOf, nextPayday).
 * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by
 *    kind ("income", "bill", "debt", "savings"). spentCents = otherSpending(data, a Set of the ids
 *    of all items of found, periodStart, asOf).
 *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.
 * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
 *    perWeekCents = perDayCents * Math.min(7, daysLeft);
 *    shortfallCents = Math.max(0, -leftCents).
 * 8. assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday)).
 * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the
 * keys of SpendingLimit.
 */
export function spendingLimit(data: DataSet): SpendingLimitResult {
  // Step 1: asOf is the newest transaction date
  if (data.transactions.length === 0) {
    return { asOf: null, limit: null };
  }
  const asOf = data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0]!.date);

  // Step 2: detect items and find main income
  const found = detectItems(data, asOf);
  const income = mainIncome(found);
  if (income === null) {
    return { asOf, limit: null };
  }

  // Step 3: payer, periodStart, nextPayday, daysLeft
  const payer = income.name;
  const periodStart = income.lastDate;
  const nextPayday = income.nextDate;
  const daysLeft = dayNumber(nextPayday) - dayNumber(asOf);

  // Step 4: savings data
  const saved = detectItems(savingsData(data), asOf);

  // Step 5: limit items
  const items = limitItems(data, found, saved, periodStart, asOf, nextPayday);

  // Step 6: sums by kind
  const incomeCents = items.filter(i => i.kind === "income").reduce((s, i) => s + i.amountCents, 0);
  const billsCents = items.filter(i => i.kind === "bill").reduce((s, i) => s + i.amountCents, 0);
  const debtCents = items.filter(i => i.kind === "debt").reduce((s, i) => s + i.amountCents, 0);
  const savingsCents = items.filter(i => i.kind === "savings").reduce((s, i) => s + i.amountCents, 0);

  const recurringIds = new Set(found.flatMap(item => item.ids));
  const spentCents = otherSpending(data, recurringIds, periodStart, asOf);

  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;

  // Step 7: perDayCents, perWeekCents, shortfallCents
  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
  const perWeekCents = perDayCents * Math.min(7, daysLeft);
  const shortfallCents = Math.max(0, -leftCents);

  // Step 8: assumptions
  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday));

  return {
    asOf,
    limit: {
      payer,
      periodStart,
      nextPayday,
      daysLeft,
      incomeCents,
      billsCents,
      debtCents,
      savingsCents,
      spentCents,
      leftCents,
      perDayCents,
      perWeekCents,
      shortfallCents,
      items,
      assumptions,
    },
  };
}
// FACTORY:END spending-limit
