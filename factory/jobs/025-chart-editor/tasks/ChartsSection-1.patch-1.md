target: packages/web/src/ChartsSection.tsx
markers: chart-body

## Functions
```ts
// FACTORY:BEGIN chart-body
/**
 * A chart's drawing and numbers, shared by saved charts and the preview, as a fragment:
 * if data.points is empty: <p>Nothing to show for this period.</p>
 * else, for spec.groupBy "month":
 *   <div className="table-scroll" tabIndex={0}><Chart title type show points /></div>,
 *   if spec.show has more than one value, <ul className="legend"> with one
 *     <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order,
 *   <ChartNumbers spec data />
 * else <GroupTable spec data />
 * (ChartNumbers and GroupTable take OverviewChart props; an id of "" is fine.)
 */
export function ChartBody({ spec, data }: { spec: ChartSpec; data: ChartData }): ReactElement {
  if (data.points.length === 0) {
    return <p>Nothing to show for this period.</p>;
  }

  if (spec.groupBy === "month") {
    return (
      <>
        <div className="table-scroll" tabIndex={0}>
          <Chart title={spec.title} type={spec.type} show={spec.show} points={data.points} />
        </div>
        {spec.show.length > 1 && (
          <ul className="legend">
            {spec.show.map((value) => (
              <li key={value} className={`series-${value}`}>
                {SERIES_NAMES[value]}
              </li>
            ))}
          </ul>
        )}
        <ChartNumbers spec={spec} data={data} />
      </>
    );
  }

  return <GroupTable spec={spec} data={data} />;
}
// FACTORY:END chart-body
```

## Type check output
ChartsSection.tsx(197,10) and (202,11): error TS2741: Property 'id' is missing in type '{ spec; data }' but required in type 'OverviewChart'.

## Diagnosis and fixes
1. ChartNumbers and GroupTable take OverviewChart props: pass `id=""` to both.

## Context
ChartNumbers and GroupTable are above in the same file.

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-body").

## Constraints
Change only what the fixes need. No new imports, no new module-level functions, no inline styles. No `any`.
