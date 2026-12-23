target: packages/shared/src/charts.ts
markers: chart-group-points

## Current code

### chart-group-points

```ts
/**
 * Groups `used` by category (spec.groupBy "category": the label's category, null when
 * unlabeled) or merchant ("merchant": cleanMerchant(merchant), which can be null). Each
 * transaction contributes shownCents(spec.show, ...flowOf(...))[0] (spec.show has one entry
 * here); a transaction contributing 0 is skipped, so a group made only of them does not
 * appear. A group whose contributions add up to 0 (a purchase and its refund) does appear.
 * Sorted by cents descending, then name ascending with plain < (not localeCompare), null last.
 * `points` are the first MAX_CHART_GROUPS as { name, cents: [sum] }; `rest` is
 * { groups: how many others, cents: their sum }, or null when there are no others. Group with
 * a Map (merchants such as "constructor" and "__proto__" are safe). No -0. Changes none of its
 * inputs.
 */
export function groupPoints(data: DataSet, spec: ChartSpec, used: Transaction[]): Pick<ChartData, "points" | "rest"> {
  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of data.accounts) accountTypes.set(acc.id, acc.type);

  const groups = new Map<string | null, number>();

  for (const tx of used) {
    let key: string | null;
    if (spec.groupBy === "category") {
      const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
      key = label?.category ?? null;
    } else {
      key = cleanMerchant(tx.merchant);
    }

    const accountType = accountTypes.get(tx.accountId);
    const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
    const category = label?.category ?? null;

    const flow = flowOf(accountType, tx.amountCents, category);
    const shown = shownCents(spec.show, flow.inCents, flow.outCents);
    const contribution = shown[0]!;

    if (contribution === 0) continue;

    const current = groups.get(key) ?? 0;
    groups.set(key, current + contribution);
  }

  const sorted = [...groups.entries()].sort((a, b) => {
    const centsDiff = b[1] - a[1];
    if (centsDiff !== 0) return centsDiff;

    const aNull = a[0] === null;
    const bNull = b[0] === null;
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;
    return a[0] < b[0]! ? -1 : a[0] > b[0]! ? 1 : 0;
  });

  const top = sorted.slice(0, MAX_CHART_GROUPS);
  const restEntries = sorted.slice(MAX_CHART_GROUPS);

  const points: ChartPoint[] = top.map(([name, cents]) => ({
    name,
    cents: [cents === 0 ? 0 : cents],
  }));

  const rest = restEntries.length > 0
    ? {
        groups: restEntries.length,
        cents: restEntries.reduce((sum, [, cents]) => sum + cents, 0),
      }
    : null;

  return { points, rest };
}
```

## Output

```
charts.ts: TS2531: Object is possibly 'null'. (on `return a[0] < b[0]! ? ...`)
```

## Diagnosis

TypeScript does not narrow `a[0]` through the aNull/bNull booleans.

## Fix

1. Copy `const x = a[0]; const y = b[0];` and test `x === null` / `y === null` directly, then compare x and y.

## Context

`Account` is now imported.

## Tests

packages/shared/src/charts.test.ts, describe "groupPoints".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
