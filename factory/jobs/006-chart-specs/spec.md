# 006: Chart specs

## Goal

The user asks the agent for a chart ("show my dining by month"). The agent saves a small JSON spec, and the chart
appears in the open dashboard within a few seconds, without a reload. Code computes every number, and the agent
never writes UI code.

## Scope

**In:** `save_chart` (create or replace), `remove_chart` and `list_charts` tools; a "Charts" section with a Remove
button; bar and line charts; live updates for every change made through the app, labels and rule suggestions included; docs.

**Out:** a chart editor in the dashboard; reordering; pie or stacked charts; custom metrics; balances over time;
fixed date ranges; image export; live updates after `npm run sample-data` (another process: reload the page).

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no new dependencies, no zod in the web
bundle, no inline styles (the CSP blocks them; SVG attributes are fine). Use a `Map` for sums keyed by bank text.

### `packages/shared/src`

- **`schemas.ts`**: `chartSpecSchema`, a strict object, and type `ChartSpec`.

  | Field | Values |
  |---|---|
  | `title` | 1 to 80 characters, and `cleanBankText(title) === title` |
  | `type` | `"bar"` or `"line"` |
  | `show` | array of 1 to 3 different values from `"in"`, `"out"`, `"net"` |
  | `groupBy` | `"month"`, `"category"` or `"merchant"` |
  | `months` | integer 1 to 36: the newest months of data to cover |
  | `category` | optional `categorySchema`, but not `transfer`, `card_payment` or `loan_payment` (never in or out) |
  | `merchant` | optional, 1 to 240 characters, not `"__proto__"` |

  Cross-field errors: `line` needs `groupBy: "month"` (path `type`); `category` needs `show` to be exactly `["out"]`,
  and `merchant` exactly `["in"]` or `["out"]` (path `show`).
- **`agent-inputs.ts`**: `saveChartInput` has the same fields and rules, with `months` defaulting to 12, plus an optional
  `chartId` (`z.uuid()`). Share the field definitions and the cross-field check; don't extend a refined schema.
  `chartIdInput`: `{ chartId }`. `listChartsInput`: `{}`. Describe the cross-field rules in the field descriptions,
  because JSON Schema can't show them.
- **`charts.ts`** (new, in `exports`, pure, no zod): `MAX_CHARTS = 20`, `MAX_CHART_GROUPS = 10`, and
  `chartData(data: DataSet, spec: ChartSpec): ChartData`.

  ```ts
  type ChartPoint = { name: string | null; cents: number[] };  // cents in the order of spec.show
  type ChartData = {
    months: { from: string; to: string } | null;               // YYYY-MM
    points: ChartPoint[];
    rest: { groups: number; cents: number } | null;
  };
  ```

  - The months are the newest `spec.months` of `monthlyCashFlow` over ALL the data, before filters. No
    transactions: `{ months: null, points: [], rest: null }`.
  - Use the transactions in those months that match `category` (effective label) and `merchant` (`cleanMerchant`),
    when given. Each contributes `flowOf(...)`; net is in minus out. Never return `-0`.
  - `month`: one point per month, **oldest first**, with zeros where nothing matches. `rest` is null.
  - `category` or `merchant`: skip zero contributions; name null means unlabeled or no merchant. Sort by cents
    descending, then name (plain `<`, null last). Keep 10; `rest` counts and sums the others, or is null.
- **`overview.ts`**: `Overview` gains `revision: number` and `charts: { id: string; spec: ChartSpec; data: ChartData }[]`,
  sorted by title, then id (plain `<`).

### `packages/server/src`

- **`queue.ts`** (new): move `enqueue` here from `labeling.ts`. Add `currentRevision(): number`, which starts at 1 and
  goes up by 1 when any queued task settles, failed ones too, **before** the caller's promise settles.
- **`storage.ts`**: `charts/<uuid>.json`, holding a `ChartSpec`: `listChartIds`, `listCharts(dir): Promise<{ id; spec }[]>`,
  `writeChart(dir, id, spec)`, `deleteChart(dir, id)`. Same rules as the four proposal functions; the error is
  `RangeError("Bad chart id")`.
