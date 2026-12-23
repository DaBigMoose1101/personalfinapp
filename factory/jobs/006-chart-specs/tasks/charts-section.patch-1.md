target: packages/web/src/ChartsSection.tsx
markers: chart-numbers, group-table

## Current code

### chart-numbers

```ts
/**
 * A month chart's numbers:
 * <details><summary>Show the numbers</summary>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label={`Numbers for ${spec.title}`}>
 *       <thead>: <th scope="col">Month</th>, then <th scope="col" className="amount"> with
 *       SERIES_NAMES[value] for each of spec.show
 *       <tbody>: one row per data.points, in order: <th scope="row">{formatMonth(point.name ?? "")}
 *       </th>, then <td className="amount">{formatCents(cents)}</td> per value.
 */
export function ChartNumbers({ spec, data }: OverviewChart): ReactElement {
  return (
    <details>
      <summary>Show the numbers</summary>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label={`Numbers for ${spec.title}`}>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {spec.show.map((value) => (
                <th key={value} scope="col" className="amount">
                  {SERIES_NAMES[value]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.points.map((point) => (
              <tr key={point.name ?? ""}>
                <th scope="row">{formatMonth(point.name ?? "")}</th>
                {spec.show.map((value, idx) => (
                  <td key={value} className="amount">
                    {formatCents(point.cents[idx])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
```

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
 * attribute. Unique keys, also for a merchant named like the rest row or "No merchant".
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
    return { name, cents: point.cents[0], key: point.name ?? "" };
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
ChartsSection.tsx: TS2345: Argument of type 'number | undefined' is not assignable to parameter of type 'number'. (formatCents(point.cents[idx]))
ChartsSection.tsx: TS2322: ... 'cents: number | undefined' is not assignable to 'cents: number'.
```

## Diagnosis

Array elements may be undefined to the type checker.

## Fix

1. Use `point.cents[idx] ?? 0` and `point.cents[0] ?? 0`.

## Context

`formatCents(cents: number)`.

## Tests

packages/web/src/charts.test.tsx, describe "ChartsSection".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
