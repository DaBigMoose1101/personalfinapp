# 012: Spending limit built on the month

## Goal

The spending limit covers a whole calendar month instead of one pay period, so every monthly bill, rent included, is
taken off once whichever paycheck it falls after. What is left is then broken down to a weekly and a daily limit.

## Scope

**In:** changing the period of the existing spending limit (job 011) in the calculation, agent report, dashboard section, tool
description, tests and docs.

**Out:** storing or editing anything; choosing the period; category budgets and goals; the 90-day cash forecast; how recurring
items are detected; setting money aside for quarterly or yearly bills; new tools, routes or dependencies.

## Approach

Keep the conventions of job 011: ESM, `.ts` import extensions, integer cents, never `-0`, inputs never changed, no zod in the
web bundle, no inline styles. `forecast.ts` doesn't change.

### `packages/shared/src/spending-limit.ts`

`LimitItem` and `SpendingLimitResult` are unchanged. In `SpendingLimit`, remove `payer`, `periodStart` and `nextPayday`, and add
`month: string` (`"2026-12"`, the month of `asOf`) as the first field. `daysLeft` becomes the days from `asOf` to the last day of the
month, **both included** (1 on the last day). All other fields stay.

Remove `mainIncome`. Add a private helper:

```ts
/** The first and last day of the month of `date`: "2026-02-24" gives { first: "2026-02-01", last: "2026-02-28" }. */
function monthBounds(date: string): { first: string; last: string }
```

It must handle December and leap years, in UTC. Steps of `spendingLimit(data)`:

1. `asOf` is the newest transaction date, never the clock. No transactions: `{ asOf: null, limit: null }`.
2. `found = detectItems(data, asOf)`. No item with direction `in`: `{ asOf, limit: null }`.
3. `{ first, last } = monthBounds(asOf)`; `month = asOf.slice(0, 7)`; `daysLeft = dayNumber(last) - dayNumber(asOf) + 1`.
4. `saved = detectItems(savingsData(data), asOf)`, as now.
5. `items = limitItems(data, found, saved, first, asOf, last)`. The last parameter is now `periodEnd`, the last day **included**.
   Done entries are dated `first` to `asOf`; expected ones are the `recurringDates(item, asOf, last)`. Kinds, amounts (actual
   when done, usual when expected) and sorting stay as they are.
6. The totals, `leftCents`, `perDayCents`, `perWeekCents` and `shortfallCents` keep their formulas, with
   `spentCents = otherSpending(data, the ids of all items of found, first, asOf)`. The formula stays in this one function.
7. `laterBillsCents(found, asOf, nextMonthStart)`, where `nextMonthStart` is the day after `last`: same rule as now, so it sums the
   `out` items dated from `nextMonthStart` to 6 days after it, both included.
8. `assumptions`, in this order (4 and 7 are conditional, as now):
   1. `Counts only recurring income, not gifts, bonuses from others or tax refunds.`
   2. `Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet.`
   3. `Counts card purchases on the day they are made, so card payments aren't taken off.`
   4. If card balances sum to less than 0: `You owe $Y on credit cards now. Paying that down would leave less to spend.`
   5. `Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.`
   6. `Bills that come less than once a month, such as yearly insurance, count only once they are paid.`
   7. If later bills are above 0: `Leaves $L in bills and loan payments due in the first 7 days of next month to next month's limit.`
   8. `Doesn't look at your account balances.`

### Report and tool

- **`reports.ts`**: in `SpendingLimitReport` and `spendingLimitReport`, the limit loses `periodStart`, `nextPayday` and its own
  `untrusted: { payer }`, and gains `month` first. Each item keeps `untrusted: { name }`.
- **`packages/mcp/src/server.ts`**: the `get_spending_limit` description starts: "How much is left to spend per day and per week
  until the end of the calendar month, after the whole month's income, bills, debt payments and savings, with the numbers behind
  it." The rest stays. No other change to tools or routes; fifteen tools in total.

### `packages/web/src/SpendingLimitSection.tsx`

Uses the existing `formatMonth(limit.month)` and `formatDay`. Texts that change:

- New first line, only if `shortfallCents` is 0, `<p className="total">`: `You have $800.00 left to spend in December 2026.` (`leftCents`)
- Then, as now, `You can spend $80.00 a day, or $560.00 a week.` When `daysLeft < 7`: `You can spend $80.00 a day, or $240.00 until the
  end of the month.`
- Shortfall: `You are short by $120.00 for December 2026.`
- Note: `As of Dec 22, 2026, with 10 days left in the month, counting that day.` (`1 day` when 1)
- The second table's `<h3>` and `aria-label`: `What is counted this month`.