- **`charts.ts`** (new), both inside `enqueue`; expected failures throw `ChangeError` 400 with nothing written.
  (The MCP client hides the text of a 404, so these are 400.)
  - `saveChart(dir, input): Promise<{ chartId: string; hasData: boolean }>`. Checks, in order: unknown `chartId`:
    `That chart no longer exists.`; unknown category: the existing `NO_CATEGORY` text; no transaction with that
    cleaned merchant: the existing `NO_MATCH` text. With a `chartId`, replace that chart. Without one, if a chart has
    an identical spec, return its id and write nothing; if there are already 20:
    `There are already 20 charts, which is the most allowed. Remove one first.`; else write under `randomUUID()`.
    `hasData` is true if any cents value in the chart's points is not 0. `chartId` is never stored in the file.
  - `removeChart(dir, chartId): Promise<void>`. Unknown: `That chart no longer exists.`
- **`overview.ts`**: `readOverview` reads `currentRevision()` **before** any file, so a change during the read
  causes one more refresh instead of being missed. It fills in `charts` from the effective labels.
- **Routes**, with the existing order of checks, limits, headers and error forms:

  | Route | Token | 200 reply |
  |---|---|---|
  | `POST /api/agent/save-chart` | agent | `saveChart`'s result |
  | `POST /api/agent/remove-chart` | agent | `{ "removed": true }` |
  | `GET /api/agent/charts` | agent | `{ charts: [{ id, type, show, groupBy, months, category, untrusted: { title, merchant } }] }`; a missing category or merchant is null; same order as the overview |
  | `POST /api/charts/remove` | dashboard | the new `Overview` |
  | `GET /api/revision` | dashboard | `{ "revision": n }`, without reading any data |

- **`sample.ts`**: `writeSampleData` also deletes the sample set's charts (valid chart names only, even if damaged).

### `packages/mcp/src/server.ts`

Three more tools, ten in total. `list_charts` has `readOnlyHint: true`. `save_chart` and `remove_chart` have
`readOnlyHint: false, destructiveHint: true, idempotentHint: true` for `save_chart` and `idempotentHint: false` for
`remove_chart`. Descriptions say: charts appear in the dashboard at once; the app computes the numbers; pass `chartId`
to change a chart instead of adding another; get ids from `list_charts`; copy names exactly; the cross-field rules;
remove a chart only when the user asks.

### `packages/web/src`

- **`load.ts`**: `loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null>`. 200 gives the
  number, 401 `"locked"`, anything else null. Never rejects.
- **`live.ts`** (new): hook `useLiveUpdates(token: string | null, revision: number | null, onOverview, onLocked): void`.
  Does nothing while either value is null. Otherwise, 2 seconds after the last check finished, it checks again: skip
  the request while `document.hidden`; if the revision differs, call `loadOverview` and pass a loaded result to
  `onOverview`. `"locked"` from either request calls `onLocked` and stops. Other failures keep the page and try again
  next time. Unmounting clears the timer and aborts requests.
- **`App.tsx`**: pass the loaded overview's revision, or null. Ignore any overview whose `revision` is lower than the
  one shown, so a slow refresh can't undo a save. Search text, "Show more", the chosen month and focus stay.
- **`ChartsSection.tsx`** (after "Spending by category"): heading `Charts`. With none:
  `No charts yet. Ask your agent for one, such as "chart my dining spending by month".` Each chart is a `<figure>`:
  - `<figcaption>` with the title, and a note with the period (`January 2026 to December 2026`, or one month) and any
    category or merchant filter.
  - By month: `<Chart>` in a `table-scroll` box, a legend if `show` has more than one value (`Money in`, `Money out`,
    `Net`), and `<details>` with summary `Show the numbers` and a table of months and `formatCents` amounts.
  - By category or merchant: a table of name, bar (a small `aria-hidden` SVG) and amount. Null is `Unlabeled` or
    `No merchant`; `rest` is a last row, `All others (<n>)`.
  - No points: `Nothing to show for this period.` in place of the drawing.
  - `Remove`, named `Remove chart <title>`, posts `{ chartId }` to `/api/charts/remove`, with `aria-disabled` while saving.
