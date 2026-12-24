// Where costs could be cut, and about how much each cut would save a month.
import type { CostCut, CostCuts } from "@finapp/shared/cost-cuts";
import { formatCents } from "@finapp/shared/money";
import type { ReactElement } from "react";
import { formatMonth } from "./format.ts";

// FACTORY:BEGIN cut-title
/**
 * What to cut, as one string: kind "subscription" gives `Cancel ${name}` (for example
 * "Cancel Streamhaven"); "category" gives `Spend less on ${category}, as in ${formatMonth(lowestMonth)}`
 * (for example "Spend less on dining, as in February 2026"; the category stays lowercase); "fees"
 * gives "Avoid fees". name is not null for a subscription and lowestMonth is not null for a
 * category. The name is bank text: returned unchanged.
 */
function cutTitle(cut: CostCut): string {
  switch (cut.kind) {
    case "subscription":
      return `Cancel ${cut.name}`;
    case "category":
      return `Spend less on ${cut.category}, as in ${formatMonth(cut.lowestMonth!)}`;
    case "fees":
      return "Avoid fees";
  }
}
// FACTORY:END cut-title

// FACTORY:BEGIN cuts-table
/**
 * <div className="table-scroll" tabIndex={0}> holding <table aria-label="Ways to cut costs">:
 * a <thead> row of <th scope="col">: What to cut, Now, After, Saves (the last three have
 * className="amount"); a <tbody> with one <tr> per cut, in order (key: its index): first
 * <th scope="row" className="name-cell">{cutTitle(cut)}</th>, then three <td className="amount">:
 * formatCents of currentCents, targetCents and savingCents. Names are bank text: only ever React
 * text, never HTML. No inline styles.
 */
function CutsTable({ cuts }: { cuts: CostCut[] }): ReactElement {
  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="Ways to cut costs">
        <thead>
          <tr>
            <th scope="col">What to cut</th>
            <th scope="col" className="amount">Now</th>
            <th scope="col" className="amount">After</th>
            <th scope="col" className="amount">Saves</th>
          </tr>
        </thead>
        <tbody>
          {cuts.map((cut, index) => (
            <tr key={index}>
              <th scope="row" className="name-cell">{cutTitle(cut)}</th>
              <td className="amount">{formatCents(cut.currentCents)}</td>
              <td className="amount">{formatCents(cut.targetCents)}</td>
              <td className="amount">{formatCents(cut.savingCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
// FACTORY:END cuts-table

// FACTORY:BEGIN cost-cuts-section
/**
 * <section aria-labelledby="cost-cuts-heading"> with
 * <h2 id="cost-cuts-heading">Ways to cut costs</h2> and then, in this order:
 * 1. with cuts (cuts.length > 0): <p className="total">You could save about $76.67 a month.</p>
 *    (formatCents(totalCents)); without: <p>No savings found in your labeled spending.</p>
 * 2. <p className="note">: if months is not empty, `Based on 3 full months, January 2026 to March 2026.`
 *    (months.length, then formatMonth of the first and of the last month); if it is empty,
 *    `Comparing categories and fees needs two full calendar months of transactions.`
 * 3. with cuts: <CutsTable cuts={cuts} />
 * 4. if unlabeledCents > 0: <p>About $20.00 a month of spending has no label, so it isn't looked at.
 *    Label it to improve this list.</p> (formatCents(unlabeledCents); one sentence pair, one space
 *    between them)
 * 5. with cuts: <h3>What these estimates assume</h3> and a <ul> with one <li> per assumption (key:
 *    the text), always visible (never hidden or in <details>).
 * Each sentence of text is one string. Throws nothing.
 */
export function CostCutsSection({ costCuts }: { costCuts: CostCuts }): ReactElement {
  const { cuts, totalCents, unlabeledCents, months, assumptions } = costCuts;
  const hasCuts = cuts.length > 0;

  return (
    <section aria-labelledby="cost-cuts-heading">
      <h2 id="cost-cuts-heading">Ways to cut costs</h2>
      {hasCuts
        ? <p className="total">{`You could save about ${formatCents(totalCents)} a month.`}</p>
        : <p>No savings found in your labeled spending.</p>}
      {months.length > 0
        ? <p className="note">{`Based on ${months.length} full months, ${formatMonth(months[0]!)} to ${formatMonth(months[months.length - 1]!)}.`}</p>
        : <p className="note">Comparing categories and fees needs two full calendar months of transactions.</p>}
      {hasCuts && <CutsTable cuts={cuts} />}
      {unlabeledCents > 0 && (
        <p>{`About ${formatCents(unlabeledCents)} a month of spending has no label, so it isn't looked at. Label it to improve this list.`}</p>
      )}
      {hasCuts && (
        <>
          <h3>What these estimates assume</h3>
          <ul>
            {assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
// FACTORY:END cost-cuts-section
