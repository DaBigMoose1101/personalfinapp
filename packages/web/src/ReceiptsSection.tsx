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
  return (
    <>
      <p>{`${receipt.merchant}, ${formatCents(receipt.amountCents)}, ${formatDay(receipt.date)}`}</p>
      <p>{`From the email "${receipt.subject}"`}</p>
      {receipt.mentionsRefund && (
        <p className="note">This email mentions a refund. Approve only if you were charged.</p>
      )}
      {receipt.possibleDuplicate && (
        <p className="note">Another receipt has this amount and a nearby date. It may be the same purchase.</p>
      )}
    </>
  );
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
  const [editing, setEditing] = useState(false);
  const [merchantValue, setMerchantValue] = useState("");
  const [amountValue, setAmountValue] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [merchantError, setMerchantError] = useState(false);
  const [amountError, setAmountError] = useState(false);
  const [dateError, setDateError] = useState(false);
  const merchantInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  const { id, merchant, amountCents, date } = receipt;
  const name = `${merchant}, ${formatCents(amountCents)}`;

  useEffect(() => {
    if (editing && merchantInputRef.current) {
      merchantInputRef.current.focus();
    } else if (cancelled.current) {
      cancelled.current = false;
      if (editButtonRef.current) {
        editButtonRef.current.focus();
      }
    }
  }, [editing]);

  const handleEdit = () => {
    if (saving) return;
    setEditing(true);
    setMerchantValue(merchant);
    setAmountValue(formatCents(amountCents).slice(1));
    setDateValue(date);
    setMerchantError(false);
    setAmountError(false);
    setDateError(false);
  };

  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setMerchantValue("");
    setAmountValue("");
    setDateValue("");
    setMerchantError(false);
    setAmountError(false);
    setDateError(false);
    cancelled.current = true;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmedMerchant = merchantValue.trim();
    const badMerchant = trimmedMerchant.length === 0 || trimmedMerchant.length > 80 || trimmedMerchant === "__proto__" || cleanBankText(trimmedMerchant) !== trimmedMerchant;
    const badAmount = parseDollars(amountValue) === null;
    const badDate = dateValue.length === 0 || (dateInputRef.current?.validity.badInput === true);
    setMerchantError(badMerchant);
    setAmountError(badAmount);
    setDateError(badDate);
    if (badMerchant || badAmount || badDate) return;
    onChange("/api/receipts/approve", { id, merchant: trimmedMerchant, amount: amountValue.trim(), date: dateValue });
  };

  const dateInputRef = useRef<HTMLInputElement>(null);

  return (
    <li>
      <ReceiptDetails receipt={receipt} />
      <p>It doesn't count until you approve it.</p>
      {!editing ? (
        <>
          <button
            type="button"
            aria-label={`Approve receipt ${name}`}
            aria-disabled={saving ? "true" : undefined}
            onClick={saving ? undefined : () => onChange("/api/receipts/approve", { id, merchant, amount: formatCents(amountCents).slice(1), date })}
          >Approve</button>
          <button
            type="button"
            aria-label={`Edit receipt ${name}`}
            ref={editButtonRef}
            aria-disabled={saving ? "true" : undefined}
            onClick={handleEdit}
          >Edit</button>
          <button
            type="button"
            aria-label={`Reject receipt ${name}`}
            aria-disabled={saving ? "true" : undefined}
            onClick={saving ? undefined : () => onChange("/api/receipts/reject", { id })}
          >Reject</button>
        </>
      ) : (
        <form className="plan-form" noValidate onSubmit={handleSubmit}>
          <label>Merchant <input type="text" ref={merchantInputRef} value={merchantValue} onChange={(e) => setMerchantValue(e.target.value)} aria-invalid={merchantError ? "true" : undefined} aria-describedby={merchantError ? `merchant-error-${id}` : undefined} /></label>
          {merchantError && <p role="alert" id={`merchant-error-${id}`}>{BAD_MERCHANT}</p>}
          <label>Amount <input type="text" inputMode="decimal" value={amountValue} onChange={(e) => setAmountValue(e.target.value)} aria-invalid={amountError ? "true" : undefined} aria-describedby={amountError ? `amount-error-${id}` : undefined} /></label>
          {amountError && <p role="alert" id={`amount-error-${id}`}>{BAD_AMOUNT}</p>}
          <label>Date <input type="date" ref={dateInputRef} value={dateValue} onChange={(e) => setDateValue(e.target.value)} aria-invalid={dateError ? "true" : undefined} aria-describedby={dateError ? `date-error-${id}` : undefined} /></label>
          {dateError && <p role="alert" id={`date-error-${id}`}>{BAD_DATE}</p>}
          <button type="submit" aria-disabled={saving ? "true" : undefined}>Approve with changes</button>
          <button type="button" onClick={handleCancel} aria-disabled={saving ? "true" : undefined}>Cancel</button>
        </form>
      )}
    </li>
  );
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
  const txMap = new Map(transactions.map((t) => [t.id, t]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const name = `${receipt.merchant}, ${formatCents(receipt.amountCents)}`;

  return (
    <li>
      <ReceiptDetails receipt={receipt} />
      <p>Which transaction is this?</p>
      <ul>
        {receipt.candidateIds.map((candidateId) => {
          const transaction = txMap.get(candidateId);
          if (!transaction) return null;
          const label = transaction.merchant ?? (transaction.description !== "" ? transaction.description : "No description");
          const account = accountMap.get(transaction.accountId);
          const accountName = account ? account.name : "Unknown account";
          return (
            <li key={transaction.id}>
              <span>{`${formatDay(transaction.date)}, ${label}, ${accountName}`}</span>
              <button
                type="button"
                aria-label={`This one: ${label}, ${formatDay(transaction.date)}, ${accountName}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/receipts/attach", { id: receipt.id, transactionId: transaction.id })}
              >This one</button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-label={`None of these: ${name}`}
        aria-disabled={saving ? "true" : undefined}
        onClick={saving ? undefined : () => onChange("/api/receipts/unmatch", { id: receipt.id })}
      >None of these</button>
      <button
        type="button"
        aria-label={`Reject receipt ${name}`}
        aria-disabled={saving ? "true" : undefined}
        onClick={saving ? undefined : () => onChange("/api/receipts/reject", { id: receipt.id })}
      >Reject</button>
    </li>
  );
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
  if (choices.length === 0 && suggestions.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="receipts-heading">
      <h2 id="receipts-heading">Receipts to review</h2>
      <ul className="rules">
        {choices.map((choice) => (
          <ReceiptChoiceItem
            key={choice.id}
            receipt={choice}
            transactions={transactions}
            accounts={accounts}
            saving={saving}
            onChange={onChange}
          />
        ))}
        {suggestions.map((suggestion) => (
          <ReceiptSuggestionItem
            key={suggestion.id}
            receipt={suggestion}
            saving={saving}
            onChange={onChange}
          />
        ))}
      </ul>
    </section>
  );
}
// FACTORY:END receipts-section
