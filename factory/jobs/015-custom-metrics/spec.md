# 015: Custom metrics

## Goal

The user tracks a number the app doesn't have, such as "share of income saved" or "average dining per month", without new code. A
metric is a small JSON definition. The agent suggests one and the user approves it, or the user adds one with a form in the
dashboard. The app computes every number.

## Scope

**In:** the definition format and its calculation; `propose_metric` and `get_metrics` tools; approve, reject, add and remove in the
dashboard; a preview of the result before approval; docs.

**Out:** formulas, expressions or any executable text; metrics built from other metrics; account, amount or date-range filters; editing
a definition (remove and add, or ask for a new suggestion); metrics in charts, alerts or targets; the agent removing or approving a
metric; built-in starter metrics; new dependencies.

## Approach

Repo conventions apply: ESM, `.ts` import extensions, tests beside the code, integer cents, never `-0`, inputs never changed, plain `<`
sorting, labels read only through `Object.hasOwn`, a `Map` for sums keyed by bank text, no zod or inline styles in the web bundle, bank
text only as React text or inside `untrusted`.

### Definition: `packages/shared/src/schemas.ts`

`metricFields`, `metricSpecSchema` (strict, with `superRefine(checkMetricFields)`) and type `MetricSpec`, stored in `metrics/<uuid>.json`:

| Field | Values |
|---|---|
| `name` | 1 to 60 characters, and `cleanBankText(name) === name` |
| `operation` | `"sum"`, `"average"`, `"count"`, `"ratio"`, `"change"` |
| `of` | `"in"`, `"out"`, `"net"` |
| `ratioTo` | `"in"` or `"out"`; required for `ratio`, refused for the others (path `ratioTo`) |
| `groupBy` | `"none"`, `"month"`, `"category"`, `"merchant"`; must be in `allowedGroupings(operation, of)` (path `groupBy`) |
| `months` | integer 1 to 36 |
| `fullMonths` | boolean |
| `category`, `merchant` | optional filters, the same rules as `chartFields.category` and `chartFields.merchant` |

`metricProposalSchema` is `{ kind: "metric", metric: MetricSpec }`, added to `proposalSchema`.

### Calculation: `packages/shared/src/metrics.ts` (new, exported as `./metrics`, pure, no zod)

```ts
export const MAX_METRICS = 20;
export const MAX_METRIC_GROUPS = 10;
export function allowedGroupings(operation: MetricSpec["operation"], of: MetricSpec["of"]): MetricSpec["groupBy"][];
export type MetricValue = { value: number | null; percent: number | null };  // percent only for "change", else null
export type MetricResult = {
  unit: "cents" | "count" | "percent";                     // count: "count"; ratio: "percent"; others: "cents"
  months: { from: string; to: string } | null;             // YYYY-MM; null means not enough data
  previousMonths: { from: string; to: string } | null;     // only for "change"
  rows: (MetricValue & { name: string | null })[];
  rest: (MetricValue & { groups: number }) | null;
};
export function metricResult(data: DataSet, spec: MetricSpec): MetricResult;  // data.labels are effective labels
export function formatMetricValue(unit: MetricResult["unit"], value: number): string;
```

- `allowedGroupings`, in this order: `none` always; `month` unless the operation is `average` or `change`; `category` only if `of` is
  `out`; `merchant` only if `of` is `in` or `out`.
- **Months.** Start from the months of `monthlyCashFlow` over all the data, before filters. With `fullMonths`, drop the earliest and the
  newest, which may be partial. The period is the newest `spec.months` of what is left, or all of them if there are fewer. For `change`
  the period needs exactly `spec.months`, and the previous period is the same number of months just before it; fewer than twice
  `spec.months` available is not enough data. Not enough data, or no months: `months` and `previousMonths` null, `rows` `[]`, `rest` null.
- **Matching.** A transaction in the period counts if it passes the `category` (effective label) and `merchant` (`cleanMerchant`)
  filters, as in `chartTransactions`. Its contribution is `flowOf(...)`: `in`, `out`, or in minus out. Contributions of 0 are skipped.
