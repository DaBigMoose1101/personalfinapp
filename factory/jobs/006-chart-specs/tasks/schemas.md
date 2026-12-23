target: packages/shared/src/schemas.ts
markers: check-chart-fields

## Functions

### check-chart-fields

```ts
/**
 * The rules between a chart's fields, for superRefine. Adds one issue per broken rule with
 * ctx.addIssue({ code: "custom", path: [...], message }), and never throws:
 * - type "line" with a groupBy other than "month": path ["type"];
 * - groupBy "category" with a `show` other than exactly ["out"]: path ["show"];
 * - groupBy "merchant" with a `show` other than exactly ["in"] or exactly ["out"]: path ["show"].
 * These are about groupBy, not about the optional category and merchant filters, which may go
 * with any `show`. Each message says the rule in words.
 */
export function checkChartFields(value: ChartShape, ctx: z.RefinementCtx): void {
  throw new Error("not implemented");
}
```

## Context

`ChartShape` and `chartFields` are defined just above the stub in the target file. `z` is imported.

## Tests

packages/shared/src/chart-schema.test.ts: "rejects the combination %j at its path" (each broken rule must give exactly one issue) and "accepts each limit".

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

