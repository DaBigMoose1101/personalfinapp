# 025: Make and adjust charts

## Goal

On the Analysis page the user adds a chart with a form and edits any saved chart, including the agent's, with a live preview.
Money in and out gets its own adjustable chart at the top of the page. No agent is needed for any of it.

## Scope

**In:** an add and edit form, a dashboard save route, the cash flow chart, a confirmation before removing a chart, docs.

**Out:** new chart kinds or spec fields, saving the cash flow chart's choices, changing the cash flow table, undo, any change to the agent's tools,
to `saveChart`'s checks or to how saved charts are drawn.

## Approach

### `packages/shared/src/charts.ts` (stays free of zod)

```ts
type Show = ChartSpec["show"]; type GroupBy = ChartSpec["groupBy"];
export function allowedShows(groupBy: GroupBy): Show[];
export function allowedChartTypes(groupBy: GroupBy): ChartSpec["type"][];
export function showKey(show: Show): string;
export function sameChartSpec(a: ChartSpec, b: ChartSpec): boolean;
export function chartDataSet(accounts: Account[], transactions: OverviewTransaction[]): DataSet;
```

- `allowedShows`: month gives `[in] [out] [net] [in,out] [in,net] [out,net] [in,out,net]` in that order; category `[out]`; merchant `[in] [out]`.
- `allowedChartTypes`: month `["bar","line"]`; the others `["bar"]`.
- `showKey`: the values in the order in, out, net, joined with `,`, so `["net","in"]` gives `"in,net"`.
- `sameChartSpec`: moved unchanged from `server/src/charts.ts`, which re-exports it.
- `chartDataSet`: labels are `{ [tx.id]: { category, setBy: "user" } }` for transactions with a category, built with `Object.fromEntries` (safe for
  an id like `__proto__`). `setBy` is a placeholder that charts never read. Inputs unchanged.

### Server

`change-api.ts`: new path `POST /api/charts/save`, in `CHANGE_PATHS`: `saveChartInput`, then `saveChart(dir, data)`, reply `readOverview(dir)`. It is a
dashboard path, so the agent's token is refused. Update the route comments and counts.

### `packages/web/src/chart-form.ts` (new, pure)

```ts
export type ChartDraft = { title: string; type: ChartSpec["type"]; show: ChartSpec["show"]; groupBy: ChartSpec["groupBy"];
  category: string; merchant: string; months: string };           // "" means no filter
export const NEW_CHART: ChartDraft;                              // "", bar, ["out"], month, "", "", "12"
export function draftOf(spec: ChartSpec): ChartDraft;
export function withGroupBy(draft: ChartDraft, groupBy: ChartSpec["groupBy"]): ChartDraft;
export function readDraft(draft: ChartDraft): { spec: ChartSpec | null; titleBad: boolean; monthsBad: boolean };
export function merchantOptions(transactions: OverviewTransaction[]): string[];
```

- `withGroupBy` keeps `type` and `show` if still allowed (compare shows with `showKey`), else uses `"bar"` and `["out"]`. Other fields are kept.
- `readDraft`: title and months are trimmed. `titleBad`: empty, over 80 characters, or changed by `cleanBankText`. `monthsBad`: not digits only, or not
  1 to 36. `spec` is null only when `monthsBad`; otherwise it has the trimmed title even if bad (for the preview), and leaves out the `category` and `merchant` keys when `""`.
- `merchantOptions`: distinct non-null `cleanMerchant(tx.merchant)`, without `__proto__`, plain `sort()`.

### `packages/web/src/ChartForm.tsx` (new)

Props `{ start: ChartDraft; chartId?: string; charts; accounts; transactions; categories; saving; onChange; onClose: () => void }`.
`<form className="plan-form" noValidate aria-label=...>`, named `New chart` or `Edit chart <saved title>`, then the preview. Each control is inside its `<label>`, in this order:

