# 006: Chart specs, build

## Summary

The agent can save, replace, list and remove charts, which appear in the open dashboard by
polling a revision number. Commits on `factory/006-chart-specs`; markers left in.

- `shared`: `chartSpecSchema`, tool inputs, new pure `charts.ts`, `Overview.revision` and `charts`.
- `server`: new `queue.ts` (enqueue moved from `labeling.ts`, plus the revision) and `charts.ts`;
  chart files in `storage.ts`; charts in the overview; the five routes; sample data removes charts.
- `mcp`: `save_chart`, `remove_chart`, `list_charts` (ten tools).
- `web`: `loadRevision`, `live.ts`, `ChartsSection.tsx`, `Chart.tsx`, styles.
- README.md and docs/architecture.md updated.

## Notes for reviewers

- **Spec reading.** In "`category` needs `show` to be exactly `["out"]`, and `merchant` ...", I took
  `category` and `merchant` as `groupBy` values (like `line` being a `type` value in the same
  sentence, and the "money in can't be grouped by category" assumption). The optional category and
  merchant filters go with any `show`.
- **Not specified, so I chose:** note text `<period>, Category: X, Merchant: Y`; group table headers
  `Category`/`Merchant`, `Size`, `Amount`; the numbers table is named `Numbers for <title>`; value
  labels mark the highest data value, zero, and the lowest if negative.
- **The agent's token now writes charts** (save and remove). The spec says this may need the
  user's approval at merge.
- **Browser check:** after round 1 the Charts section alone was screenshotted in headless Firefox
  at 900px and 380px, light mode. Dark mode and the full running app were not looked at. The repo
  has no linter configured, so none was run.
- **Against the stubs:** every new behaviour test failed, except a few schema tests
  (`type`, `show`, `groupBy`, `months` values and `chartIdInput`/`listChartsInput`), which check
  declarative zod fields that have no function body.
- **Existing tests changed** only for the new overview fields, the new "Charts" heading, and the
  tool count, plus added cases in `sample.test.ts` and `server.test.ts` (mcp).
- **Skeleton fix:** I had left the `Account` type import out of `shared/src/charts.ts`; added it.

## Functions

"Security-sensitive" marks code on paths, permissions, outside input or bank text.

