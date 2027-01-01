# 024: Weekly budget at a glance

## Goal

The first thing on Home is a small table: this week's budget, what was spent so far this week, and what is left or how far over.
The budget is derived from the spending limit's numbers, never typed in. The agent can read the same numbers.

## Scope

**In:** the shared math, an "At a glance" section, a `week` part in `get_spending_limit`, docs.

**Out:** typing in or storing a budget, past weeks, carrying over what is left, a new MCP tool, any change to what `spendingLimit()`
returns or to the "Spending limit" section, a timer that refreshes an open page at midnight.

## Approach

### `packages/shared/src/weekly-budget.ts` (new; add `"./weekly-budget"` to the package's exports; no zod)

```ts
export type WeeklyBudget = {
  month: string;              // month of today, "2026-12"
  firstDate: string;          // days covered, both included
  lastDate: string;
  newestDate: string | null;  // newest transaction date; null without transactions
  spentCents: number;         // >= 0
  budget: null | {            // null without recurring income
    leftAtStartCents: number; // may be negative
    daysLeft: number;         // firstDate to the month's last day, both included
    days: number;             // firstDate to lastDate, both included, 1 to 7
    budgetCents: number;      // >= 0
    remainingCents: number;   // budget - spent; negative means over
    shortfallCents: number;   // >= 0, for the whole month as of now
  };
};
export function weeklyBudget(data: DataSet, today: string): WeeklyBudget;
```

Pure: no clock, inputs unchanged, throws nothing for a valid `today` (`YYYY-MM-DD`), never `-0`. `spending-limit.ts` only gains `export` on
`monthBounds`, `savingsData` and `limitItems`. Use those with `detectItems`, `otherSpending`, `dayNumber` and `dayDate`; don't copy them.

1. `{ first, last } = monthBounds(today)`. With `n = dayNumber(today)`, Monday is `n - ((n + 3) % 7)` and Sunday is Monday + 6.
   `firstDate` is the later of Monday and `first`; `lastDate` the earlier of Sunday and `last`.
2. `newestDate` is the newest transaction date. None: `spentCents` 0, `budget` null.
3. `found = detectItems(data, newestDate)`, **not** `today`, so an old sync doesn't make a paycheck look ended. `ids` = all ids of `found`.
   `spentCents = otherSpending(data, ids, firstDate, lastDate)`. No item with direction `"in"`: `budget` null.
4. `saved = detectItems(savingsData(data), newestDate)`. `items = limitItems(data, found, saved, first, newestDate, last)`, **keeping only dates
   from `first` to `last`**: when the newest data is from another month, `limitItems` also returns dates outside this one.
   `committed` = income minus bills, debt and savings of those items.
5. `leftAtStartCents = committed - otherSpending(data, ids, first, the day before firstDate)` (0 spent when `firstDate` is `first`).
6. `budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days`, rounded like the existing weekly limit.
   `remainingCents = budgetCents - spentCents`.
7. `shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last)))`. This equals `spendingLimit`'s shortfall when
   `newestDate` is in today's month.

### Server and agent

- `shared/src/overview.ts`: `Overview` gains `weeklyBudget: WeeklyBudget`. Test fixtures typed `Overview` need it too.
- `server/src/overview.ts`: `readOverview(dir, today: string = localDate(new Date()))` (`localDate` from `sample.ts`, as in `plans.ts`) sets it from
  `current`, the data `withinBankDates`.
- `shared/src/reports.ts`: `weeklyBudgetReport(data, today): WeeklyBudgetReport` returns exactly `{ month, firstDate, lastDate, newestDate, spent, budget }`;
  `budget` is null or exactly `{ leftAtStart, daysLeft, days, amount, remaining, shortfall }`. Money is `formatCents` text. No bank text.
- `server/src/agent-api.ts`: `readAgentReport(dir, name, query, today = localDate(new Date()))`. `"spending-limit"` replies
  `{ ...spendingLimitReport(data), week: weeklyBudgetReport(data, today) }`, reading the data once. `spendingLimitReport` is unchanged.
- `mcp/src/server.ts`: the `get_spending_limit` description keeps its text and adds that `week` is this calendar week's budget (Monday to
  Sunday, this month's days only), what was spent and what remains (negative is over); that `week.budget` is null without recurring
  income; and to mention `week.newestDate` when it is before `week.firstDate`. Still twenty-five tools.

### `packages/web/src/GlanceSection.tsx` (new)

`GlanceSection({ week }: { week: WeeklyBudget })`, rendered first on Home when there is data, before `ReceiptsSection`.
`<section aria-labelledby="glance-heading">`, `<h2 id="glance-heading">At a glance</h2>`, then in order (each sentence one string, dates with `formatDay`):

1. `<p>`: `This week: Dec 28, 2026 to Dec 31, 2026.` If both dates are equal: `This week: Mar 1, 2026.` If fewer than 7 days are covered, add
   ` Only the days in December 2026 count.`
