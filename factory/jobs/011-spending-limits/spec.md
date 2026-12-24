# 011: Daily and weekly spending limits

## Goal

The user sees how much they can still spend per day and per week until their next payday, with every number that produced
it. If the money is already committed, the limit is $0.00 and the shortfall is shown. The agent can read the same figures.

## Scope

**In:** one pure calculation following the "Spending limit" rule in `docs/architecture.md`; a dashboard section; a read-only
`get_spending_limit` tool; docs.

**Out:** storing or editing anything; choosing the payday or pay period by hand; limits per category; alerts; using budgets,
goals, account balances or `liabilities.json`; setting money aside for later pay periods; changing how recurring items are
detected.

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no new dependencies, no zod in the web bundle, no
inline styles, plain `<` sorting, `Object.hasOwn` for labels. Integer cents, never `-0`. Inputs are never changed.

### `packages/shared/src/spending-limit.ts` (new; add `./spending-limit` to `exports` in `packages/shared/package.json`)

```ts
export type LimitItem = {
  date: string;
  name: string;                                    // bank text, cleaned
  kind: "income" | "bill" | "debt" | "savings";
  amountCents: number;                             // always positive
  expected: boolean;                               // false: already happened; true: still to come
};
export type SpendingLimit = {
  payer: string;           // name of the income that sets the pay period (bank text)
  periodStart: string;     // its last payday
  nextPayday: string;      // not part of the period
  daysLeft: number;        // nextPayday - asOf, at least 1
  incomeCents: number; billsCents: number; debtCents: number; savingsCents: number; spentCents: number;
  leftCents: number;       // may be negative
  perDayCents: number; perWeekCents: number; shortfallCents: number;   // all at least 0
  items: LimitItem[];
  assumptions: string[];
};
export type SpendingLimitResult = { asOf: string | null; limit: SpendingLimit | null };  // null limit: no recurring income
export function spendingLimit(data: DataSet): SpendingLimitResult;
```

In `forecast.ts`, export the existing `detectItems` and `otherSpending`, otherwise unchanged. `data.labels` holds effective labels.
The steps of `spendingLimit` (small private helpers are fine; the formula itself, steps 6 and 7, stays in one function):

1. `asOf` is the newest transaction date, never the clock. No transactions: `{ asOf: null, limit: null }`.
2. `found = detectItems(data, asOf)`. The **main income** is the `in` item with the largest `amountCents`; ties go to the
   earlier `nextDate`, then the smaller name. No `in` item: `{ asOf, limit: null }`.
3. `periodStart` is its `lastDate`, `nextPayday` its `nextDate`. The period is `periodStart` to the day before `nextPayday`, both
   included. `daysLeft = dayNumber(nextPayday) - dayNumber(asOf)`.
4. **Savings items** `saved`: `detectItems` run on `{ accounts, transactions, labels: {} }`, where `transactions` keeps only those with a
   positive amount, on a `savings` account, whose label is `transfer`. (Empty labels make them count as `in`.)
5. `items`: for each item of `found` and `saved`, the kind is `savings` for all of `saved`, `income` for `in`, `debt` for `out` with category
   `loan_payment`, and `bill` for any other `out`. Each gives:
   - one entry with `expected: false` per transaction whose id is in the item's `ids` and whose date is from `periodStart` to `asOf`,
     both included, with that transaction's date and `Math.abs(amountCents)`, not the usual amount;
   - one entry with `expected: true` per date of `recurringDates(item, asOf, the day before nextPayday)`, with the usual amount.

   Sort by date, then kind in the order income, bill, debt, savings, then name, then `amountCents`.
6. `incomeCents`, `billsCents`, `debtCents` and `savingsCents` are the sums of `items` by kind.
   `spentCents = otherSpending(data, the ids of all items of found, periodStart, asOf)`.
   `leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents`.
7. `perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft)`; `perWeekCents = perDayCents * Math.min(7, daysLeft)`;
   `shortfallCents = Math.max(0, -leftCents)`.
8. `assumptions`, in this order, amounts from `formatCents`:
   1. `Counts only recurring income, not gifts, bonuses from others or tax refunds.`
   2. `Expects bills and income still to come at their usual amounts.`
   3. `Counts card purchases on the day they are made, so card payments aren't taken off.`
   4. Only if the `credit` balances sum to less than 0: `You owe $Y on credit cards now. Paying that down would leave less to spend.`
   5. `Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.`
   6. Only if `L > 0`: `Doesn't set money aside for $L in bills and loan payments due in the 7 days from your next payday.`
      `L` sums the usual amounts of the `out` items of `found` over the dates of `recurringDates(item, asOf, nextPayday + 6 days)` that are on or
      after `nextPayday`.
   7. `Doesn't look at your account balances.`

### Server, MCP and agent

- **`overview.ts`** (shared and server): `Overview` gains `spendingLimit: SpendingLimitResult`, from the same accounts,
  transactions and effective labels as `forecast`.
- **`reports.ts`**: `spendingLimitReport(data: DataSet)`. Money is `formatCents` text; bank names appear only inside `untrusted`:

  ```ts
  { asOf, limit: null | { periodStart, nextPayday, daysLeft, income, bills, debt, savings, spent, left, perDay, perWeek,
      shortfall, items: { date, kind, amount, expected, untrusted: { name } }[], assumptions, untrusted: { payer } } }
  ```

- **`agent-inputs.ts`**: `spendingLimitInput = z.strictObject({})`. **`agent-api.ts`**: name `spending-limit`, so
  `GET /api/agent/spending-limit` replies under the existing token, error and header rules.
