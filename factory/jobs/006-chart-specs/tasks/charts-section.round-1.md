target: packages/web/src/ChartsSection.tsx
markers: group-table

## Current code

### group-table

```ts
/**
 * A category or merchant chart:
 * <div className="table-scroll" tabIndex={0}><table aria-label={spec.title}>
 *   <thead> <th scope="col">Category</th> or Merchant (by spec.groupBy),
 *     <th scope="col">Size</th>, <th scope="col" className="amount">Amount</th>
 *   <tbody> one row per data.points, then one for data.rest if it isn't null:
 *     <th scope="row"> the name: categoryLabel(name) for categories; for merchants the name,
 *       or "No merchant" for null; a null category is "Unlabeled"; the rest row is
 *       "All others (<rest.groups>)"
 *     <td><svg className="size-bar" aria-hidden="true" viewBox="0 0 100 8"
 *       preserveAspectRatio="none"><rect className={`series-${spec.show[0]}`} width={w}
 *       height={8} /></svg></td>, w = Math.abs(cents) / largest * 100, where largest is the
 *       largest Math.abs(cents) of all rows including rest, and w is 0 when largest is 0
 *     <td className="amount">{formatCents(cents)}</td>
 * A point's cents is point.cents[0]. Names are bank text: render only as React text. No style
 * attribute. Keys are unique whatever the names are: a named point's key is `name:${name}`, the
 * null point's is "none" and the rest row's is "rest" (no name can give a key without the
 * prefix).
 */
export function GroupTable({ spec, data }: OverviewChart): ReactElement {
  const headerLabel = spec.groupBy === "merchant" ? "Merchant" : "Category";

  // Compute all rows with their cents to find the largest absolute value
  const allRows: { name: string; cents: number; key: string }[] = data.points.map((point) => {
    let name: string;
    if (spec.groupBy === "category") {
      name = categoryLabel(point.name);
    } else {
      // merchant
      name = point.name ?? "No merchant";
    }
    return { name, cents: point.cents[0] ?? 0, key: point.name ?? "" };
  });

  if (data.rest !== null) {
    allRows.push({ name: `All others (${data.rest.groups})`, cents: data.rest.cents, key: "__rest__" });
  }

  const largest = allRows.reduce((max, row) => Math.max(max, Math.abs(row.cents)), 0);

  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label={spec.title}>
        <thead>
          <tr>
            <th scope="col">{headerLabel}</th>
            <th scope="col">Size</th>
            <th scope="col" className="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          {allRows.map((row) => {
            const w = largest === 0 ? 0 : Math.abs(row.cents) / largest * 100;
            return (
              <tr key={row.key}>
                <th scope="row">{row.name}</th>
                <td>
                  <svg className="size-bar" aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none">
                    <rect className={`series-${spec.show[0]}`} width={w} height={8} />
                  </svg>
                </td>
                <td className="amount">{formatCents(row.cents)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
```

## Output

```
charts.test.tsx > gives rows unique keys: console.error was called (two children with the same key `__rest__`)
```

## Diagnosis

The rest row's key "__rest__" (and possibly the null row's key) can equal a merchant name, which is bank text.

## Fix

1. Key a named point `name:${point.name}`, the null point "none" and the rest row "rest", as the doc comment says. Decide from point.name (null or not), not from the displayed name.
2. Change nothing else.

## Context

`formatCents`, `categoryLabel` are imported.

## Tests

packages/web/src/charts.test.tsx, describe "ChartsSection".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
