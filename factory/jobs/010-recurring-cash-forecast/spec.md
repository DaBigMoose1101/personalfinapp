# 010: Recurring income and bills, and a cash forecast

## Goal

The user sees which income and bills repeat, when each is next expected, and how much cash they are likely to have over
the next 90 days, including the lowest point. Every number the forecast rests on is shown. The agent can read the same.

## Scope

**In:** detection of recurring income and bills from the transactions; a 90-day forecast of checking plus savings; the
assumptions as plain sentences; a dashboard section; a read-only `get_forecast` tool; docs.

**Out:** confirming, hiding, editing or adding a recurring item; storing anything (no `recurring.json`); per-account
forecasts; a chart; other horizons; quarterly or yearly bills as recurring items; using budgets, goals or `liabilities.json`
in the forecast; spending limits and debt payoff (later features).

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no new dependencies, no zod in the web bundle,
no inline styles, plain `<` sorting, `Object.hasOwn` for records, `Map` for grouping by bank text. Integer cents only, never
`-0`. Everything is pure and computed on each read.

### `packages/shared/src/forecast.ts` (new, in `exports` as `./forecast`; types only from schemas)

```ts
export type Cadence = "week" | "two-weeks" | "half-month" | "month";
export type Recurring = {
  name: string;               // bank text, cleaned
  direction: "in" | "out";
  category: Category | null;
  every: Cadence;
  amountCents: number;        // always positive; the usual amount
  varies: boolean;            // the amounts used are not all equal
  lastDate: string;
  nextDate: string;           // always after asOf
};
export type ForecastPoint = {  // totals from the start through `date`
  days: number; date: string; inCents: number; billsCents: number; otherCents: number; balanceCents: number;
};
export type Forecast = {
  startCents: number;
  points: ForecastPoint[];    // days 30, 60, 90
  lowest: { date: string; balanceCents: number };
  upcoming: { date: string; name: string; direction: "in" | "out"; amountCents: number }[]; // first 30 days
  assumptions: string[];
};
export type CashForecast = {
  asOf: string | null;
  recurring: Recurring[];
  unavailable: "no-cash-account" | "short-history" | null;
  forecast: Forecast | null;  // null exactly when `unavailable` is set
};
export function dayNumber(date: string): number;   // days since 1970-01-01, UTC
export function dayDate(day: number): string;      // the inverse
export function cashEffect(accountType: Account["type"] | undefined, amountCents: number, category: Category | null): number;
export function detectRecurring(data: DataSet, asOf: string): Recurring[];
export function recurringDates(item: { every: Cadence; days: number[]; lastDate: string }, asOf: string, until: string): string[];
export function cashForecast(data: DataSet): CashForecast;
```

`detectRecurring` and `cashForecast` need each item's `days` and which transactions belong to it. Use one internal helper
that returns `Recurring` plus `days` and the group's transaction ids; `detectRecurring` drops the extra fields.
`DataSet.labels` holds effective labels.

**`asOf`** is the newest transaction date in the data, not the clock. It is null without transactions.

**`cashEffect`**, signed cents, cases in order:

1. a `loan` account: 0 (loan interest is covered by the loan payment);
2. `transfer` or `card_payment`: 0;
3. `loan_payment`: the amount if it is negative and the account is not `credit`, else 0;
4. anything else, unlabeled and unknown accounts included: the amount. A card purchase counts on its own date.

**Detecting.** Pending transactions count. Transactions with a `cashEffect` of 0 are ignored.

1. Name: `cleanMerchant(merchant)`; if null, the words of `cleanBankText(description)` that contain no digit, joined by a
   space (`"AUTO LOAN PAYMENT 0405"` gives `"AUTO LOAN PAYMENT"`); if that is empty, skip the transaction. Skip a positive
   effect on a `credit` account (a refund). Group by exact name and direction (the sign).
2. Merge a group's transactions on one date into one occurrence with the summed amount (absolute). Keep the newest 6
   occurrences. The group's category is that of its newest labeled transaction, or null.
3. `m` is the median amount of those 6 (for an even count, `Math.round` of the mean of the middle two). An amount `a` fits:
   - income, or category `housing`, `utilities`, `insurance`, `subscriptions` or `loan_payment`: `2a >= m` and `a <= 2m`;
   - any other bill, unlabeled included: `20 * |a - m| <= m` (within 5%), so weekly groceries aren't called a bill.
4. At most one of the occurrences may not fit. Try the cadences below on all the occurrences, then, if none matches and one
   didn't fit, on the fitting ones only. The number of **fitting** occurrences must reach the minimum. The first match, in
   this order, wins. `g` is the days between neighbors:

   | Cadence | Minimum | Every `g` | Also |
   |---|---|---|---|
   | `week` | 4 | 6 to 8 | |
   | `two-weeks` | 4 | 13 to 15 | sum of `g` within 1 of 14 x the number of gaps |
   | `half-month` | 4 | 11 to 19 | mean `g` from 14.5 to 16, inclusive |
   | `month` | 3 | 25 to 36 | |