2. `<div className="table-scroll" tabIndex={0}>` with `<table aria-label="At a glance">`, header row `Item`, `Amount`, and rows of `<th scope="row">` and
   `<td className="amount">`:

   | Row | Value | Shown |
   |---|---|---|
   | `Budget this week` | `budgetCents`, or `None` | always |
   | `Spent so far` | `spentCents` | always |
   | `Left this week`, or `Over budget` if `remainingCents < 0` | its absolute value | with a budget |
   | `Short for December 2026` | `shortfallCents` | with a budget and `shortfallCents > 0` |
3. Without a budget, `<p>`: `There is no weekly budget, because it needs income that repeats, such as a paycheck.`, but only if `newestDate` is not null.
4. `<p className="note">`: `Newest bank data: Dec 30, 2026.` If it is before `firstDate`, add ` Nothing from this week has arrived yet, so the amount spent may be too low.`
   If `newestDate` is null, only `No transactions yet.`

"Over budget" is told by words, not only color. No inline styles.

### Docs

README: "Pages" (Home list), "Spending limit" (how the week is worked out, and that `get_spending_limit` includes it). `docs/architecture.md`:
the rule under "Spending limit", including that the week follows the clock while detection follows the newest data.

## Acceptance criteria

Fixtures are `PAY`, `RENT` and `cafe()` of `spending-limit.test.ts` (`BASE`; newest 2026-02-24, a Tuesday). Amounts are cents.

- **AC1** `npm test` exits 0, with no new dependency and no zod in the web bundle. The existing tests of `spendingLimit`, `spendingLimitReport` and
  `SpendingLimitSection` pass unedited.
- **AC2** `BASE`, today 2026-02-25: 2026-02-23 to 2026-02-28, `days` 6, `daysLeft` 6, `leftAtStartCents` 280000, `budgetCents` 279996, `spentCents` 500,
  `remainingCents` 279496, `shortfallCents` 0.
- **AC3** Adding a one-off purchase of 300000 on 2026-02-23 (this week) leaves `budgetCents` 279996 and gives `remainingCents` -20504 and
  `shortfallCents` 20500. The same purchase on 2026-02-22 (last week) gives `leftAtStartCents` -20000, `budgetCents` 0, `remainingCents` -500 and
  `shortfallCents` 20500.
- **AC4** Old data: `BASE`, today 2026-03-03: 2026-03-02 to 2026-03-08, `daysLeft` 30, `leftAtStartCents` 280000, `budgetCents` 65331, `spentCents` 0,
  `newestDate` 2026-02-24.
- **AC5** Weeks: today 2026-03-01 covers only that day (`daysLeft` 31, `BASE` gives `budgetCents` 9032). Today 2026-12-31 covers 12-28 to 12-31, and
  2027-01-01 covers 01-01 to 01-03. A Monday and the Sunday after it give the same dates.
- **AC6** Spent this week leaves out recurring bills, loan payments, transfers, card payments and savings transfers; counts pending and card
  purchases; and card refunds reduce it, never below 0.
- **AC7** `[...RENT, cafe()]`, today 2026-02-25: `budget` null, `spentCents` 500. No transactions: `newestDate` null, `spentCents` 0, `budget` null, dates still set.
- **AC8** When `newestDate` is in today's month, `shortfallCents` equals `spendingLimit(data).limit.shortfallCents`. Inputs are unchanged and no value is `-0`.
- **AC9** `readOverview(dir, today)` has `weeklyBudget`, and it changes after a label change. An approved email expense dated after the newest bank
  transaction changes neither `newestDate` nor `spentCents`.
- **AC10** `GET /api/agent/spending-limit` has `asOf` and `limit` as before plus `week`, whose amounts equal the overview's. It needs the agent's token and
  writes nothing. With no data `limit` is null and `week.budget` is null. The MCP tool returns `week`, and the tool count stays 25.
- **AC11** "At a glance" is Home's first `h2` and on no other page. Tests cover each row and sentence above: left, exactly 0 left, over, short,
  no income, no transactions, old data, a one-day week and a full week.
- **AC12** At 320px wide, Home doesn't scroll sideways. Checked in a browser.
- **AC13** The docs contain what is listed under Docs.

Existing tests change only where the new key, the new heading or the `week` part changes what is expected.

## Test command

`npm test`

## Assumptions

- **"This week" follows the computer's local date**, unlike the spending limit, which follows the newest transaction. Otherwise an old sync
  would show an old week as the current one.
- **With data from an earlier month, the budget is for today's month**, from the recurring items expected in it. The "Spending limit" section
  still shows the older month; each shows its dates.
- **"Left at the start of the week" uses today's knowledge of income, bills and savings.** A bill that arrives at another amount, or a new
  label, can move the budget during the week; ordinary spending can't.
- **Rounding follows the existing weekly limit** (whole cents per day, times the days), so up to 6 cents may go unassigned.
- **The shortfall is the month's as of now**, so it matches the "Spending limit" section, and it also shows when this week's spending caused it.
- **The agent gets `week` inside `get_spending_limit`**, not a new tool, because it is the same subject and the tool list is restricted and tested.
- **"Newest bank data" is the newest transaction date**, imports included, not the time of the last sync. Email expenses don't count.
- **An open page moves to the new week at its next refresh of the data or a reload**; the dates shown say which week it is.