- **`agent-tools.ts`** and **`packages/mcp/src/server.ts`**: `get_spending_limit`, `readOnlyHint: true`, `RESULT_META`; fifteen tools
  in total. The description says: how much is left to spend per day and per week until the next payday, with the numbers
  behind it; it is an estimate as of `asOf`, so give the main numbers and assumptions with it; `limit` is null when no
  recurring income was found; a `shortfall` above zero means the money is already committed.

### `packages/web/src/SpendingLimitSection.tsx` (new), between `AccountsSection` and `CashFlowSection`; prop `result: SpendingLimitResult`

- Section heading `Spending limit`. With a limit, in order:
  - `You can spend $80.00 a day, or $560.00 a week.` When `daysLeft < 7`, instead:
    `You can spend $80.00 a day, or $240.00 until your next payday.` (the second amount is `perWeekCents`);
  - only if `shortfallCents > 0`: `You are short by $120.00 for this pay period.`;
  - a note: `As of Dec 22, 2026. Next payday: Jan 1, 2027, in 10 days, from Quillstone Design.` (`in 1 day` when 1);
  - `<h3>The numbers behind it</h3>` and a table of the same name with Item and Amount: `Expected income`, `Bills`,
    `Debt payments`, `Savings`, `Already spent`, `Left to spend`. The four between the first and last show `formatCents` of the negated amount
    (zero is `$0.00`); the last shows `leftCents`, negative included. Below it, `Left to spend is divided by 10 days.` (`1 day` when 1);
  - `<h3>What is counted this pay period</h3>` and a table of the same name with Date, Name, Type, Status, Amount: one row per
    item. Type reads `Income`, `Bill`, `Debt payment` or `Savings`; Status reads `Done` or `Expected`; all but income have a minus sign;
  - `<h3>What this limit assumes</h3>` and the assumptions as a list, always visible.
- Without one: `A spending limit needs income that repeats, such as a paycheck.`
- Tables follow `ForecastSection` (`table-scroll`, `scope`, `amount`, `date`, `name-cell`). Names are only ever React text.
- **`ChatSection.tsx`** phrase: `Looked at your spending limit`.

### Docs

README: a "Spending limit" part, and fifteen tools, nine of which read. `docs/architecture.md`: the fifteen names in the
permission rule; `spending limit` among the read tools; under "Spending limit", the pay period, `asOf`, what each term means, and
the file; reword the open question to say irregular income and later bills are currently left out, with later bills disclosed.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the tool count, the new overview field and the new section heading.
- **AC2** Hand-computed tests cover: a normal limit; `leftCents` negative and exactly 0; rounding down; `daysLeft` of 1, 6, 7 and
  more; a late payday (`nextPayday` is `asOf` + 1). In each, `items` sum to the four totals and the formula in step 6 holds.
- **AC3** Tests cover: a paid bill using its actual amount and a coming one its usual amount; a bill due on `nextPayday` excluded and
  one the day before included; a transaction on `periodStart` included and one the day before excluded; a loan payment
  counted once, as debt; a card payment ignored; a card refund reducing `spentCents`; a one-off gift ignored; two incomes,
  the larger setting the period and both counted; the tie rules; a transaction id of `constructor`; inputs unchanged.
- **AC4** Savings tests: a monthly transfer into savings counts once, both when done and when expected; a one-off transfer, and
  a transfer out of savings, count as nothing.
- **AC5** Each conditional assumption is tested both ways, and `L` includes a bill due on `nextPayday` + 6 days but not + 7.
- **AC6** For `generateSampleData("2026-12-22")`: payer Quillstone Design, period from `2026-12-18`, next payday `2027-01-01`, `daysLeft`
  10, `debtCents` 0, `savingsCents` 0, and `L` shown as `$2,025.99`. For `"2026-12-14"`: next payday `2026-12-18`, `daysLeft` 4, `debtCents`
  43500, and `savingsCents` 40000 as one expected item dated `2026-12-16`.
- **AC7** `GET /api/agent/spending-limit`: success, missing token, the dashboard's token (401), an unknown query key (400, not
  echoed), `POST` (405) and `no-store`. An empty data directory gives 200 with `{ "asOf": null, "limit": null }`.
- **AC8** An SDK client lists exactly fifteen tools and gets the limit from a running server, with names only inside `untrusted`.
  `agent-restrictions.test.ts` expects the fifteen.
- **AC9** Dashboard tests cover every text above, singular and plural days, the shortfall, no limit, and a name of `<img src=x>`
  shown as text. Relabeling a transaction through the app changes `spendingLimit` in the reply.
- **AC10** Reading the overview or the limit writes no file. The "no zod in the web bundle" test passes.
- **AC11** README.md and `docs/architecture.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **The largest recurring income sets the pay period**, because the user can't choose one yet. Other recurring income still counts.
- **"Today" is the newest transaction date**, as in the forecast, so the limit matches the data. With an old sync it is out of
  date, so the date is shown. `daysLeft` counts that day itself, following the architecture's "days until next payday".
- **Debt payments are loan payments only.** Card purchases already count when made, so taking card payments off too would count
  them twice. Existing card debt is stated instead; debt payoff plans are the next feature.
- **Savings are observed transfers, not goals.** Progress toward goals isn't tracked, so what a goal still needs is unknown.
- **Irregular income and later bills are left out**, the architecture's open question. This can make the limit too generous just
  before a large bill such as rent, so the amount due in the week from the next payday is shown.
- **The week is the next 7 days, or fewer if payday comes sooner**, not a calendar week. It is computed from the rounded daily
  limit, so the two figures always agree.
- **The agent gets a tool**, although the request doesn't name one, because every other figure on the dashboard has one.
- **Detection mistakes carry over**, for example an unlabeled transfer that looks like income. Labeling corrects them.