| Label | Control |
|---|---|
| `Title` | text input, focused when the form opens |
| `Group by` | select: `Month`, `Category`, `Merchant`; a change applies `withGroupBy` |
| `Type` | select of `allowedChartTypes`: `Bar`, `Line` |
| `Show` | select of `allowedShows`, value `showKey`: `Money in`, `Money out`, `Net`, `Money in and out`, `Money in and net`, `Money out and net`, `Money in, out and net` |
| `Months` | text input, `inputMode="numeric"` |
| `Category` | select: `All`, the built-ins except transfer, card_payment and loan_payment, then the user's own |
| `Merchant` | select: `All`, then `merchantOptions`; a draft merchant not among them is added as `<name> (no transactions)` |

- Buttons: submit `Add chart` or `Save chart`, and `Cancel` (calls `onClose`, sends nothing). While `saving`, submit has `aria-disabled="true"` (never `disabled`) and does nothing.
- On submit, each problem is a `<p role="alert">` tied to its control with `aria-invalid` and `aria-describedby`, and nothing is sent: `Enter a title of 1 to 80 characters, without long numbers.`;
  `Enter a whole number from 1 to 36.`; for a merchant without transactions, `Choose a merchant that has transactions, or All.`
  A new chart that is `sameChartSpec` as a saved one: `You already have this exact chart.`
- Editing with nothing changed closes the form and sends nothing. Otherwise `onChange("/api/charts/save", spec)`, with `chartId` added when editing.
- The form closes only once `charts` holds the submitted spec (under `chartId` when editing): an effect on `charts` calls `onClose`. After a server error it
  stays open with its text, and `SaveStatus` shows the message. Live updates never change what is typed.
- **Preview**: `<div role="group" aria-label="Preview">` showing the trimmed title (or `Untitled chart`) and then the same note, drawing, legend and numbers
  as a saved chart, from `chartData(chartDataSet(accounts, transactions), spec)` in a `useMemo`. It makes no request. Its drawing and tables are named with the title
  `Preview`. When `spec` is null: `<p>Enter a number of months from 1 to 36 to see the preview.</p>`.

### `packages/web/src/ChartsSection.tsx`

- Gains `accounts`, `transactions` and `categories`. What `ChartFigure` draws between the title and the buttons becomes `ChartBody({ spec, data })`, shared with the preview.
- Under the heading: a button `Add a chart`, replaced by the form while open. With 20 or more charts and no form open, instead
  `<p className="note">You have 20 charts, the most allowed. Remove one to add another.</p>` (use `MAX_CHARTS`). Empty text: `No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".`
- Each figure has `Edit` (`aria-label="Edit chart <title>"`) and `Remove`. While editing, the form and preview replace the whole figure content. Several forms may be open.
- `Remove` opens `<div className="bank-confirm" role="group" aria-label="Remove chart <title>?">`: `This deletes the chart. Your transactions stay.`, then `Remove chart` and `Keep it`. Follow the confirmation in
  `EmailSection.tsx` for focus and saving: `Keep it` is focused on opening; confirming sends `/api/charts/remove` once and focuses the "Charts" heading (`tabIndex={-1}`). No `window.confirm`.
- Closing a form returns focus to its `Edit` or `Add a chart` button; if that button is gone (the limit was reached), to the heading.

### `packages/web/src/CashFlowSection.tsx` and `App.tsx`

- `CashFlowSection` moves above `ChatSection`, so it is first on Analysis. Between its note and its unchanged table, when `cashFlow` is not empty:
  selects `Period` (`Newest 3 months`, `6`, `12`, `24`, `All months`; starts at 12) and `Show` (the seven month choices above; starts at `Money in and out`), then
  a `note` with the months covered (`January 2026 to March 2026`, or one month), a bar `Chart` titled `Chart of money in and out`, and a legend when more than one value shows.
- `export function cashFlowPoints(cashFlow: MonthlyCashFlow[], months: number | null, show): ChartPoint[]`: the newest `months` (null is all), oldest first, with `shownCents`.
  Fewer months than asked: all there are. The choices stay through live updates and page changes, and reset on reload.

