# 014: Cost-cutting recommendations

## Goal

The user sees where they could cut costs and about how much each cut would save a month, worked out by code from their labeled
spending: subscriptions they could cancel, everyday categories they could bring back to their own lowest recent month, and fees they
could avoid. The agent can read the same list.

## Scope

**In:** the calculation, a dashboard section, a read-only agent tool `get_cost_cuts`, tests and docs.

**Out:** saving, approving, dismissing or tracking a recommendation; recommendations written by the agent; cheaper providers or anything
from the web; interest (Debt payoff covers it); housing, utilities, insurance, groceries, transport, health, travel, `other` and the
user's own categories; subscriptions billed less than monthly; new inputs, data files or dependencies; changes to the forecast, spending
limit, budgets or sample data.

## Approach

Repo conventions apply: ESM, `.ts` import extensions, integer cents, never `-0`, inputs never changed, no clock in shared code, no zod
or inline styles in the web bundle, bank text only as React text or inside `untrusted`.

### `packages/shared/src/cost-cuts.ts` (new, exported as `./cost-cuts`)

```ts
export type CostCut = {
  kind: "subscription" | "category" | "fees";
  category: Category;          // "subscriptions", the category compared, or "fees"
  name: string | null;         // the subscription's cleaned bank text; null for the other kinds
  currentCents: number;        // a month now
  targetCents: number;         // a month after the cut; 0 for subscriptions and fees
  savingCents: number;         // always currentCents - targetCents, always above 0
  lowestMonth: string | null;  // "YYYY-MM" that targetCents comes from; null except for "category"
};
export type CostCuts = {
  asOf: string | null;
  months: string[];            // the full months compared, oldest first: 0, 2 or 3 of them
  cuts: CostCut[];
  totalCents: number;          // sum of savingCents
  unlabeledCents: number;      // average unlabeled spending a month over `months`, at least 0
  assumptions: string[];
};
export function costCuts(data: DataSet): CostCuts   // data.labels holds effective labels
```

1. `asOf` is the newest transaction date. No transactions: null, empty lists and zeros (`assumptions` is `[]` too).
2. `months`: the calendar months after the earliest transaction's month and before `asOf`'s month, gaps included; keep the newest 3. If
   that leaves fewer than 2, `months` is `[]`. The earliest month and `asOf`'s month are never used, as they may be partial.
3. **Subscriptions** (need no `months`): each item of `detectItems(data, asOf)` with direction `out` and category `subscriptions`.
   `currentCents` is its `amountCents` per month: `month` as is; `half-month` times 2; `two-weeks` `Math.round(a * 26 / 12)`; `week`
   `Math.round(a * 52 / 12)`.
4. For the next two, first leave out every transaction whose id is in the `ids` of a subscription from step 3, so nothing counts twice.
   Then take each month's sum from `spentByCategory` (`plans.ts`), 0 when absent. The average is `Math.round(sum / months.length)`.
   Skip both when `months` is `[]`.
   - **Categories** `dining`, `shopping` and `entertainment`: `currentCents` is the average, `targetCents` the lowest month (the newest on a
     tie). Skip the category if its lowest month is 0 or less, or the saving is below 500 cents.
   - **Fees**: one cut for `fees`, with the average as `currentCents`; skip it if 0 or less.
5. `cuts` are sorted by `savingCents` descending, then `kind`, then `category`, then `name ?? ""` (plain `<`).
6. `unlabeledCents`: `flowOf(...).outCents` summed over transactions in `months` without a label, divided by `months.length` and rounded;
   0 if negative or if `months` is `[]`. Read labels only through `Object.hasOwn`.
7. `assumptions`, in order:
   1. `Assumes you cancel each subscription listed. The app can't tell which ones you use.`
   2. `Compares dining, shopping and entertainment with your own lowest recent month, not with other people's spending.`
   3. `Assumes fees can be avoided completely.`
   4. `Doesn't look at groceries, bills, travel, interest or categories you created.`
   5. `Finds only subscriptions that repeat at least monthly, not yearly ones.`

### Report, route and tool

- `reports.ts`: `costCutsReport(data: DataSet)` returns exactly `{ asOf, months, cuts, total, unlabeled, assumptions }`, money as `formatCents`
  text. Each cut is `{ kind, category, current, target, saving, lowestMonth }`, plus `untrusted: { name }` for subscriptions only.
- `agent-inputs.ts`: `costCutsInput`, an empty strict object. `agent-api.ts`: `GET /api/agent/cost-cuts`, handled like `spending-limit`.
- `overview.ts` (shared and server): `Overview` gains `costCuts: CostCuts`, computed from the same data as `spendingLimit`.
- `mcp/src/server.ts` and `agent-tools.ts`: `get_cost_cuts`, registered like `get_spending_limit`; seventeen tools in total. The description
  says: what the three kinds are; `saving` is an estimate per month, so give the main assumptions with it; the app can't tell which
  subscriptions are used, so ask the user rather than telling them to cancel; `unlabeled` spending isn't looked at, so labeling it
  improves the list; if the user wants to act on a `category` cut, `propose_budget` can suggest its `target` as the limit; the agent
  can't cancel anything. `ChatSection.tsx` phrase: `Looked for ways to cut costs`.

