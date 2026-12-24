// Two ways to pay off cards and loans side by side, and the forms for what the user enters.
import type { Debt, DebtPayoff, PayoffPlan } from "@finapp/shared/debt-payoff";
import { formatCents, parseDollarsOrZero, parsePercent } from "@finapp/shared/money";
import { useId, useState, type FormEvent, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { formatMonth } from "./format.ts";

const BAD_AMOUNT = "Enter an amount from $0.00 to $10,000,000.00.";
const BAD_RATE = "Enter a rate from 0 to 100, such as 22.99.";

type Saving = { saving: boolean; onChange: Change };

// FACTORY:BEGIN months-text
/**
 * 1 gives "1 month", any other n gives "n months". With a payoffMonth ("YYYY-MM") that is not
 * null or undefined, followed by ", " and formatMonth(payoffMonth), in one string:
 * monthsText(6, "2027-06") is "6 months, June 2027"; monthsText(6, null) and monthsText(6) are
 * "6 months".
 */
function monthsText(months: number, payoffMonth?: string | null): string {
  const base = months === 1 ? "1 month" : `${months} months`;
  if (payoffMonth) return `${base}, ${formatMonth(payoffMonth)}`;
  return base;
}
// FACTORY:END months-text

// FACTORY:BEGIN debts-table
/**
 * <div className="table-scroll" tabIndex={0}> with <table aria-label="Your debts">: a <thead> row
 * of <th scope="col">: Name, Owed, Rate, Minimum payment (Owed, Rate and Minimum payment have
 * className="amount"); a <tbody> with one <tr key={accountId}> per debt, in order:
 * <th scope="row" className="name-cell">{name}</th>, then three <td className="amount">:
 * formatCents(owedCents); `${aprPercent}%` ("22.99%", "0%"); formatCents(minimumCents). A null
 * rate or minimum shows "Not known" (0 is known). Names are bank text: only ever React text.
 */
function DebtsTable({ debts }: { debts: Debt[] }): ReactElement {
  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="Your debts">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col" className="amount">Owed</th>
            <th scope="col" className="amount">Rate</th>
            <th scope="col" className="amount">Minimum payment</th>
          </tr>
        </thead>
        <tbody>
          {debts.map((d) => (
            <tr key={d.accountId}>
              <th scope="row" className="name-cell">{d.name}</th>
              <td className="amount">{formatCents(d.owedCents)}</td>
              <td className="amount">{d.aprPercent !== null ? `${d.aprPercent}%` : "Not known"}</td>
              <td className="amount">{d.minimumCents !== null ? formatCents(d.minimumCents) : "Not known"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
// FACTORY:END debts-table

// FACTORY:BEGIN terms-form
/**
 * <form className="plan-form" noValidate> for one debt, with only the fields the lender did not
 * supply:
 *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type="text" inputMode="decimal"></label>
 *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type="text" inputMode="decimal"></label>
 * then the errors, then <button type="submit" aria-label={`Save terms for ${name}`}>Save terms</button>.
 * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the
 * saved value, so a new `debt` from a live update never replaces typed text, and an untouched
 * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)
 * ("325.00"; 0 gives "0.00"); "" when null.
 * Submit (preventDefault). While `saving` do nothing at all. For each field shown, with its
 * trimmed text: "" is allowed; else the rate must pass parsePercent and the minimum
 * parseDollarsOrZero (not null; 0 is valid). Each invalid field shows its own
 * <p role="alert" id={...}> with BAD_RATE or BAD_AMOUNT (ids from useId, one per field), and its
 * input gets aria-invalid="true" and aria-describedby that id; then send nothing. Errors are
 * recomputed on each submit. When all are valid:
 *   onChange("/api/debts/terms", { accountId, apr, minimumPayment })
 * where each is the trimmed text, or null when empty or when the field is not shown. The typed
 * text stays. While `saving` the button has aria-disabled="true" (never the disabled attribute).
 */
function TermsForm({ debt, saving, onChange }: Saving & { debt: Debt }): ReactElement {
  const { accountId, name, lenderApr, lenderMinimum, aprPercent, minimumCents } = debt;
  const [typedRate, setTypedRate] = useState<string | null>(null);
  const [typedMin, setTypedMin] = useState<string | null>(null);
  const [rateError, setRateError] = useState(false);
  const [minError, setMinError] = useState(false);

  const rateErrorId = useId();
  const minErrorId = useId();

  const showRate = !lenderApr;
  const showMin = !lenderMinimum;

  const savedRate = aprPercent !== null ? String(aprPercent) : "";
  const savedMin = minimumCents !== null ? formatCents(minimumCents).slice(1) : "";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    let hasError = false;
    let apr: string | null = null;
    let minimumPayment: string | null = null;

    if (showRate) {
      const trimmed = (typedRate ?? savedRate).trim();
      if (trimmed !== "") {
        if (parsePercent(trimmed) === null) {
          hasError = true;
          setRateError(true);
        } else {
          apr = trimmed;
          setRateError(false);
        }
      } else {
        setRateError(false);
      }
    }

    if (showMin) {
      const trimmed = (typedMin ?? savedMin).trim();
      if (trimmed !== "") {
        if (parseDollarsOrZero(trimmed) === null) {
          hasError = true;
          setMinError(true);
        } else {
          minimumPayment = trimmed;
          setMinError(false);
        }
      } else {
        setMinError(false);
      }
    }

    if (hasError) return;

    onChange("/api/debts/terms", { accountId, apr, minimumPayment });
  };

  return (
    <form className="plan-form" noValidate onSubmit={handleSubmit}>
      {showRate && (
        <label>
          {`Yearly rate (%) for ${name}`}{" "}
          <input
            type="text"
            inputMode="decimal"
            value={typedRate ?? savedRate}
            onChange={(e) => setTypedRate(e.target.value)}
            aria-invalid={rateError ? "true" : undefined}
            aria-describedby={rateError ? rateErrorId : undefined}
          />
        </label>
      )}
      {showMin && (
        <label>
          {`Minimum payment for ${name}`}{" "}
          <input
            type="text"
            inputMode="decimal"
            value={typedMin ?? savedMin}
            onChange={(e) => setTypedMin(e.target.value)}
            aria-invalid={minError ? "true" : undefined}
            aria-describedby={minError ? minErrorId : undefined}
          />
        </label>
      )}
      {rateError && <p role="alert" id={rateErrorId}>{BAD_RATE}</p>}
      {minError && <p role="alert" id={minErrorId}>{BAD_AMOUNT}</p>}
      <button type="submit" aria-label={`Save terms for ${name}`} aria-disabled={saving ? "true" : undefined}>
        Save terms
      </button>
    </form>
  );
}
// FACTORY:END terms-form

// FACTORY:BEGIN extra-form
/**
 * <form className="plan-form" noValidate>:
 *   <label>Extra payment each month <input type="text" inputMode="decimal"></label>
 *   the error, then <button type="submit">Save extra payment</button>.
 * Field text works as in TermsForm (typed ?? saved; typed starts null); saved value is "" when
 * extraCents is 0, else formatCents(extraCents).slice(1).
 * Submit (preventDefault). While `saving` do nothing. Trimmed text "" is sent as "0"; other text
 * must pass parseDollarsOrZero (not null; 0 is valid), else show <p role="alert" id={useId()}>
 * with BAD_AMOUNT, give the input aria-invalid="true" and aria-describedby that id, and send
 * nothing. Valid: remove the error and
 *   onChange("/api/debts/extra", { extraPayment: <trimmed text, or "0"> })
 * The typed text stays. While `saving` the button has aria-disabled="true" (never disabled).
 */
function ExtraForm({ extraCents, saving, onChange }: Saving & { extraCents: number }): ReactElement {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const errorId = useId();

  const saved = extraCents === 0 ? "" : formatCents(extraCents).slice(1);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmed = (typed ?? saved).trim();
    if (trimmed === "") {
      setError(false);
      onChange("/api/debts/extra", { extraPayment: "0" });
      return;
    }

    if (parseDollarsOrZero(trimmed) === null) {
      setError(true);
      return;
    }

    setError(false);
    onChange("/api/debts/extra", { extraPayment: trimmed });
  };

  return (
    <form className="plan-form" noValidate onSubmit={handleSubmit}>
      <label>
        Extra payment each month{" "}
        <input
          type="text"
          inputMode="decimal"
          value={typed ?? saved}
          onChange={(e) => setTyped(e.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </label>
      {error && <p role="alert" id={errorId}>{BAD_AMOUNT}</p>}
      <button type="submit" aria-disabled={saving ? "true" : undefined}>
        Save extra payment
      </button>
    </form>
  );
}
// FACTORY:END extra-form

// FACTORY:BEGIN comparison
/**
 * A fragment, in this order:
 * - <p>{`Paying ${formatCents(monthlyCents)} a month in total.`}</p> (one string)
 * - <div className="table-scroll" tabIndex={0}> with
 *   <table aria-label="Highest rate first or smallest balance first">: a <thead> row of an empty
 *   <td />, <th scope="col" className="amount">Highest rate first</th>,
 *   <th scope="col" className="amount">Smallest balance first</th>; a <tbody> of four rows, each
 *   <th scope="row">label</th> and two <td className="amount"> (highestRate, then smallestBalance):
 *     "Debt-free": monthsText(months, payoffMonth); a null plan shows "Not within 50 years"
 *     "First debt paid off": monthsText(firstPaidMonths) (no date); null plan "-"
 *     "Total interest": formatCents(interestCents); null plan "-"
 *     "Total paid": formatCents(paidCents); null plan "-"
 * - only when both plans exist, one <p> with one string, by
 *   saved = smallestBalance.interestCents - highestRate.interestCents:
 *     > 0  `Highest rate first saves ${formatCents(saved)} in interest.`
 *     < 0  `Smallest balance first saves ${formatCents(-saved)} in interest.`
 *     0    "Both orders cost the same in interest."
 */
function Comparison({ payoff }: { payoff: DebtPayoff }): ReactElement {
  const { monthlyCents, highestRate, smallestBalance } = payoff;

  const hr = highestRate;
  const sb = smallestBalance;

  return (
    <>
      <p>{`Paying ${formatCents(monthlyCents)} a month in total.`}</p>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Highest rate first or smallest balance first">
          <thead>
            <tr>
              <td />
              <th scope="col" className="amount">Highest rate first</th>
              <th scope="col" className="amount">Smallest balance first</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Debt-free</th>
              <td className="amount">
                {hr ? monthsText(hr.months, hr.payoffMonth) : "Not within 50 years"}
              </td>
              <td className="amount">
                {sb ? monthsText(sb.months, sb.payoffMonth) : "Not within 50 years"}
              </td>
            </tr>
            <tr>
              <th scope="row">First debt paid off</th>
              <td className="amount">{hr ? monthsText(hr.firstPaidMonths) : "-"}</td>
              <td className="amount">{sb ? monthsText(sb.firstPaidMonths) : "-"}</td>
            </tr>
            <tr>
              <th scope="row">Total interest</th>
              <td className="amount">{hr ? formatCents(hr.interestCents) : "-"}</td>
              <td className="amount">{sb ? formatCents(sb.interestCents) : "-"}</td>
            </tr>
            <tr>
              <th scope="row">Total paid</th>
              <td className="amount">{hr ? formatCents(hr.paidCents) : "-"}</td>
              <td className="amount">{sb ? formatCents(sb.paidCents) : "-"}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {hr && sb && (() => {
        const saved = sb.interestCents - hr.interestCents;
        if (saved > 0) return <p>{`Highest rate first saves ${formatCents(saved)} in interest.`}</p>;
        if (saved < 0) return <p>{`Smallest balance first saves ${formatCents(-saved)} in interest.`}</p>;
        return <p>Both orders cost the same in interest.</p>;
      })()}
    </>
  );
}
// FACTORY:END comparison

// FACTORY:BEGIN payoff-order
/**
 * A fragment: <h3>{title}</h3> and an <ol> with one <li key={accountId}> per plan.debts, in order,
 * whose text is one string: `${name}: paid off in ${monthsText(months, payoffMonth)}`
 * ("Card: paid off in 6 months, June 2027"; "Card: paid off in 1 month"). Names only as React text.
 */
function PayoffOrder({ title, plan }: { title: string; plan: PayoffPlan }): ReactElement {
  return (
    <>
      <h3>{title}</h3>
      <ol>
        {plan.debts.map((d) => (
          <li key={d.accountId}>{`${d.name}: paid off in ${monthsText(d.months, d.payoffMonth)}`}</li>
        ))}
      </ol>
    </>
  );
}
// FACTORY:END payoff-order

// FACTORY:BEGIN debt-payoff-section
/**
 * <section aria-labelledby="debt-payoff-heading"> with <h2 id="debt-payoff-heading">Debt payoff</h2>.
 * With payoff.debts empty, only <p>You have no card or loan debt.</p> after it. Otherwise, in order
 * (write each optional part as `{condition && ...}` so the forms keep their places and state):
 * 1. <DebtsTable debts={payoff.debts} />
 * 2. a <TermsForm key={accountId}> for each debt whose lenderApr or lenderMinimum is false
 * 3. <ExtraForm extraCents={payoff.extraCents}>
 * 4. if some debts aren't included (aprPercent or minimumCents is null), one string:
 *    <p>{`Not included until you enter the missing rate or payment: ${names.join(", ")}.`}</p>
 * 5. if any debt is included (both not null; 0 counts): <Comparison payoff={payoff} />
 *    (its sentence about which order saves interest included)
 * 6. <PayoffOrder title="Order: highest rate first" plan={payoff.highestRate}> if that plan is not
 *    null, then <PayoffOrder title="Order: smallest balance first" ...> likewise
 * 7. if any debt is included: <h3>What this comparison assumes</h3> and a <ul> with one
 *    <li key={text}> per assumption (never hidden or in <details>)
 * `saving` and `onChange` are passed to both kinds of form. No inline styles.
 */
export function DebtPayoffSection({ payoff, saving, onChange }: Saving & { payoff: DebtPayoff }): ReactElement {
  const { debts, highestRate, smallestBalance, assumptions } = payoff;
  const included = debts.filter((d) => d.aprPercent !== null && d.minimumCents !== null);
  const hasIncluded = included.length > 0;

  if (debts.length === 0) {
    return (
      <section aria-labelledby="debt-payoff-heading">
        <h2 id="debt-payoff-heading">Debt payoff</h2>
        <p>You have no card or loan debt.</p>
      </section>
    );
  }

  const notIncludedNames = debts
    .filter((d) => d.aprPercent === null || d.minimumCents === null)
    .map((d) => d.name);

  return (
    <section aria-labelledby="debt-payoff-heading">
      <h2 id="debt-payoff-heading">Debt payoff</h2>
      <DebtsTable debts={payoff.debts} />
      {debts
        .filter((d) => !d.lenderApr || !d.lenderMinimum)
        .map((d) => (
          <TermsForm key={d.accountId} debt={d} saving={saving} onChange={onChange} />
        ))}
      <ExtraForm extraCents={payoff.extraCents} saving={saving} onChange={onChange} />
      {notIncludedNames.length > 0 && (
        <p>{`Not included until you enter the missing rate or payment: ${notIncludedNames.join(", ")}.`}</p>
      )}
      {hasIncluded && <Comparison payoff={payoff} />}
      {highestRate && <PayoffOrder title="Order: highest rate first" plan={highestRate} />}
      {smallestBalance && <PayoffOrder title="Order: smallest balance first" plan={smallestBalance} />}
      {hasIncluded && (
        <>
          <h3>What this comparison assumes</h3>
          <ul>
            {assumptions.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
// FACTORY:END debt-payoff-section
