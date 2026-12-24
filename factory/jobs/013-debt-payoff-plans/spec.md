# 013: Debt payoff plans

## Goal

The user sees two ways to pay off their cards and loans side by side, highest rate first and smallest balance first: when each
makes them debt-free, what it costs in interest, and when the first debt is gone. They can enter an extra monthly payment and
any rate or minimum their lender doesn't supply.

## Scope

**In:** the calculation, two saved user inputs (extra payment; missing terms), a dashboard section, a read-only agent tool
`get_debt_payoff`, tests and docs.

**Out:** choosing or tracking a plan; leaving out a debt; overriding a value the lender supplies; custom orders; month-by-month
schedules; charts; new purchases, fees, promotional rates; what-if inputs or changes by the agent; changes to the forecast or
spending limit; new dependencies.

## Approach

Repo conventions apply: ESM, `.ts` import extensions, integer cents, never `-0`, inputs never changed, no clock in shared code, no zod
or inline styles in the web bundle, bank text only as React text or inside `untrusted`.

### `packages/shared/src/money.ts`

- `parseDollarsOrZero(text: string): number | null`: 0 when the trimmed text fully matches `/^\$?0+(\.0{1,2})?$/`, else `parseDollars(text)`.
- `parsePercent(text: string): number | null`: trimmed; 1 to 3 digits, optionally `.` and 1 to 3 digits, optionally a final `%`; at
  most 100. `"22.99"` and `"22.99%"` give 22.99, `"0"` gives 0. Null for `""`, `"-1"`, `".5"`, `"5."`, `"1e1"`, `"5 %"`, `"100.1"`. Never throws.

### Storage

`schemas.ts` adds `debtInputsSchema` and type `DebtInputs`; `storage.ts` adds `DEBT_INPUTS_FILE` (`debt-inputs.json`, empty value
`{ extraCents: 0, terms: [] }`):

```ts
{ extraCents: number;          // 0 to MAX_PLAN_CENTS
  terms: { accountId: string;  // non-empty, unique in the list
           aprPercent: number | null;             // 0 to 100
           minimumPaymentCents: number | null }[] } // 0 to MAX_PLAN_CENTS
```

Both levels are strict objects. It is separate from `liabilities.json` because a bank sync rewrites that file. `writeSampleData`
resets it to the empty value.

### `packages/shared/src/debt-payoff.ts` (new, exported as `./debt-payoff`)

```ts
export type Debt = { accountId: string; name: string; owedCents: number; aprPercent: number | null;
  minimumCents: number | null; lenderApr: boolean; lenderMinimum: boolean };
export type PayoffPlan = { months: number; payoffMonth: string | null; interestCents: number; paidCents: number;
  firstPaidMonths: number;
  debts: { accountId: string; name: string; months: number; payoffMonth: string | null; interestCents: number }[] };
export type DebtPayoff = { asOf: string | null; extraCents: number; monthlyCents: number; debts: Debt[];
  highestRate: PayoffPlan | null; smallestBalance: PayoffPlan | null; assumptions: string[] };
export function debtPayoff(accounts: Account[], transactions: Transaction[], liabilities: Liability[], inputs: DebtInputs): DebtPayoff
```

1. `asOf`: newest transaction date, or null.
2. `debts`: accounts of type `credit` or `loan` with `balanceCents < 0`, in account order. `name` is `cleanBankText(name)`, `owedCents`
   is `-balanceCents`. Each term is the lender's (`liabilities`) if not null, else the user's (`inputs.terms`), else null. `lenderApr` and
   `lenderMinimum` say whether the lender supplied it; a lender value of 0 counts as supplied. Entries for other accounts are ignored.
3. A debt is **included** when both terms are known. `monthlyCents` = included minimums + `extraCents`, or 0 when none is included.
4. Target order, fixed at the start: `highestRate` by APR descending, then owed ascending, then `accountId` (plain `<`);
   `smallestBalance` by owed ascending, then APR descending, then `accountId`.
5. Simulate the included debts month by month, from month 1:
   1. each unpaid debt gains interest `Math.floor((balance * rate + 600_000) / 1_200_000)`, with `rate = Math.round(aprPercent * 1000)`;
   2. each unpaid debt is paid `min(minimum, balance)`;
   3. what remains of `monthlyCents` goes to unpaid debts in target order, each `min(remaining, balance)`.

   So the monthly total stays the same, and a paid-off debt's minimum moves to the next target. A debt's `months` is the month its
   balance reaches 0. The plan is null if no debt is included, if any is unpaid after month 600, or if any balance exceeds
   10,000,000,000 cents (check before computing interest, so it also stops runaway growth).
