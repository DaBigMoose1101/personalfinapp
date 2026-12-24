// How much can still be spent until the next payday, and every number behind it.
import { formatCents } from "@finapp/shared/money";
import type { LimitItem, SpendingLimit, SpendingLimitResult } from "@finapp/shared/spending-limit";
import type { ReactElement } from "react";
import { formatDay } from "./format.ts";

const KINDS: Record<LimitItem["kind"], string> = {
  income: "Income",
  bill: "Bill",
  debt: "Debt payment",
  savings: "Savings",
};

/** 1 gives "1 day", any other number n gives "n days". */
const days = (n: number): string => (n === 1 ? "1 day" : `${n} days`);

// FACTORY:BEGIN limit-summary
/**
 * The headline, as a fragment, in this order:
 * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
 *   when daysLeft < 7 the sentence is instead
 *   `You can spend $80.00 a day, or $240.00 until your next payday.` (second amount: perWeekCents);
 *   daysLeft of exactly 7 says "a week";
 * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>;
 * - <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
 * Each sentence is one string. payer is bank text: only ever React text.
 */
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-summary

// FACTORY:BEGIN limit-numbers
/**
 * A fragment of:
 * - <h3>The numbers behind it</h3>
 * - <div className="table-scroll" tabIndex={0}> with <table aria-label="The numbers behind it">:
 *   a <thead> row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; a
 *   <tbody> with six rows, each <th scope="row">label</th><td className="amount">value</td>:
 *   "Expected income" formatCents(incomeCents); "Bills" formatCents(-billsCents);
 *   "Debt payments" formatCents(-debtCents); "Savings" formatCents(-savingsCents);
 *   "Already spent" formatCents(-spentCents); "Left to spend" formatCents(leftCents).
 *   (formatCents shows -0 as "$0.00".)
 * - below it <p>{`Left to spend is divided by ${days(daysLeft)}.`}</p> (one string)
 */
function LimitNumbers({ limit }: { limit: SpendingLimit }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-numbers

// FACTORY:BEGIN limit-counted
/**
 * A fragment of:
 * - <h3>What is counted this pay period</h3>
 * - <div className="table-scroll" tabIndex={0}> with <table aria-label="What is counted this pay period">:
 *   a <thead> row of <th scope="col">: Date, Name, Type, Status, Amount (Amount has
 *   className="amount"); a <tbody> with one <tr> per item, in order (key: its index):
 *   <th scope="row" className="date">formatDay(date)</th>, <td className="name-cell">{name}</td>,
 *   <td>KINDS[kind]</td>, <td>"Expected" if expected else "Done"</td>,
 *   <td className="amount">: formatCents(amountCents) for "income", formatCents(-amountCents) for
 *   every other kind</td>.
 * Names are bank text: only ever React text. No inline styles.
 */
function LimitItems({ items }: { items: LimitItem[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-counted

// FACTORY:BEGIN limit-section
/**
 * <section aria-labelledby="spending-limit-heading"> with
 * <h2 id="spending-limit-heading">Spending limit</h2> and then:
 * - if result.limit and result.asOf are not null, in order: <LimitSummary asOf limit />,
 *   <LimitNumbers limit />, <LimitItems items={limit.items} />, <h3>What this limit assumes</h3>
 *   and a <ul> with one <li> per assumption (key: the text; never hidden or in <details>);
 * - else <p>A spending limit needs income that repeats, such as a paycheck.</p>
 */
export function SpendingLimitSection({ result }: { result: SpendingLimitResult }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-section
