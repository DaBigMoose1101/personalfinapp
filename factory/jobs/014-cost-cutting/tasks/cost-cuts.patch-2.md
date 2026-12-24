target: packages/shared/src/cost-cuts.ts
markers: category-cuts

## Functions
```ts
// FACTORY:BEGIN category-cuts
/**
 * The cuts for the COMPARED categories. `months` are "YYYY-MM" strings, oldest first (0, 2 or 3 of
 * them), and `sums[i]` is what was spent per category in months[i] (from spentByCategory); a
 * category absent from a map counts as 0. Empty `months` gives []. For each compared category:
 * current = Math.round(total over the months / months.length); target = the lowest month's sum,
 * and lowestMonth = that month, the NEWEST one on a tie. The category is left out if the lowest
 * sum is 0 or less, or current - target is below MIN_CATEGORY_SAVING (a saving of exactly
 * MIN_CATEGORY_SAVING is kept). Each cut is { kind: "category", category, name: null,
 * currentCents: current, targetCents: target, savingCents: current - target, lowestMonth }.
 * No other category is ever listed. Changes none of its inputs.
 */
export function categoryCuts(months: string[], sums: Map<string, number>[]): CostCut[] {
  if (months.length === 0) return [];

  const cuts: CostCut[] = [];
  for (const category of COMPARED) {
    // Compute current = average over all months
    let total = 0;
    for (const s of sums) {
      total += s.get(category) ?? 0;
    }
    const current = Math.round(total / months.length);

    // Find lowest month's sum (newest on a tie)
    let lowest = Infinity;
    let lowestMonth: string | null = null;
    for (let i = 0; i < months.length; i++) {
      const val = sums[i]!.get(category) ?? 0;
      if (val < lowest) {
        lowest = val;
        lowestMonth = months[i]!;
      }
    }

    // Skip if lowest is 0 or less, or saving is below MIN_CATEGORY_SAVING
    if (lowest <= 0) continue;
    const saving = current - lowest;
    if (saving < MIN_CATEGORY_SAVING) continue;

    cuts.push({
      kind: "category",
      category,
      name: null,
      currentCents: current,
      targetCents: lowest,
      savingCents: saving,
      lowestMonth,
    });
  }

  return cuts;
}
// FACTORY:END category-cuts
```

## Output
```
FAIL categoryCuts > takes the newest month on a tie
categoryCuts(["2026-01","2026-02","2026-03"], sums of 1000, 1000, 9000): expected lowestMonth "2026-02", got "2026-01"
```

## Diagnosis
`val < lowest` keeps the oldest of tied months; the newest must win.

## Fixes
1. Compare with `val <= lowest` (months are oldest first).

## Context
COMPARED and MIN_CATEGORY_SAVING are constants at the top of the target file.

## Tests
packages/shared/src/cost-cuts.test.ts

## Constraints
Change only that comparison. Only existing imports, no new functions.
