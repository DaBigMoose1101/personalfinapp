target: packages/server/src/change-api.ts
markers: apply-chart-save

## Functions
```ts
// FACTORY:BEGIN apply-chart-save
/**
 * The dashboard's POST /api/charts/save. `data` is the parsed JSON body. saveChartInput
 * safeParse fails: return invalidReply(result.error). Else saveChart(dir, result.data), and
 * reply { status: 200, body: JSON.stringify(await readOverview(dir)) } (the overview, not
 * saveChart's result). Errors (ChangeError included) are not caught here; applyChange handles
 * them.
 */
async function applyChartSave(dir: string, data: unknown): Promise<ChangeReply> {
  throw new Error("not implemented");
}
// FACTORY:END apply-chart-save
```

## Context
Same file: applyChange dispatches to it; applyPlanChange and invalidReply show the pattern. saveChartInput, saveChart and readOverview are already imported.

## Tests
packages/server/src/chart-save-http.test.ts: describe("apply-chart-save (AC4)").

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine.