6. Plan: `months` is the largest and `firstPaidMonths` the smallest of its debts' `months`; `paidCents` = owed + interest; `debts` in target
   order. `payoffMonth` is the month of `asOf` plus `months` (`2026-12` plus 6 is `2027-06`), null when `asOf` is null.
7. `assumptions`, in order:
   1. `Assumes no new purchases or fees on these accounts, including cards you pay in full each month.`
   2. `Assumes rates and minimum payments stay as they are now. Card minimums usually fall as the balance does.`
   3. `Adds interest once a month, before that month's payment, starting the month after your newest transaction.`
   4. `When a debt is paid off, its payment moves to the next debt in the order.`
   5. `Doesn't check that your income covers the payments.`

### Server

- `overview.ts`: `readDebtPayoff(dir, data: Pick<DataSet, "accounts" | "transactions">): Promise<DebtPayoff>` reads the two files and calls
  `debtPayoff`. `Overview` gains `debtPayoff: DebtPayoff`.
- New `debts.ts`, both inside `enqueue`:
  - `setExtraPayment(dir, { extraPayment }): Promise<void>` stores the amount, keeping `terms`.
  - `setDebtTerms(dir, { accountId, apr, minimumPayment }): Promise<void>`: no `credit` or `loan` account with that id: `ChangeError(404, "That
    debt no longer exists.")`, nothing written. Else replaces that account's entry in place or appends it; both null removes it.
- `change-api.ts`, dashboard token only, replying with the overview like the other dashboard changes:

  | Route | Input schema (strict, in `agent-inputs.ts`) |
  |---|---|
  | `POST /api/debts/extra` | `setExtraPaymentInput`: `extraPayment` text of at most 20 characters, valid for `parseDollarsOrZero` |
  | `POST /api/debts/terms` | `setDebtTermsInput`: `accountId` (1 to 200 characters); `apr` text (at most 20) valid for `parsePercent`, or null; `minimumPayment` like `extraPayment`, or null |

- `GET /api/agent/debt-payoff` (`debtPayoffInput`, an empty strict object) replies with `debtPayoffReport(payoff: DebtPayoff)` from `reports.ts`.

### Report and tool

`debtPayoffReport` returns `{ asOf, extraPayment, monthlyPayment, debts, highestRate, smallestBalance, interestSaved, assumptions }`. Money is `formatCents`
text. Each debt is `{ accountId, owed, aprPercent, minimumPayment, included, untrusted: { name } }` (unknown terms null). Each plan is null or
`{ months, payoffMonth, interest, paid, firstPaidMonths, debts: [{ accountId, months, payoffMonth, interest, untrusted: { name } }] }`. `interestSaved` is the
smallest-balance interest minus the highest-rate interest, null if either plan is null.

`get_debt_payoff` is registered like `get_spending_limit` and added to `agent-tools.ts`, with the `ChatSection.tsx` phrase `Compared ways to pay off
your debts`. Its description says: what it compares; it is an estimate, so give the main assumptions; debts with `included: false` are in neither
plan because a rate or minimum is missing; the user enters those and the extra payment under "Debt payoff" in the dashboard and the
agent can't; a null plan with included debts means the payments don't clear them within 50 years. Sixteen tools in total.

### `packages/web/src/DebtPayoffSection.tsx`

`DebtPayoffSection({ payoff, saving, onChange })`, placed right after `ForecastSection`. `<h2>` `Debt payoff`; with no debts, only
`<p>You have no card or loan debt.</p>`. Otherwise, in order:

1. Table `Your debts`: Name, Owed, Rate (`22.99%`), Minimum payment. An unknown term shows `Not known`.
2. For each debt with `lenderApr` or `lenderMinimum` false, a `plan-form` with only the fields the lender didn't supply: `Yearly rate (%) for <name>` and
   `Minimum payment for <name>`, prefilled with the user's values, and a button with `aria-label` `Save terms for <name>`. It posts to
   `/api/debts/terms`; an empty or absent field is sent as null.
3. A `plan-form` with `Extra payment each month` (empty when 0) and a button `Save extra payment`. It posts to `/api/debts/extra`; empty is sent as `"0"`.
4. If some debts aren't included: `Not included until you enter the missing rate or payment: Auto Loan.` (names joined with `, `)
5. If any is included: `Paying $460.00 a month in total.` (`monthlyCents`), then the table `Highest rate first or smallest balance first`, with columns
   `Highest rate first` and `Smallest balance first` and rows `Debt-free` (`6 months, June 2027`; only `6 months` without a `payoffMonth`; `1 month`
   when 1), `First debt paid off` (same style, without the date), `Total interest`, `Total paid`. A null plan shows `Not within 50 years` in the first
   row and `-` in the others.