`styles.css`: a long merchant must not widen the page (`max-width: 100%` on `.plan-form` labels and selects). No inline styles.

### Docs

README: "Pages" (order), "Charts" (add, edit, preview, remove asks first) and the adjustable money in and out chart. `docs/architecture.md`: `POST /api/charts/save`, and that the preview is
computed in the browser by the same shared code.

## Acceptance criteria

- **AC1** `npm test` exits 0, with no new dependency and no zod in the web bundle.
- **AC2** For all 2 types x 3 groupings x 7 shows, `chartSpecSchema` accepts a spec exactly when `allowedChartTypes` and `allowedShows` offer it.
- **AC3** For a month, a category, a merchant and a filtered spec, `chartData(chartDataSet(o.accounts, o.transactions), spec)` equals that chart's `data` in the overview `o` from
  `readOverview`, with a rule, an agent label and an approved email expense in the data.
- **AC4** `POST /api/charts/save` creates and, with `chartId`, replaces a chart, and returns the overview with the revision one higher. A missing token or the agent's is 401.
  An unknown id, category or merchant, a 21st chart and a broken combination are each 400 and write nothing.
- **AC5** `withGroupBy` from `line` and `["in","net"]` to category gives `bar` and `["out"]`; to merchant from `["in"]` keeps `["in"]`. `readDraft` refuses months `""`, `0`, `37`, `1.5` and `-1`, and titles that are empty, of 81
  characters or holding a long number; ` 12 ` gives 12.
- **AC6** In the form, choosing Category leaves only `Bar` and `Money out`; Merchant only `Bar`, `Money in` and `Money out`; Month offers both types and all seven.
- **AC7** The preview changes with each field without any request, and shows the months sentence when months is bad.
- **AC8** Adding sends exactly the spec, and editing the spec plus `chartId`. Editing only the title of a chart with `show: ["net","in"]` keeps that order. Bad input, a duplicate, `Cancel` and an unchanged edit send nothing.
- **AC9** The form closes when the saved chart arrives, and stays open with its values after a server error, after a live update and after changing page.
- **AC10** At 20 charts the limit sentence replaces `Add a chart`, and editing still works.
- **AC11** `Remove` sends nothing until `Remove chart` is pressed, once; `Keep it` sends nothing. Focus moves as described above for add, edit, cancel, keep and remove.
- **AC12** "Money in and out" is the first `h2` on Analysis. Its chart shows 12 months of in and out at first, follows both selects, is absent without cash flow, and leaves the table as it was.
- **AC13** Hostile titles and merchants show as text, in the form and preview too. At 320px wide, with a form open and a 120-character merchant, the page doesn't scroll sideways (checked in a browser).
- **AC14** The docs contain what is listed under Docs.

Existing tests change only for the section order, the new props, the empty text and the added removal step.

## Test command

`npm test`

## Assumptions

- **"At the top of the page" means first on Analysis**, above the chat. The chat is otherwise unchanged.
- **The cash flow chart is bars only, and its choices aren't saved**: the request names only period and values. It doesn't count towards the 20 charts.
- **"Show" is one list of combinations**, not checkboxes, so an empty or invalid choice can't be made. New choices use the order in, out, net; an untouched order is kept.
- **"Valid" means what the server accepts.** A valid chart can still be empty, such as money in for Dining; the preview shows that.
- **The preview runs in the browser**, because the overview already holds every transaction and effective category. The server still checks and computes what is saved.
- **The last save wins** if the agent changes a chart while the user edits it. If the chart is removed meanwhile, its form closes and the edit is lost.
- **Two charts may share a title**, as with the agent. Only an exact copy is refused when adding.
- **Only removal in the dashboard asks first.** `remove_chart` is unchanged: the agent is already told to use it only when the user asks.
- **The form always offers a category's current name**, since categories can't be renamed or removed yet.