The rest is unchanged, including `Left to spend is divided by 10 days.` and the text shown without a limit.

### Docs and comments

Update comments that describe a pay period or payday (also in `packages/shared/src/overview.ts`). README: rewrite "Spending limit"
for the calendar month, and fix the `get_spending_limit` phrase in the tool list. `docs/architecture.md`, "Spending limit": `left` is
for the current calendar month, `per day` divides by the days left in the month counting `asOf`, `per week` uses the smaller of 7 and
those days; replace the pay period bullet. Its open question becomes how to treat irregular income and bills that come less than monthly.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only where the period, removed fields or changed texts require it. No test or
  code under `packages/` still uses `payer` or `nextPayday` for the spending limit.
- **AC2** With the existing test fixture `BASE` (`asOf` 2026-02-24): `month` `2026-02`, `daysLeft` 5, `incomeCents` 400000, `billsCents` 120000,
  `spentCents` 500, `leftCents` 279500, `perDayCents` 55900, `perWeekCents` 279500. Rent is one done item dated `2026-02-01`, and assumption 7
  shows `$1,200.00`.
- **AC3** With `PAY` and one purchase of 501 cents on `asOf`, `leftCents` is 399499 in each case:

  | `asOf` | `daysLeft` | `perDayCents` | `perWeekCents` |
  |---|---|---|---|
  | 2026-02-28 | 1 | 399499 | 399499 |
  | 2026-02-23 | 6 | 66583 | 399498 |
  | 2026-02-22 | 7 | 57071 | 399497 |
  | 2026-03-08 (late pay, expected 03-09 and 03-20) | 24 | 16645 | 116515 |

- **AC4** Tests cover: a bill due on the last day of the month counted and one due on the 1st of the next not; spending on the 1st
  counted and on the last day of the previous month not; a month of 31 days, December, and February of a leap year; two incomes
  both counted; `leftCents` negative and exactly 0. In each, `items` sum to the four totals.
- **AC5** The job 011 tests for actual and usual amounts, loan payments, card payments and refunds, gifts, savings, sorting,
  unsafe ids and unchanged inputs still exist, with values recomputed for the month.
- **AC6** Assumptions 4 and 7 are tested both ways; later bills include one due on the 7th of next month but not the 8th.
- **AC7** For `generateSampleData("2026-12-22")`: `month` `2026-12`, `daysLeft` 10, `debtCents` 43500, `savingsCents` 40000, two done Quillstone
  Design items (`2026-12-04`, `2026-12-18`), one done Birchwood Apartments bill of 165000 dated `2026-12-01`, and `$2,025.99` in assumption 7.
  For `"2026-12-14"`: `daysLeft` 18, the same rent item, the `2026-12-18` pay expected, and savings of 40000 expected on `2026-12-16`.
- **AC8** The report has exactly the new keys, with bank names only inside each item's `untrusted`. The route's token, method,
  query and `no-store` tests still pass, and an SDK client still lists fifteen tools. The tool description contains `end of the calendar
  month` and not `payday`.
- **AC9** Dashboard tests cover every changed text: `daysLeft` of 1, 3, 7 and 10; the shortfall, where the "left to spend in" line is
  absent; and an item name of `<img src=x>` shown as text.
- **AC10** README.md and `docs/architecture.md` are updated as above, and no longer say the limit runs until payday.

## Test command

`npm test`

## Assumptions

- **"The budget" is the spending limit from job 011**, which this request replied to, not the category budgets, which are already monthly.
- **"Monthly" is the calendar month**, not a rolling 30 days or a month from payday. It matches category budgets, and a bill due
  monthly normally falls in it once. The monthly limit replaces the payday one; there is no switch between them.
- **The limit starts afresh each month.** Money left over isn't carried forward. Bills due early next month belong to next month's
  income, so they are shown but not taken off.
- **The whole month's expected income counts, even before it arrives.** The limit can therefore run ahead of the cash in the
  account early in the month; assumption 2 says so.
- **The week is the next 7 days, or the days left in the month if fewer**, computed from the rounded daily limit, as before.
- **Quarterly and yearly bills aren't predicted**, because detection finds only items that repeat at least monthly. They count as
  spent in the month they are paid, and the section says so.
- **A bill paid a few days early can land in the previous month**, so a month may hold two payments or none. The items table shows it.
- **Changing the report's fields is safe**, because nothing is stored and only this repo's dashboard and agent read them.
