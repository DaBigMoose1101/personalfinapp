target: packages/web/src/DebtPayoffSection.tsx
markers: months-text, debts-table, terms-form, extra-form, comparison, payoff-order, debt-payoff-section

## Functions
```ts
// FACTORY:BEGIN months-text
/**
 * 1 gives "1 month", any other n gives "n months". With a payoffMonth ("YYYY-MM") that is not
 * null or undefined, followed by ", " and formatMonth(payoffMonth), in one string:
 * monthsText(6, "2027-06") is "6 months, June 2027"; monthsText(6, null) and monthsText(6) are
 * "6 months".
 */
function monthsText(months: number, payoffMonth?: string | null): string {
  throw new Error("not implemented");
}
// FACTORY:END months-text
```
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END debts-table
```
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END terms-form
```
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END extra-form
```
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END comparison
```
```ts
// FACTORY:BEGIN payoff-order
/**
 * A fragment: <h3>{title}</h3> and an <ol> with one <li key={accountId}> per plan.debts, in order,
 * whose text is one string: `${name}: paid off in ${monthsText(months, payoffMonth)}`
 * ("Card: paid off in 6 months, June 2027"; "Card: paid off in 1 month"). Names only as React text.
 */
function PayoffOrder({ title, plan }: { title: string; plan: PayoffPlan }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END payoff-order
```
```ts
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
 *    (it covers step 6 of the spec too)
 * 7. <PayoffOrder title="Order: highest rate first" plan={payoff.highestRate}> if that plan is not
 *    null, then <PayoffOrder title="Order: smallest balance first" ...> likewise
 * 8. if any debt is included: <h3>What this comparison assumes</h3> and a <ul> with one
 *    <li key={text}> per assumption (never hidden or in <details>)
 * `saving` and `onChange` are passed to both kinds of form. No inline styles.
 */
export function DebtPayoffSection({ payoff, saving, onChange }: Saving & { payoff: DebtPayoff }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END debt-payoff-section
```

## Context
- Types Debt, DebtPayoff, PayoffPlan: packages/shared/src/debt-payoff.ts
- BAD_AMOUNT, BAD_RATE, Saving, Change are at the top of packages/web/src/DebtPayoffSection.tsx
- formatCents(100000) -> "$1,000.00"; formatMonth("2027-06") -> "June 2027" (packages/web/src/format.ts)
- parseDollarsOrZero, parsePercent: packages/shared/src/money.ts, return number or null
- For form, error and aria style see BudgetSuggestion in packages/web/src/PlansSection.tsx
- The other components in this file are written by the same job; use them by the signatures in the file

## Tests
packages/web/src/debt-payoff.test.tsx

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. No inline styles, no dangerouslySetInnerHTML.
