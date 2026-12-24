target: packages/web/src/MetricsSection.tsx
markers: metric-summary

## Functions (current code)
```ts
// FACTORY:BEGIN metric-summary
/**
 * The whole definition in one sentence, without a final period, made of these parts in order:
 * 1. by operation: "Total <X>", "Average <X> per month", "Number of transactions with <X>",
 *    "<X> as a share of all money in" (or "out", from ratioTo; X starts with a capital: "Money out
 *    as a share of all money in"), "Change in <X>". X is "money in", "money out" or "net money" for
 *    of "in", "out", "net"; for operation "count" of "net" it is "money in or out".
 * 2. " in <categoryLabel(category)>" if category is given, then " at <merchant>" if given.
 * 3. ", by month", ", by category" or ", by merchant" (nothing for "none").
 * 4. ", over the newest <n> full months"; for months 1, ", over the newest full month". Without
 *    "full " when fullMonths is false ("newest 3 months", "newest month").
 * 5. only for "change": ", compared with the <n> months before"; for months 1, ", compared with
 *    the month before".
 * Example: "Total money out in Dining at Bistro, by month, over the newest 3 full months".
 */
export function metricSummary(spec: MetricSpec): string {
  const { operation, of, ratioTo, groupBy, months, fullMonths, category, merchant } = spec;

  // Part 1: operation + money descriptor
  let x: string;
  let prefix: string;
  switch (operation) {
    case "sum":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      prefix = "Total";
      break;
    case "average":
      x = of === "in" ? "money in per month" : of === "out" ? "money out per month" : "net money per month";
      prefix = "Average";
      break;
    case "count":
      x = of === "net" ? "money in or out" : of === "in" ? "money in" : "money out";
      prefix = "Number of transactions with";
      break;
    case "ratio":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      break;
    case "change":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      prefix = "Change in";
      break;
    default:
      throw new Error("unknown operation");
  }

  let parts: string[] = [];
  if (operation === "ratio") {
    const shareOf = ratioTo === "in" ? "all money in" : "all money out";
    parts.push(`${x.charAt(0).toUpperCase() + x.slice(1)} as a share of ${shareOf}`);
  } else {
    parts.push(`${prefix} ${x}`);
  }

  // Part 2: category and merchant
  if (category !== undefined) {
    parts.push(` in ${categoryLabel(category)}`);
  }
  if (merchant !== undefined) {
    parts.push(` at ${merchant}`);
  }

  // Part 3: groupBy
  if (groupBy !== "none") {
    parts.push(`, by ${groupBy}`);
  }

  // Part 4: months
  const monthText = months === 1 ? "month" : "months";
  const fullText = fullMonths ? " full" : "";
  if (months === 1) {
    parts.push(`, over the newest${fullText} ${monthText}`);
  } else {
    parts.push(`, over the newest ${months}${fullText} ${monthText}`);
  }

  // Part 5: change comparison
  if (operation === "change") {
    if (months === 1) {
      parts.push(", compared with the month before");
    } else {
      parts.push(`, compared with the ${months} months before`);
    }
  }

  return parts.join("");
}
// FACTORY:END metric-summary
```

## Output
```
MetricsSection.tsx(70,19): error TS2454: Variable 'prefix' is used before being assigned.
```

## Diagnosis and fixes
Tests pass; only the type check fails: a path through the switch ("ratio") leaves prefix unassigned. Assign every variable in every case (for ratio set prefix to an empty string and build the first part from x as now, or declare the first part itself and assign it in each case). Keep the output identical.

## Context
Imports, constants and prop types are at the top of packages/web/src/MetricsSection.tsx. categoryLabel, formatMonth: packages/web/src/format.ts. formatCents: packages/shared/src/money.ts. formatMetricValue, allowedGroupings, MetricResult: packages/shared/src/metrics.ts. OverviewMetric and OverviewMetricProposal: packages/shared/src/overview.ts. packages/web/src/ChartsSection.tsx shows the same patterns (saving, aria-disabled, group table). MetricForm in the same file is written separately; just render it with its props.

## Tests
packages/web/src/metrics.test.tsx: 'metricSummary', 'the list', 'suggestions'.

## Constraints
The stubs are pasted above; you need little else. Write the bodies with the write_function tool right away. Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes, no dangerouslySetInnerHTML.
