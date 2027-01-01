target: packages/web/src/chart-form.ts
markers: with-group-by

## Functions
```ts
// FACTORY:BEGIN with-group-by
/**
 * A new draft with this groupBy. `type` is kept if it is in allowedChartTypes(groupBy), else
 * "bar". `show` is kept (the same values in the same order) if showKey(draft.show) is the showKey
 * of one of allowedShows(groupBy), else ["out"]. The other fields are kept. Does not change
 * `draft`.
 */
export function withGroupBy(draft: ChartDraft, groupBy: ChartSpec["groupBy"]): ChartDraft {
  const allowedTypes = allowedChartTypes(groupBy);
  const type = allowedTypes.includes(draft.type) ? draft.type : "bar";

  const allowed = allowedShows(groupBy);
  const currentKey = showKey(draft.show);
  const show = allowed.some((s) => showKey(s) === currentKey) ? draft.show : ["out"];

  return {
    ...draft,
    type,
    show,
    groupBy,
  };
}
// FACTORY:END with-group-by
```

## Type check output
chart-form.ts(74,5): error TS2322: Type 'string[]' is not assignable to type '("out" | "in" | "net")[]'.

## Diagnosis and fixes
1. The fallback `["out"]` in the ternary widens to string[]. Type the variable: `const show: ChartDraft["show"] = ...`.

## Context
ChartDraft is above in the same file.

## Tests
packages/web/src/chart-form.test.ts: describe("with-group-by").

## Constraints
Change only what the fixes need. No new imports, no new module-level functions, no inline styles. No `any`.