5. `amountCents` is the median of the fitting amounts. `varies` is about the fitting amounts. `lastDate` is the newest date
   of the occurrences the cadence matched on. `days` (days of the month): for `month`, the most common day among them (a tie
   goes to the tied day seen most recently); for `half-month`, the days of the last two; otherwise empty.
6. The item has ended, and is left out, if `asOf` is later than its first scheduled date plus 3 days (`week`), 5 days
   (`two-weeks`, `half-month`) or 10 days (`month`).

**`recurringDates`** gives the expected dates `d` with `asOf < d <= until`, ascending. Scheduled dates: `week` and `two-weeks`
are `lastDate` plus multiples of 7 or 14 days. `month` and `half-month` are every date whose day is in `days`, starting at
least 20 days (`month`) or 9 days (`half-month`) after `lastDate`; a day the month lacks becomes its last day, and two that
land on one date count once. A first scheduled date on or before `asOf` is late: it moves to `asOf` + 1, and later dates
stay on schedule. `nextDate` is the first result. Examples for `month`: last `2026-11-30`, day 1 gives `2027-01-01`; last
`2026-12-31`, day 31 gives `2027-01-31`, `2027-02-28`, `2027-03-31`.

`recurring` is sorted by direction (`in` first), then `nextDate`, then name.

**Forecasting**, checking in order:

- No `checking` or `savings` account: `unavailable: "no-cash-account"`. Otherwise fewer than 30 days from the earliest
  transaction through `asOf`, both included, or no transactions: `"short-history"`. `recurring` is still filled in.
- `startCents`: the sum of checking and savings balances.
- Window: `windowDays = min(90, days of history)`, ending on `asOf`. Other spending `V` is minus the sum of `cashEffect` over
  the window, for transactions that are negative or on a `credit` account, leaving out **every** transaction of a group in
  `recurring`; if below 0 it is 0. Income that doesn't recur is not in `V`.
- For day `k` from 1 to 90 (`asOf` + k): `otherCents = Math.round(V * k / windowDays)`, `inCents` and `billsCents` sum the
  items expected through that day, and `balanceCents = startCents + inCents - billsCents - otherCents`.
- `lowest`: the smallest `balanceCents` over days 1 to 90, the earliest on a tie. `upcoming`: days 1 to 30, by date, then
  `in` first, then name.
- `assumptions`, in this order, amounts from `formatCents`:
  1. `Starts with $X in checking and savings.`
  2. `Expects the recurring income and bills listed here to repeat on schedule at their usual amounts.`
  3. `Takes off about $A a day for all other spending, the average over the last N days.` (`A` is `Math.round(V / N)`)
  4. `Leaves out income that doesn't repeat, such as gifts, bonuses and tax refunds.`
  5. `Counts card purchases on the day they are made, so card payments aren't taken off again.`
  6. Only if the `credit` balances sum to less than 0: `You owe $Y on credit cards now. Paying that down would take extra cash.`
  7. `Counts loan payments, but not transfers between your accounts.`
  8. Only if a pending transaction is on a checking or savings account:
     `Some transactions are pending and may not be in the balances yet.`

### Server, MCP and agent

- **`overview.ts`** (shared and server): `Overview` gains `forecast: CashForecast`, computed from the effective labels.
- **`reports.ts`**: `forecastReport(data: DataSet)`, the agent's version. Money is `formatCents` text, and names appear only
  inside `untrusted`:

  ```ts
  { asOf, unavailable,
    recurring: { direction, category, every, amount, varies, lastDate, nextDate, untrusted: { name } }[],
    forecast: null | { start, points: { days, date, in, bills, other, balance }[], lowest: { date, balance },
                       upcoming: { date, direction, amount, untrusted: { name } }[], assumptions } }
  ```

- **`agent-inputs.ts`**: `forecastInput = z.strictObject({})`. **`agent-api.ts`**: name `forecast`, so
  `GET /api/agent/forecast` replies with the report, under the existing token, error and header rules.
- **`agent-tools.ts`** and **`packages/mcp/src/server.ts`**: `get_forecast`, `readOnlyHint: true`, fourteen tools in total.
  Its description says: it is an estimate; tell the user the main assumptions with any figure from it; amounts are
  positive and `direction` says which way; labeling bills improves detection.

### `packages/web/src/ForecastSection.tsx` (new), right after `CashFlowSection`; prop `forecast: CashForecast`

- Section heading `Cash forecast`. With a forecast:
  - a note `An estimate for the 90 days after Dec 22, 2026.` (`formatDay(asOf)`);
  - `Lowest point: $1,234.56 on Jan 14, 2027.` and, if that is negative, `You could run short of cash.` in words, not color
    alone;
  - a table named `Cash forecast` with By, Money in, Bills, Other spending and Cash left, one row per point;
  - `<h3>What this assumes</h3>` and the assumptions as a list, always visible, not behind a toggle;
  - `<h3>Expected in the next 30 days</h3>` and a table of Date, Name and Amount (bills with a minus sign), or
    `Nothing recurring is expected.`
