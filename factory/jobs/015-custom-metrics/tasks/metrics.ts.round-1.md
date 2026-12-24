target: packages/shared/src/metrics.ts
markers: group-rows

## Functions (current code)
```ts
// FACTORY:BEGIN group-rows
/**
 * Rows by spec.groupBy "category" (Contribution.category) or "merchant" (Contribution.merchant);
 * a null name (unlabeled or no merchant) is a group of its own. One row per group with a
 * contribution in `used` or in `previous`:
 * { name, ...metricValue(spec.operation, the group's cents, its previous cents, monthCount, divisor) }.
 * Sorted by Math.abs(value) descending (null counts as 0), then name ascending with plain < (not
 * localeCompare), null name last. rows keeps the first MAX_METRIC_GROUPS. rest is null when there
 * are no others, else { groups: how many others, ...metricValue over the others' combined cents
 * and combined previous cents }. Group with a Map (names such as "constructor" and "__proto__" are
 * safe). Changes none of its inputs.
 */
export function groupRows(
  spec: MetricSpec,
  used: Contribution[],
  previous: Contribution[],
  monthCount: number,
  divisor: number,
): { rows: MetricRow[]; rest: MetricRest } {
  const key = spec.groupBy === "category" ? "category" : "merchant";

  const usedMap = new Map<string | null, number[]>();
  for (const c of used) {
    const name = c[key];
    const arr = usedMap.get(name) ?? [];
    arr.push(c.cents);
    usedMap.set(name, arr);
  }

  const prevMap = new Map<string | null, number[]>();
  for (const c of previous) {
    const name = c[key];
    const arr = prevMap.get(name) ?? [];
    arr.push(c.cents);
    prevMap.set(name, arr);
  }

  // Collect all group names
  const allNames = new Set<string | null>([...usedMap.keys(), ...prevMap.keys()]);

  // Build rows
  const rows: MetricRow[] = [];
  for (const name of allNames) {
    const cents = usedMap.get(name) ?? [];
    const prevCents = prevMap.get(name) ?? [];
    rows.push({ name, ...metricValue(spec.operation, cents, prevCents, monthCount, divisor) });
  }

  // Sort: by Math.abs(value) descending, then name ascending, null last
  rows.sort((a, b) => {
    const aVal = a.value ?? 0;
    const bVal = b.value ?? 0;
    const aAbs = Math.abs(aVal);
    const bAbs = Math.abs(bVal);
    if (aAbs !== bAbs) return bAbs - aAbs;
    // name ascending, null last
    if (a.name === null && b.name === null) return 0;
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  // Split into rows and rest
  const topRows = rows.slice(0, MAX_METRIC_GROUPS);
  const otherRows = rows.slice(MAX_METRIC_GROUPS);

  let rest: MetricRest = null;
  if (otherRows.length > 0) {
    const otherCents = otherRows.flatMap((r) => {
      const idx = rows.indexOf(r);
      // We need the actual cents arrays, not computed values
      // Let me re-derive from the original data
      return [];
    });
    // Actually, I need to re-extract the cents for the rest groups
    const restNames = new Set(otherRows.map((r) => r.name));
    const restCents: number[] = [];
    const restPrevCents: number[] = [];
    for (const c of used) {
      if (restNames.has(c[key])) restCents.push(c.cents);
    }
    for (const c of previous) {
      if (restNames.has(c[key])) restPrevCents.push(c.cents);
    }
    rest = {
      groups: otherRows.length,
      ...metricValue(spec.operation, restCents, restPrevCents, monthCount, divisor),
    };
  }

  return { rows: topRows, rest };
}
// FACTORY:END group-rows
```

## Output
```
Tests pass. Review finding: dead code is left inside `if (otherRows.length > 0)`.
```

## Diagnosis and fixes
1. Delete the whole `const otherCents = otherRows.flatMap(...)` statement; it is never used.
2. Delete the comments "We need the actual cents arrays, not computed values", "Let me re-derive from the original data" and "Actually, I need to re-extract the cents for the rest groups".
3. Keep restNames, restCents, restPrevCents, rest and everything else exactly as it is.

## Context
Types and the constant MAX_METRIC_GROUPS are at the top of packages/shared/src/metrics.ts; metricPeriod, metricContributions and ratioDivisor in the same file are written. groupPoints in packages/shared/src/charts.ts is a similar grouping.

## Tests
packages/shared/src/metrics.test.ts: all describe blocks, especially 'the example data', 'values', 'groups'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
