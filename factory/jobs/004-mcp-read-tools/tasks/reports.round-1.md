target: packages/shared/src/reports.ts
markers: build-side

## Current code
```ts
/**
 * Turns one side's group sums into a Side. `key` says which field each listed group carries:
 * "category" gives { category: name, ... } (name is a Category or null), "merchant" gives
 * { untrusted: { merchant: name }, ... }. A group never has both fields.
 * Order: cents descending; equal cents by name ascending (plain < and >), with a null name
 * after every string. At most `limit` groups are listed; rest is
 * { groups: how many are left, count: sum of their counts, amount: formatCents of their summed
 * cents }, or null if none are left.
 * share is the group's percentage of the side's total (the sum of ALL groups' cents) with one
 * decimal, like "12.3%", or null if that total is zero or negative. Never "-0.0%".
 * amount is formatCents(cents). Does not change `sums`.
 */
function buildSide(sums: GroupSum[], key: "category" | "merchant", limit: number): Side {
  const sorted = [...sums].sort((a, b) => {
    if (a.cents !== b.cents) return b.cents - a.cents;
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  const totalCents = sorted.reduce((sum, g) => sum + g.cents, 0);
  const share = totalCents > 0 ? `${(sorted.length > 0 ? (sorted[0]!.cents / totalCents * 100) : 0).toFixed(1)}%` : null;

  const groups: Group[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const g = sorted[i]!;
    if (groups.length >= limit) break;
    const pct = totalCents > 0 ? `${(g.cents / totalCents * 100).toFixed(1)}%` : null;
    if (key === "category") {
      groups.push({
        category: g.name as Category | null,
        amount: formatCents(g.cents),
        share: pct,
        count: g.count,
      });
    } else {
      groups.push({
        untrusted: { merchant: g.name },
        amount: formatCents(g.cents),
        share: pct,
        count: g.count,
      });
    }
  }

  const remaining = sorted.slice(limit);
  const rest = remaining.length > 0
    ? {
        groups: remaining.length,
        count: remaining.reduce((sum, g) => sum + g.count, 0),
        amount: formatCents(remaining.reduce((sum, g) => sum + g.cents, 0)),
      }
    : null;

  return { groups, rest };
}
```

## Output
```
never writes a share as -0.0%: expected ["100.0%", "0.0%"], got ["100.0%", "-0.0%"]
```

## Diagnosis and fixes
1. A percentage that rounds to "-0.0" must be written "0.0%". Format with toFixed(1), then replace the string "-0.0" with "0.0".
2. Delete the unused `const share = ...` statement.

## Context
formatCents, Category, Group, Side and GroupSum are already in the file.

## Tests
packages/shared/src/reports.test.ts, describe moneyFlowReport

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes; keep each signature. Copy each doc comment exactly as shown (it has been updated).