- **Operations**, on the matching contributions of each row:
  - `sum`: their total.
  - `average`: `Math.round(total / number of months in the period)`, so an average per month.
  - `count`: how many there are. Refunds that reduce `out` count too.
  - `ratio`: total divided by the total of `ratioTo` over **all** transactions of the period, filters ignored (for `groupBy: "month"`, of
    that month), as a percent: `Math.round(x * 1000) / 10`. Null if the divisor is 0 or less.
  - `change`: the period's total minus the previous period's. `percent` is that divided by the previous total, rounded the same way, or null
    if the previous total is 0 or less.
- **Rows.** `none`: one row, name null, even when nothing matches (0). `month`: one row per month, oldest first, zeros included.
  `category` and `merchant`: one row per group with a contribution in either period (name null means unlabeled or no merchant), sorted by
  absolute `value` descending (null as 0), then name, null last. Keep 10; `rest` applies the operation to the others' combined
  contributions, or is null.
- `formatMetricValue`: cents as `formatCents`; count as `toLocaleString("en-US")`; percent as `value.toFixed(1)` plus `%`.

### Inputs, storage and changes

- **`agent-inputs.ts`**: `proposeMetricInput` has the metric fields and cross-field check, with `groupBy` defaulting to `"none"`, `months` to 3 and
  `fullMonths` to true; its descriptions state the cross-field rules. `addMetricInput` is `metricSpecSchema`. `metricIdInput` is `{ id }` (UUID).
  `metricsInput` is an empty strict object. Approve and reject use `proposalIdInput`.
- **`server/src/storage.ts`**: `listMetricIds`, `listMetrics(dir): Promise<{ id; spec }[]>`, `writeMetric`, `deleteMetric`, with exactly the rules of the
  four chart functions; the error is `RangeError("Bad metric id")`.
- **`server/src/metrics.ts`** (new). Every change runs inside `enqueue`; expected failures throw `ChangeError` with nothing written. Two shared checks,
  in this order: an unknown category is 400 `NO_CATEGORY`; a merchant no transaction has is 400 `NO_MATCH` (as in `saveChart`).
  The **limit** check: the name is new and the distinct names of saved metrics and waiting metric proposals already number 20: 400
  `There are already 20 metrics, counting suggestions, which is the most allowed.`
  - `proposeMetric(dir, input): Promise<{ status: "waiting for the user's approval"; proposalId: string }>`: the shared checks; an identical saved
    definition: 400 `That metric already exists.`; an identical waiting one: return its id, write nothing; the limit; then write under
    `randomUUID()`, and only then delete other waiting metric proposals with that name.
  - `addMetric(dir, input): Promise<void>`: the shared checks; a saved metric has that name: 400 `You already have a metric with that name.`; the
    limit; then write under `randomUUID()`. A waiting suggestion with that name stays.
  - `approveMetric(dir, id): Promise<void>`: no waiting proposal of kind `metric` with that id: 404 `NO_PROPOSAL`. Write its definition over the
    first saved metric with the same name, else under `randomUUID()`; then delete the proposal.
  - `rejectMetric(dir, id): Promise<void>`: deletes a waiting metric proposal; any other id is 404 `NO_PROPOSAL`.
  - `removeMetric(dir, id): Promise<void>`: not in `listMetricIds`: 404 `That metric no longer exists.`
  - `readMetrics(dir, data)`: the two overview lists below. `metricsReport(dir)`: what `get_metrics` returns.
- **`overview.ts`** (shared and server): `Overview` gains `metrics: { id; spec; result }[]` and
  `metricProposals: { id; spec; result; replaces: boolean }[]`, both sorted by name, then id. `replaces` says a saved metric has that name.
- **`metricsReport`** returns `{ metrics, waiting }`. Each entry is `{ operation, of, ratioTo, groupBy, months, fullMonths, category, covers,
  comparedWith, rows, rest, untrusted: { name, merchant } }`, with missing optional fields null, and `covers` and `comparedWith` being `months` and
  `previousMonths` of the result. A row is `{ group, value, percent }`, plus `untrusted: { merchant }` with `group` null when grouped by merchant.
  `rest` is `{ groups, value, percent }` or null. Values and percents are `formatMetricValue` text or null.
- **`sample.ts`**: `writeSampleData` also deletes the sample set's metrics, damaged ones included.

