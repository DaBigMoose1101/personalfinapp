// This week's budget, what was spent and what is left, as the first thing on Home.
import { formatCents } from "@finapp/shared/money";
import type { WeeklyBudget } from "@finapp/shared/weekly-budget";
import type { ReactElement } from "react";
import { formatDay, formatMonth } from "./format.ts";

// FACTORY:BEGIN glance-table
/**
 * <div className="table-scroll" tabIndex={0}> holding <table aria-label="At a glance">: a <thead>
 * row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; and a <tbody> of
 * rows, each <th scope="row">label</th><td className="amount">value</td>, in this order:
 * 1. "Budget this week": formatCents(budget.budgetCents), or the text None when week.budget is
 *    null. Always shown.
 * 2. "Spent so far": formatCents(week.spentCents). Always shown.
 * 3. Only with a budget: "Left this week", or "Over budget" if remainingCents < 0; the value is
 *    formatCents(Math.abs(remainingCents)). Exactly 0 is "Left this week" with "$0.00".
 * 4. Only with a budget and shortfallCents > 0: `Short for ${formatMonth(week.month)}` (one
 *    string): formatCents(shortfallCents).
 * No inline styles. Throws nothing.
 */
function GlanceTable({ week }: { week: WeeklyBudget }): ReactElement {
  const { budget, spentCents } = week;

  const rows: { label: string; value: string }[] = [
    {
      label: "Budget this week",
      value: budget ? formatCents(budget.budgetCents) : "None",
    },
    {
      label: "Spent so far",
      value: formatCents(spentCents),
    },
  ];

  if (budget) {
    const { remainingCents, shortfallCents } = budget;
    rows.push({
      label: remainingCents < 0 ? "Over budget" : "Left this week",
      value: formatCents(Math.abs(remainingCents)),
    });

    if (shortfallCents > 0) {
      rows.push({
        label: `Short for ${formatMonth(week.month)}`,
        value: formatCents(shortfallCents),
      });
    }
  }

  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="At a glance">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="amount">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <th scope="row">{row.label}</th>
              <td className="amount">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
// FACTORY:END glance-table

// FACTORY:BEGIN glance-section
/**
 * <section aria-labelledby="glance-heading"> with <h2 id="glance-heading">At a glance</h2>, then
 * in this order (each sentence is ONE string, so one text node; dates with formatDay):
 * 1. <p>: "This week: Dec 28, 2026 to Dec 31, 2026." or, when firstDate === lastDate, "This week:
 *    Mar 1, 2026.". When fewer than 7 days are covered (firstDate to lastDate, both included) the
 *    same string continues with " Only the days in December 2026 count." (formatMonth(month)).
 *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.
 * 2. <GlanceTable week={week} />
 * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,
 *    because it needs income that repeats, such as a paycheck.</p>
 * 4. <p className="note">: "Newest bank data: Dec 30, 2026."; when newestDate < firstDate the
 *    same string continues with " Nothing from this week has arrived yet, so the amount spent may
 *    be too low.". When newestDate is null the whole text is "No transactions yet.".
 * No inline styles. Throws nothing.
 */
export function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {
  const { firstDate, lastDate, month, newestDate, budget } = week;

  // Calculate number of days covered (both inclusive, UTC)
  const firstDay = Date.parse(firstDate);
  const lastDay = Date.parse(lastDate);
  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;

  // Paragraph 1: week date range
  let weekText: string;
  if (firstDate === lastDate) {
    weekText = `This week: ${formatDay(firstDate)}.`;
  } else {
    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;
  }
  if (dayCount < 7) {
    weekText += ` Only the days in ${formatMonth(month)} count.`;
  }

  // Paragraph 4: newest bank data
  let noteText: string;
  if (newestDate === null) {
    noteText = "No transactions yet.";
  } else {
    noteText = `Newest bank data: ${formatDay(newestDate)}.`;
    if (newestDate < firstDate) {
      noteText += " Nothing from this week has arrived yet, so the amount spent may be too low.";
    }
  }

  return (
    <section aria-labelledby="glance-heading">
      <h2 id="glance-heading">At a glance</h2>
      <p>{weekText}</p>
      <GlanceTable week={week} />
      {budget === null && newestDate !== null && (
        <p>
          There is no weekly budget, because it needs income that repeats, such as a paycheck.
        </p>
      )}
      <p className="note">{noteText}</p>
    </section>
  );
}
// FACTORY:END glance-section