6. If both plans exist, one sentence: `Highest rate first saves $6.15 in interest.`, `Smallest balance first saves $X in interest.`, or `Both orders cost the
   same in interest.`
7. For each existing plan, `<h3>` `Order: highest rate first` or `Order: smallest balance first` and an `<ol>` of `Card: paid off in 6 months, June 2027`.
8. If any is included, `<h3>What this comparison assumes</h3>` and the list of assumptions, always visible.

Invalid text sends nothing and shows a `role="alert"` linked with `aria-invalid` and `aria-describedby`: `Enter an amount from $0.00 to $10,000,000.00.` or
`Enter a rate from 0 to 100, such as 22.99.` While `saving`, buttons have `aria-disabled="true"` and submitting does nothing. A live update never
replaces typed text.

### Docs

README: a "Debt payoff" section; `debt-inputs.json` cleared by `npm run sample-data`; sixteen tools, ten that only read. `docs/architecture.md`: the
data file, the tool list and count, and the rules above under "Debt payoff". Update "fifteen" and route counts in code comments.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the new overview field, section, tool count or data file.
- **AC2** `asOf` 2026-12-22; Card owes 100000 at 12% with minimum 10000; Loan owes 50000 at 0% with minimum 10000; extra 10000. `monthlyCents` is 30000 and:

  | Plan | `months` | `payoffMonth` | `interestCents` | `paidCents` | `firstPaidMonths` | debts (months) |
  |---|---|---|---|---|---|---|
  | `highestRate` | 6 | 2027-06 | 3112 | 153112 | 5 | Card 6, Loan 5 |
  | `smallestBalance` | 6 | 2027-06 | 3727 | 153727 | 3 | Loan 3, Card 6 |

- **AC3** Tests cover: both tie-breaks; lender values beating the user's, including a lender 0; a missing term leaving a debt out of both plans and
  out of `monthlyCents`; positive and zero balances ignored; no debts; no transactions (`payoffMonth` null, `months` still given); inputs unchanged.
- **AC4** 100000 owed at 24% with minimum 2000 and no extra gives null plans; so do all-zero payments and an APR of 1e9, without throwing.
- **AC5** Tests cover every example of `parseDollarsOrZero` and `parsePercent` above, plus `"0"`, `"$0.00"` and `"450"` for the first.
- **AC6** For `generateSampleData("2026-12-22")` with no inputs, the auto loan isn't included and both plans cover the other two. With an extra 20000 and auto
  loan terms of 6.9% and 32500, the orders are card, auto, student and student, card, auto, and highest rate first costs less interest.
- **AC7** Both POST routes: work with the dashboard token, refuse the agent's, save to `debt-inputs.json` and raise the revision; bad input is 400
  without echoing the value; an unknown or checking account is 404 and writes nothing; both terms null removes the entry. Saved terms
  survive `applyBankUpdate`.
- **AC8** The report has exactly the keys above, with names only in `untrusted`. The route has the token, method, query and `no-store` tests of
  `spending-limit`. An SDK client lists sixteen tools and can call `get_debt_payoff`; the chat allows it.
- **AC9** Dashboard tests cover every text above, both forms (valid, empty, invalid, saving, typed text kept after new props), forms only for fields the
  lender didn't supply, and a name of `<img src=x>` shown as text.
- **AC10** `npm run sample-data` resets `debt-inputs.json`; a damaged one gives the usual `DataFileError` without its contents.
- **AC11** README.md and `docs/architecture.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **"Plans" means a comparison**, not a plan to approve or follow. Only the user's inputs are saved.
- **The user enters missing terms in the dashboard**, since the architecture says to ask for what a lender doesn't supply. They take effect at
  once because the user, not the agent, enters them. A lender's value always wins if it later appears.
- **Debts with unknown terms are left out and named**, rather than blocking the comparison or guessing a rate.
- **Every card and loan with a balance counts**, mortgages and cards paid in full each month included. A mortgage payment from Plaid may
  include taxes and insurance, which this treats as paying down the loan.
- **Extra defaults to $0.** The two orders can then match, because only freed-up minimums differ.
- **The target order is fixed at the start** from today's balances and rates.
- **The agent gets a read tool**, as with the forecast and spending limit, but no what-if amounts.
- **50 years is the limit**, beyond any normal loan term.