| Route | Token | 200 reply |
|---|---|---|
| `POST /api/agent/propose-metric` | agent | `proposeMetric`'s result |
| `GET /api/agent/metrics` | agent | `metricsReport` |
| `POST /api/metrics/add`, `/approve`, `/reject`, `/remove` | dashboard | the new `Overview` |

The existing order of checks, limits, headers and error forms applies. Handle the POST routes in one `applyMetricChange`, like `applyDebtChange`.

### Tools: `packages/mcp/src/server.ts`, `agent-tools.ts`, `agent/AGENTS.md`

`propose_metric` (`CHANGES`) and `get_metrics` (`readOnlyHint: true`), nineteen tools in total. Descriptions say: call `get_metrics` first; the app computes the
numbers, so send none; what each operation means and the cross-field rules; copy category and merchant names exactly; a suggestion does
nothing until the user approves it in the dashboard; the same name replaces the waiting suggestion, and approval replaces the saved metric;
only the user can remove one. `AGENTS.md`: metrics join budgets and goals as suggestions. Chat phrases: `Suggested a metric` and
`Looked at your metrics`.

### Dashboard: `packages/web/src/MetricsSection.tsx`

`MetricsSection({ metrics, proposals, categories, transactions, saving, onChange })`, right after `ChartsSection`, always shown.

- `metricSummary(spec): string` describes the whole definition in one sentence, joined in this order:
  1. `Total money out`, `Average money out per month`, `Number of transactions with money out`, `Money out as a share of all money in`, or
     `Change in money out`. `of` reads `money in`, `money out` or `net money` (for `count` of `net`: `money in or out`).
  2. ` in Dining` (`categoryLabel`), then ` at <merchant>`, for the filters given.
  3. `, by month`, `, by category` or `, by merchant`.
  4. `, over the newest 3 full months` (or `newest full month`; without `full` if `fullMonths` is false).
  5. For `change`: `, compared with the 3 months before` (or `the month before`).
- `<h2>Your metrics</h2>`. With none: `No metrics yet. Add one below, or ask your agent for one, such as "track the share of my income I save".`
  Each saved metric shows its name, summary, the months covered, its result, and `Remove` (named `Remove metric <name>`).
- The result: one value for `none`; otherwise a table of name and value, with `All others (<n>)` for `rest`, `Unlabeled` or `No merchant` for null, and
  `formatMonth` for months. `change` values read `+$50.00 (+25.0%)` or `-$50.00 (-20.0%)`, without the brackets if `percent` is null and without a
  sign for 0. A null value reads `Not available`. `months` null reads `Not enough data yet.`
- `<h2>Suggested metrics</h2>`, only with proposals: the same content as a preview, `Replaces your current metric with this name.` when `replaces`, and
  `Approve` and `Reject` (named `Approve metric <name>`, `Reject metric <name>`), each sending `{ id }`.
- A closed `<details>` with summary `Add a metric` holds a form: `Name`; `Calculate` (Total, Average per month, Number of transactions, Share, Change);
  `Of` (Money in, Money out, Net); `As a share of` (All money in, All money out), only for Share; `Group by`, offering only `allowedGroupings` and
  returning to `Nothing` when the choice stops being allowed; `Category` (`All`, then built-in and own categories except the three that never count);
  `Merchant` (`All`, then the distinct `cleanMerchant` values, sorted, without `"__proto__"`); `Months` (1 to 36); `Only full months` (checkbox).
  It starts as Total, Money out, Nothing, All, All, 3 and checked. `Add metric` sends the definition, name trimmed, unused optional fields
  left out. A bad name or month count sends nothing and shows, with `role="alert"` and linked to its field, `Enter a name of 1 to 60 characters,
  without long numbers.` or `Enter a whole number from 1 to 36.` The form keeps its values after a server error or live update, and resets once
  a saved metric with the submitted name appears.
- While `saving`, buttons get `aria-disabled="true"` and do nothing.

### Docs

