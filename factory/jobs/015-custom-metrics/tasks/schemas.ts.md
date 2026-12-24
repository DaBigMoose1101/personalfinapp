target: packages/shared/src/schemas.ts
markers: check-metric-fields

## Functions
```ts
// FACTORY:BEGIN check-metric-fields
/**
 * The rules between a metric's fields, for superRefine. Adds one issue per broken rule with
 * ctx.addIssue({ code: "custom", path: [...], message }), and never throws:
 * - operation "ratio" without ratioTo: path ["ratioTo"];
 * - any other operation with ratioTo given (not undefined): path ["ratioTo"];
 * - groupBy not in allowedGroupings(value.operation, value.of): path ["groupBy"].
 * Each message says the rule in words.
 */
export function checkMetricFields(value: MetricShape, ctx: z.RefinementCtx): void {
  throw new Error("not implemented");
}
// FACTORY:END check-metric-fields
```

## Context
checkChartFields in packages/shared/src/schemas.ts is the same pattern. allowedGroupings is imported from ./metrics.ts.

## Tests
packages/shared/src/metric-schema.test.ts.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