| id | file (under packages/) | owner | security-sensitive |
|---|---|---|---|
| charts-report | server/src/agent-api.ts | qwen | yes |
| read-agent-report | server/src/agent-api.ts | qwen | yes |
| dashboard | web/src/App.tsx | qwen | no |
| app | web/src/App.tsx | qwen | no |
| apply-change | server/src/change-api.ts | qwen | yes |
| chart-scale | web/src/Chart.tsx | qwen | no |
| chart-month-label | web/src/Chart.tsx | qwen | no |
| chart-bars | web/src/Chart.tsx | qwen | no |
| chart-lines | web/src/Chart.tsx | qwen | no |
| chart | web/src/Chart.tsx | qwen | no |
| chart-note | web/src/ChartsSection.tsx | qwen | no |
| chart-numbers | web/src/ChartsSection.tsx | qwen | no |
| group-table | web/src/ChartsSection.tsx | qwen | yes |
| chart-figure | web/src/ChartsSection.tsx | qwen | yes |
| charts-section | web/src/ChartsSection.tsx | qwen | no |
| same-chart-spec | server/src/charts.ts | qwen | no |
| save-chart | server/src/charts.ts | qwen | yes |
| remove-chart | server/src/charts.ts | qwen | yes |
| chart-used-transactions | shared/src/charts.ts | qwen | yes |
| chart-shown-cents | shared/src/charts.ts | qwen | no |
| chart-month-points | shared/src/charts.ts | qwen | no |
| chart-group-points | shared/src/charts.ts | qwen | no |
| chart-data | shared/src/charts.ts | qwen | no |
| use-live-updates | web/src/live.ts | qwen | yes |
| load-revision | web/src/load.ts | qwen | yes |
| create-mcp-server | mcp/src/server.ts | qwen | yes |
| sort-charts | server/src/overview.ts | qwen | no |
| read-overview | server/src/overview.ts | qwen | no |
| enqueue | server/src/queue.ts | qwen | no |
| current-revision | server/src/queue.ts | qwen | no |
| write-sample-data | server/src/sample.ts | qwen | yes |
| check-chart-fields | shared/src/schemas.ts | qwen | yes |
| respond-to-api | server/src/server.ts | qwen | yes |
| list-chart-ids | server/src/storage.ts | qwen | yes |
| list-charts | server/src/storage.ts | qwen | yes |
| write-chart | server/src/storage.ts | qwen | yes |
| delete-chart | server/src/storage.ts | qwen | yes |

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm test`, 1097 passed |
| 2 | yes | shared/src/chart-schema.test.ts |
| 3 | yes | shared/src/charts.test.ts, "agrees with cash flow on the sample data" |
| 4 | yes | shared/src/charts.test.ts |
| 5 | yes | server/src/charts.test.ts (including 30 parallel saves) |
| 6 | yes | server/src/chart-storage.test.ts, charts.test.ts, charts-http.test.ts |
| 7 | yes | server/src/charts-http.test.ts |
| 8 | yes | server/src/charts-http.test.ts, queue.test.ts, charts.test.ts |
| 9 | yes | mcp/src/server.test.ts |
| 10 | yes | web/src/live.test.tsx |
| 11 | yes | web/src/charts.test.tsx |
| 12 | yes | sample.test.ts, web/src/bundle.test.ts, `git status` clean after the run |
| 13 | yes | README.md, docs/architecture.md (read, not tested) |

## Tests

`npm test` (type check, then vitest) after round 2: 50 files, 1097 tests, all passed.

## Review responses

### Round 1

| Required change (reviewer) | What was done | Shown by |
|---|---|---|
| `saveChart` wrote before reading data (code; security suggestion) | Data is read once, before any write; `hasData` is computed before writing | charts.test.ts, "writes nothing when ... is damaged" (4 files, new and replace) |
| `GroupTable` row keys could collide (code; security, UX suggestions) | Keys are `name:<name>`, `none`, `rest` | charts.test.tsx, "gives rows unique keys" |
| Value labels overlap (UI, UX) | The zero label stays; a label within 14 units moves away, up if positive, down if negative; top margin and height grew | charts.test.tsx, "keeps value labels apart" (4 cases); screenshot |
| Large negative labels clipped (UI; code suggestion) | `PLOT.left` 90 to 130, width 540 to 500 | charts.test.tsx, "leaves room left of the plot"; screenshot with -$12,345,678.90 |
| Long merchant names push amounts out of view (UI) | Name cells wrap, minimum 8rem (CSS) | screenshots at 900px and 380px; no automated test, jsdom has no layout |

Suggestions taken: the four contradictory doc comments; `save_chart` description now says the whole
chart is replaced; month cells of the numbers table don't wrap; margin around "Show the numbers".

Not taken (beyond the spec, left for the coordinator or user): messages on the schema `refine`
calls; moving focus after Remove; telling apart charts with the same title; `<title>` on bars;
legend line swatches; `dominant-baseline` on value labels.

### Round 2 and rework

| Required change (from) | What was done | Shown by |
|---|---|---|
| Highest and lowest labels overlap when all values are negative (rework.md; code and UI reviews) | The highest's label goes 14 units above the lowest's when they would be closer; the lowest's stays | charts.test.tsx, three new "keeps value labels apart" cases, including both reviewers' values |

No browser check this round; the fix is shown by the label positions in jsdom.

Not taken (optional): the double label lookup in `groupPoints`; the chart opening scrolled to the
left at 380px; names breaking inside words at 380px; legend line swatches; and the round 1 items
listed above.

## Qwen

37 functions: 29 passed first try, 8 were patched (7 once, `remove-chart` twice), none fell back
to Claude. Separately, the first `charts-server` call wrote nothing (cut off mid-reply); it
succeeded after splitting the brief in two. Patched faults: missing `await` (save-chart,
remove-chart twice), strict index or null type errors (chart-group-points, chart-numbers,
group-table, chart-lines), a wrong bar offset (chart-bars), and a change's reply skipping the
older-revision check (app).

Round 1: three more patch calls (`save-chart`, `group-table`, `chart`), all passed first time. The counts
above are for the first build; over both, 28 functions were never patched and 9 were (`chart` is the
ninth).

Round 2: one patch call (`chart`), passed first time. `chart` has now been patched twice.