README: a "Your metrics" part, nineteen tools (twelve that only read, seven that change things), and that `npm run sample-data` removes metrics.
`docs/architecture.md`: the definition format, the rules above, the proposal kind, the tool names in the permission rule, and that the agent's token can
suggest metrics but not add, approve, reject or remove them. Update tool and route counts in code comments and test names.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the tool count, the new overview fields and the new section.
- **AC2** Schema tests cover every limit, each cross-field rule with its path, unknown keys, the input defaults, and the new proposal kind beside the others.
- **AC3** One checking account: groceries 1000 on 2025-12-15; income 300000 on the 5th of January to April 2026; dining 30000 at Bistro in January, 20000 at Cafe in
  February, 25000 at Bistro in March and 10000 at Cafe on 2026-04-10. With `fullMonths` true and 3 months unless stated:

  | Metric | Result |
  |---|---|
  | sum, average, count of `out`, category dining | 75000, 25000, 3 |
  | ratio of `net` to `in` | 91.7 |
  | ratio of `out` to `in`, category dining | 8.3 |
  | change of `out`, dining, 1 month | 5000, percent 25, `2026-03` against `2026-02` |
  | change of `out`, dining, 2 months | not enough data |
  | sum of `out`, dining, by merchant | Bistro 55000, Cafe 20000 |
  | sum of `out`, 1 month, `fullMonths` false | 10000, `2026-04` |

- **AC4** Calculation tests also cover: no transactions; no full month; card refunds; transfers; a divisor of 0 (null); a month row with its own divisor; a previous
  total of 0; a group only in the previous period; more than 10 groups, with `rest`, for each operation; ties; null names; a merchant and a transaction id named
  `constructor`; no `-0`; unchanged inputs. For `generateSampleData("2026-12-22")`, sum of `out` by month equals `monthlyCashFlow`.
- **AC5** Change tests cover every case above in order, with nothing written on failure. A proposal never changes `metrics/`. Thirty parallel
  suggestions with different names leave exactly 20. Approving a same-name metric leaves one file with the new definition.
- **AC6** An id of another kind, an unknown id and `../rules` are refused and touch no file. A budget, goal or rule route refuses a metric proposal's id. A damaged
  metric or proposal file gives a 500 that names the file but not its contents. A valid definition file put in `metrics/` by hand appears after a reload.
- **AC7** HTTP tests for all six routes: success, missing token, the other side's token (401), wrong Host or Origin, wrong method (405), `no-store`; for POST also bad
  input without echo, and 413. The GET writes nothing.
- **AC8** An SDK client lists exactly nineteen tools with the hints above, suggests a metric against a running server, and sees it in `get_metrics` as waiting and, after
  approval, as saved. `agent-restrictions.test.ts` expects the nineteen.
- **AC9** Dashboard tests cover: the summary for each operation, filter, grouping and month form; each result form and empty state; every button's request
  body; the form's defaults, conditional fields, errors, kept values and reset; `saving`; a name and merchant of `<img src=x>` shown as text.
- **AC10** `npm run sample-data` removes metrics. The "no zod in the web bundle" test passes. Tests use only temporary data directories.
- **AC11** README.md, `docs/architecture.md` and `agent/AGENTS.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **"Added by the user" means a dashboard form** that writes the definition file, because the server is the only process that writes the data directory. A valid file
  added by hand works too, but needs a UUID as its name.
- **User-added metrics need no approval**; only the agent's do, as the architecture says.
- **A metric combines one operation, up to two filters and one grouping**, the list in the architecture. Free formulas would amount to code.
- **An average is per month**, not per transaction, matching how the app reports spending elsewhere.
- **A ratio compares with all money in or out**, which covers savings rate and share of spending. A ratio between two filtered sums is left out.
- **Change compares equal, adjacent periods**, and full months are the default, because a partial month would look like a drop.
- **A suggestion can't be edited**, only approved or rejected. The preview shows what it gives, and the agent can suggest another.
- **One metric per exact name, 20 at most**, like goals. Approval replaces, with a notice; adding refuses, so the user can't overwrite one by accident.
- **`get_metrics` is added** although not requested, so the agent can avoid repeats and answer from the user's metrics.
- **Names count as untrusted** when read back, because the agent may have copied bank text into them.
- **The agent's token gains the right to suggest metrics**, as the architecture plans. This may still need approval at merge.
