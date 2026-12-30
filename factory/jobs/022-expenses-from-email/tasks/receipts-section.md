target: packages/web/src/ReceiptsSection.tsx
markers: receipt-details, receipt-suggestion, receipt-choice, receipts-section

## Functions
```ts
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

```
## Context
Read at most GoalSuggestion in PlansSection.tsx; write one component per write_function call, and think briefly.
Imports and message constants are at the top of packages/web/src/ReceiptsSection.tsx. GoalSuggestion in packages/web/src/PlansSection.tsx is the model for editing, focus, errors and saving. formatDay: packages/web/src/format.ts; formatCents, parseDollars: packages/shared/src/money.ts; cleanBankText: packages/shared/src/bank-text.ts.

## Tests
packages/web/src/receipts.test.tsx: the describe block named after each component.

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess. React text only (no dangerouslySetInnerHTML), no inline styles.