### `packages/web/src/CostCutsSection.tsx`

`CostCutsSection({ costCuts }: { costCuts: CostCuts })`, placed right after `SpendingSection`. `<h2>` `Ways to cut costs`, then in order:

1. With cuts: `<p className="total">` `You could save about $76.67 a month.` Without: `<p>` `No savings found in your labeled spending.`
2. `<p className="note">`: `Based on 3 full months, January 2026 to March 2026.` (`formatMonth`, first and last of `months`), or when `months` is
   empty, `Comparing categories and fees needs two full calendar months of transactions.`
3. With cuts, a table labeled `Ways to cut costs` in the usual `table-scroll` wrapper, with columns `What to cut`, `Now`, `After` and `Saves`
   (the last three are monthly amounts, class `amount`). The first cell is a row header: `Cancel Streamhaven`; `Spend less on dining, as in
   February 2026` (category in lowercase); or `Avoid fees`.
4. If `unlabeledCents > 0`: `About $20.00 a month of spending has no label, so it isn't looked at. Label it to improve this list.`
5. With cuts: `<h3>What these estimates assume</h3>` and the assumptions as a list, always visible.

### Docs

README: a short "Ways to cut costs" section; seventeen tools, eleven that only read. `docs/architecture.md`: the tool list and count, the
rules above under "Planning rules", and "place to cut costs" moved from the Propose row to the Read row. Update "sixteen" in code
comments and test names.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the new overview field, section or tool count.
- **AC2** One checking account; `asOf` 2026-04-10. Spending: groceries 1000 on 2025-12-15; dining 30000, 20000 and 25000 in January, February
  and March 2026; a subscription of 1500 on the 3rd of January to April; a fee of 3500 in February; unlabeled 6000 in March. Then
  `months` is `["2026-01", "2026-02", "2026-03"]`, `totalCents` 7667, `unlabeledCents` 2000, and `cuts` in order are:

  | kind | `currentCents` | `targetCents` | `savingCents` | `lowestMonth` |
  |---|---|---|---|---|
  | category (dining) | 25000 | 20000 | 5000 | 2026-02 |
  | subscription | 1500 | 0 | 1500 | null |
  | fees | 1167 | 0 | 1167 | null |

- **AC3** Tests cover: each cadence's monthly amount; a saving of 499 skipped and 500 kept; a lowest month of 0 or below skipped; the tie for lowest
  month; card refunds reducing a category; an ended subscription left out; a subscription with older transactions labeled `entertainment`
  not counted twice; groceries, interest and a user's own category never listed; sort ties; inputs unchanged.
- **AC4** Tests cover: no transactions; one full month (`months` empty, subscriptions still listed); two full months; more than three; a month
  without transactions inside the range; months across a year end; a transaction id of `constructor`.
- **AC5** For `generateSampleData("2026-12-22")`, `months` is September to November 2026, the subscriptions are Ironworks Gym 3500, Streamhaven 1599
  and Tunevale 1099, `unlabeledCents` is above 0 and shopping isn't listed, because the sample leaves it unlabeled.
- **AC6** The report has exactly the keys above, with names only in `untrusted`. The route has the token, method, query, `no-store` and
  writes-nothing tests of `spending-limit`. Relabeling a transaction through `/api/label` changes `costCuts` in the reply.
- **AC7** An SDK client lists seventeen tools and can call `get_cost_cuts`, which is read-only; the chat allows it.
- **AC8** Dashboard tests cover every text above, each kind of row, the empty states, and a name of `<img src=x>` shown as text.
- **AC9** README.md and `docs/architecture.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **Code makes the recommendations, not the agent**, because the architecture says math is never done by the model. The architecture listed
  "place to cut costs" as something the agent proposes, but there is nothing to approve: the list changes nothing. Budgets remain the way to
  act on a category, through the existing `propose_budget`.
- **The savings target is the user's own lowest recent month**, not a fixed percentage or a national average, so each number can be traced to
  their data. Steady spending therefore gives no recommendation.
- **Only dining, shopping and entertainment are compared.** Groceries and transport are mostly needs, travel is too irregular for three
  months, and the app can't know whether a category the user created is optional.
- **Every detected subscription is listed**, since the app can't tell which are used. The total is what doing everything would save.
- **Three full months are compared, two at least**, enough to show a range while staying recent.
- **$5 is the smallest category saving shown**, to avoid noise. Subscriptions and fees have no minimum.
- **Unlabeled spending is reported but never guessed at**, following "based on labeled spending".