- **`Chart.tsx`**: a plain SVG with `role="img"` and the title as its name. The scale always includes 0, bars start
  at the zero line, and negative values go below it. All-zero data must not produce `NaN`. Lines also draw a dot per
  point, so one month is visible. Label the highest value, the lowest if negative, zero, and every
  `ceil(n / 6)`th month. Series colors are CSS classes that work in light and dark; `net` lines are also dashed.
  Put the scale in a pure, tested function.

### Docs

README: ten tools, what the chart tools do, live updates, and that `npm run sample-data` removes charts.
`docs/architecture.md`: the spec format, the revision check, and that the agent's token can save and remove charts.

## Acceptance criteria

- **AC1** `npm ci && npm test` exits 0. Existing tests change only where this spec changes behaviour (tool count, new
  overview fields, new requests).
- **AC2** Schema tests cover each limit, each cross-field rule with its path, unknown keys, and the default of 12.
- **AC3** For `generateSampleData("2026-12-22")`, a by-month chart of in, out and net equals `monthlyCashFlow`
  reversed, and a one-month by-category chart plus `rest` adds up to that month's `outCents`.
- **AC4** `chartData` tests cover filters, empty months, refunds giving negative values, null names, a merchant named
  `constructor`, ties, more than 10 groups, no data, and unchanged inputs.
- **AC5** `saveChart` and `removeChart` tests cover every case above, with nothing written on failure. Thirty parallel
  different saves leave exactly 20 charts.
- **AC6** Path tricks as a chart id (`../rules`) are refused and touch no file. A damaged chart file gives a 500 that
  names the file but not its contents.
- **AC7** HTTP tests for all five routes: success, missing token, the other side's token (401), wrong Host or Origin,
  wrong method (405), and `no-store`; for the POST routes also bad input without echo, and 413.
- **AC8** The revision rises after a label, rule, category or chart change, and an overview returned by a change
  carries the revision that includes it. `/api/revision` works even when a data file is damaged.
- **AC9** An SDK client lists exactly ten tools with the hints above. It saves, lists, replaces and removes a chart
  against a running server, and gets the "isn't running" message when it is stopped.
- **AC10** Dashboard tests with fake timers: a new revision shows a new chart without a reload while the search text
  stays; the same revision loads no overview; a hidden page sends nothing; a failed check keeps the page and
  recovers; 401 shows the locked page; an older overview is ignored; unmounting stops the checks.
- **AC11** Drawing tests: bar and line, a single month, negative values and all zeros (no `NaN` in the markup);
  the numbers table matches; a title or merchant such as `<img src=x>` shows as text; Remove sends the right request.
- **AC12** `npm run sample-data` removes charts. The "no zod in the web bundle" test passes. Tests use only
  temporary data directories, and `git status` is clean afterwards.
- **AC13** README.md and `docs/architecture.md` are updated.

## Test command

`npm test`

## Assumptions

- **`list_charts` is added** although only save and remove were asked for: without it, an agent in a new conversation
  couldn't find the chart to change or remove.
- **Charts apply without approval**, as the architecture says. The dashboard gets a Remove button so the user can undo one.
- **"Live" means within about 2 seconds, by polling** a tiny revision number. It is simpler than a held-open stream,
  needs no reconnect logic, and keeps the token in a header (`EventSource` can't send one).
- **Live updates cover labels and suggestions too**, since job 005 left them to this job and the mechanism is the same.
- **The dashboard doesn't announce that updates have stopped** when the app is closed; the next save shows the
  existing message.
- **Charts cover the newest months of data**, not fixed dates, so they stay current. The current month may be partial.
- **Money in can't be grouped by category**, matching `get_money_flow`, which groups it by payer only.
- **Hand-written SVG instead of a chart library**: two simple forms don't justify a dependency.
- **Charts are sorted by title**, which avoids storing an order. The limit of 20 keeps the page and replies small.
- **Titles count as untrusted** when read back, because the agent may have copied bank text into them.
- **The agent's token gains write access** to charts only. The architecture plans this, but it may still need the
  user's approval at merge, as in jobs 004 and 005.
