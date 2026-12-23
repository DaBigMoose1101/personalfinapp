import type { MonthlyCashFlow } from "@finapp/shared/cash-flow";
import { formatCents } from "@finapp/shared/money";
import type { ReactElement } from "react";
import { formatMonth } from "./format.ts";

// FACTORY:BEGIN cash-flow-section
/**
 * Money in and out per month, one row per item of `cashFlow`, in the given order:
 * <section aria-labelledby="cash-flow-heading">
 *   <h2 id="cash-flow-heading">Money in and out</h2>
 *   <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Money in and out">
 *       a <thead> row of <th scope="col">: Month, In, Out, Net (the last three className "amount")
 *       a <tbody> with one <tr> per month (key: month): <th scope="row">, then three
 *       <td className="amount"> with formatCents of inCents, outCents and netCents
 * The row header is formatMonth(month), followed by " (so far)" when `month` is the current
 * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).
 * No inline styles.
 */
export function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END cash-flow-section