- Without one: `Add a checking or savings account to see a forecast.` or
  `A forecast needs at least 30 days of transactions.`
- A second section, `Recurring income and bills`, only if `recurring` is not empty: a table of Name, Category, Repeats, Usual
  amount (`about $120.00` when `varies`; bills with a minus sign), Last and Next. Repeats reads `Every week`, `Every 2 weeks`,
  `Twice a month` or `Every month`.
- Tables follow `CashFlowSection` (`table-scroll`, `scope`, `amount`). Names are only ever React text.
- **`ChatSection.tsx`** phrase: `Looked at your cash forecast`.

### Docs

README: a "Cash forecast" part, fourteen tools, eight of which read. `docs/architecture.md`: remove `recurring.json` from the
data directory and say recurring items are computed on each read; the fourteen names in the permission rule; the forecast
rules, including how cards, loans and `asOf` are treated.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the tool count and the new overview field.
- **AC2** `cashEffect` tests cover every case and account type. `dayNumber` and `dayDate` round-trip across a leap day.
- **AC3** Detection tests cover each cadence; one occurrence too few; both sides of the 5% and half-to-double limits; one
  misfit (accepted) and two (refused); a bonus between paydays; same-day merging; a null merchant with changing digits;
  a merchant named `constructor`; pending; each grace period on its last day and one day later; inputs unchanged.
- **AC4** `recurringDates` tests cover both examples above, a late item, a leap February, `half-month` on days 15 and 31, and
  `until` being inclusive.
- **AC5** For `generateSampleData("2026-12-22")`: income includes Quillstone Design, `two-weeks`, 235000, next `2027-01-01`.
  Bills include Birchwood Apartments (165000, next `2027-01-01`), Valley Power Co (`varies` true), Clearwater Utility, Fibernook
  Internet, Skylark Mobile, Harbor Mutual Insurance, Streamhaven, Tunevale, Ironworks Gym, `AUTO LOAN PAYMENT` (32500) and
  `STUDENT LOAN PAYMENT` (11000), all `month`. Absent: both grocers, Copper Kettle Diner, Pinecrest Fuel, Brightfield Outfitters,
  Tax Office, and card payments and savings transfers.
- **AC6** Forecast tests on small hand-computed data check all three points, `lowest` with a tie, `upcoming`, and each
  assumption, conditional ones both ways. Each point satisfies start + in - bills - other = balance. No recurring
  transaction is also in other spending. Refunds exceeding spending give 0. 29 days of history is refused and 30 accepted.
- **AC7** For the sample, points fall on `2027-01-21`, `2027-02-20` and `2027-03-22`, and `startCents` equals checking plus savings.
- **AC8** `GET /api/agent/forecast`: success, missing token, the dashboard's token (401), an unknown query key (400, not
  echoed), `POST` (405) and `no-store`. An empty data directory gives a 200 with `unavailable: "no-cash-account"`.
- **AC9** An SDK client lists exactly fourteen tools and gets the forecast from a running server, with names only inside
  `untrusted`. `agent-restrictions.test.ts` expects the fourteen.
- **AC10** Dashboard tests: every text above, both unavailable states, a negative lowest point, `about`, all four Repeats
  labels, no recurring items, and a name of `<img src=x>` shown as text. Relabeling a transaction through the app
  changes the forecast in the reply.
- **AC11** Reading the overview or the forecast writes no file. The "no zod in the web bundle" test passes.
- **AC12** README.md and `docs/architecture.md` are updated.

## Test command

`npm test`

## Assumptions

- **Nothing is stored and nothing can be corrected by hand yet.** Computing on each read is the smallest version and never
  goes stale. `recurring.json` can come back when the user can confirm or hide items. Until then, labels are the only way
  to influence detection.
- **Cash means checking plus savings together.** The request doesn't name an account.
- **Card purchases reduce cash on the day they are made**, following the architecture's rule, so existing card debt isn't
  paid off in the forecast. The assumptions say so and show the amount.
- **Loan payments count as bills here**, unlike in "Money in and out", because that cash really leaves.
- **The forecast starts at the newest transaction**, not today, so it matches the balances and older sample data still works.
  The date is shown. With an old sync, some "expected" dates may already have passed.
- **Missing a bill is safer than inventing one.** A bill that isn't detected still counts through average spending. Recurring
  income that isn't detected is left out, which makes the forecast too low rather than too high.
- **One merchant with several different subscriptions** may not be detected, and then counts as average spending.
- **Other spending is a plain average**, so one large purchase in the window raises it. The assumptions show the daily figure.
- **90 days, with points at 30, 60 and 90**, is fixed. The request gives no period.
- **The detection limits** (5%, half to double, the gap ranges and the grace periods) are judgment calls, kept as named
  constants in one file.
