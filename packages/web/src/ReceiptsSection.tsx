// The receipts the agent found in email that wait for the user. All email text is React text.
import { cleanBankText } from "@finapp/shared/bank-text";
import { formatCents, parseDollars } from "@finapp/shared/money";
import type { OverviewReceiptChoice, OverviewReceiptSuggestion, OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { useEffect, useRef, useState, type FormEvent, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { formatDay } from "./format.ts";

export const BAD_MERCHANT = "Enter a name of 1 to 80 characters.";
export const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";
export const BAD_DATE = "Enter a complete date, such as 2027-06-01.";

type Saving = { saving: boolean; onChange: Change };

// FACTORY:BEGIN receipt-details
/**
 * What both kinds of item show first, as a fragment of <p> elements, each text one string:
 * 1. `<merchant>, <formatCents(amountCents)>, <formatDay(date)>`
 * 2. `From the email "<subject>"`
 * 3. only if receipt.mentionsRefund, <p className="note">:
 *    "This email mentions a refund. Approve only if you were charged."
 * 4. only if receipt.possibleDuplicate, <p className="note">:
 *    "Another receipt has this amount and a nearby date. It may be the same purchase."
 */
export function ReceiptDetails({ receipt }: { receipt: OverviewReceiptSuggestion }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END receipt-details

// FACTORY:BEGIN receipt-suggestion
/**
 * One receipt that matched nothing: <li> with <ReceiptDetails receipt>, then
 * <p>It doesn't count until you approve it.</p>, then either three buttons or the edit form.
 * Follow GoalSuggestion in PlansSection.tsx for editing, focus, errors and `saving` (while saving:
 * aria-disabled="true", never the disabled attribute, and clicks and submits do nothing).
 * `name` below is `<merchant>, <formatCents(amountCents)>`.
 * Buttons: "Approve" (aria-label `Approve receipt <name>`): onChange("/api/receipts/approve",
 * { id, merchant, amount: formatCents(amountCents).slice(1), date }); "Edit" (aria-label `Edit
 * receipt <name>`); "Reject" (aria-label `Reject receipt <name>`): onChange("/api/receipts/reject",
 * { id }).
 * Edit: <form className="plan-form" noValidate> with labels "Merchant" (text input, focused when
 * the form opens), "Amount" (text, inputMode="decimal") and "Date" (type="date"), filled with the
 * current values (amount without "$"), then "Approve with changes" (submit) and "Cancel"
 * (type="button"). Cancel closes, drops the edits and puts focus back on Edit.
 * Submit checks all three, and shows each failed one as <p role="alert" id=...> with the input's
 * aria-invalid="true" and aria-describedby: merchant (trimmed) is empty, longer than 80, equal to
 * "__proto__" or changed by cleanBankText: BAD_MERCHANT; parseDollars(amount) null: BAD_AMOUNT;
 * date empty or the input's validity.badInput: BAD_DATE. All good: onChange(
 * "/api/receipts/approve", { id, merchant: trimmed, amount: trimmed, date }). The form stays open.
 */
export function ReceiptSuggestionItem({ receipt, saving, onChange }: Saving & { receipt: OverviewReceiptSuggestion }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END receipt-suggestion

// FACTORY:BEGIN receipt-choice
/**
 * One receipt that matches several transactions: <li> with <ReceiptDetails receipt>, then
 * <p>Which transaction is this?</p>, then a <ul> with one <li key={transaction.id}> per id of
 * receipt.candidateIds found in `transactions` (in candidateIds order; unknown ids are skipped):
 * a <span> with the one string `<formatDay(date)>, <label>, <account>` and a
 * <button type="button"> "This one" with aria-label `This one: <label>, <formatDay(date)>,
 * <account>`. <label> is merchant; if null, description; if that is "" too, "No description".
 * <account> is the name of the account with that accountId, or "Unknown account". Click:
 * onChange("/api/receipts/attach", { id: receipt.id, transactionId: transaction.id }).
 * After the <ul>: "None of these" (aria-label `None of these: <merchant>,
 * <formatCents(amountCents)>`): onChange("/api/receipts/unmatch", { id }); and "Reject"
 * (aria-label `Reject receipt <merchant>, <formatCents(amountCents)>`):
 * onChange("/api/receipts/reject", { id }). While `saving` every button has aria-disabled="true"
 * (never disabled) and does nothing.
 */
export function ReceiptChoiceItem({
  receipt,
  transactions,
  accounts,
  saving,
  onChange,
}: Saving & { receipt: OverviewReceiptChoice; transactions: OverviewTransaction[]; accounts: Account[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END receipt-choice

// FACTORY:BEGIN receipts-section
/**
 * null when both lists are empty. Otherwise
 * <section aria-labelledby="receipts-heading"><h2 id="receipts-heading">Receipts to review</h2>
 * <ul className="rules">: one ReceiptChoiceItem per choice, then one ReceiptSuggestionItem per
 * suggestion, each in the given order with key={id}.
 */
export function ReceiptsSection({
  suggestions,
  choices,
  transactions,
  accounts,
  saving,
  onChange,
}: Saving & {
  suggestions: OverviewReceiptSuggestion[];
  choices: OverviewReceiptChoice[];
  transactions: OverviewTransaction[];
  accounts: Account[];
}): ReactElement | null {
  throw new Error("not implemented");
}
// FACTORY:END receipts-section
