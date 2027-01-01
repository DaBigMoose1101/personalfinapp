VERDICT: PASS

## Required changes

None.

## Suggestions

None.

## What was checked

All 19 generated functions were read, the security-sensitive ones line by line.

- **Save route** (`packages/server/src/change-api.ts`, `applyChartSave`): the path is in `CHANGE_PATHS` and is not under
  `/api/agent/`, so `server.ts` requires the dashboard token. A missing, wrong or agent token gets 401 before the body is read.
  The body goes through the strict `saveChartInput`. `saveChart` accepts a `chartId` only if it is in `listChartIds`, so
  `../rules` can't reach a file path. Errors name the field, never the value. Tests cover each of these over HTTP, including
  that no chart is added or changed.
- **Prototype keys**: `chartDataSet` uses `Object.fromEntries`, and `chartData` reads labels with `Object.hasOwn` and groups
  with a `Map`. `__proto__` and `constructor` ids and merchants are safe, and tested. The `__proto__` merchant is also
  refused by the server.
- **XSS**: titles, merchants and categories are only React text or attribute values. There is no `dangerouslySetInnerHTML`.
  Hostile-text tests cover the preview (title and merchant) and the form's merchant list.
- **Removal**: nothing is sent until `Remove chart` is pressed, and it then sends only that chart's id. Tested, also while saving.
- **Data exposure**: the preview makes no request; nothing is logged, stored in the browser or put in a URL. Test fixtures
  are made up (the card number is the standard `4111...` test number).
- **Dependencies**: no `package.json` or lockfile change.

Ran the six related test files (`chart-save-http`, `chart-choices`, `chart-editor`, `chart-form`, `cash-flow-chart`,
`bundle`): 96 tests passed. The full `npm test` was not rerun.
