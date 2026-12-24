target: packages/shared/src/reports.ts
markers: forecast-report

## Functions

```ts
// FACTORY:BEGIN forecast-report
/**
 * cashForecast(data) for the agent, with exactly the keys of ForecastReport. Every amount is
 * formatCents text (startCents -> start, inCents -> in, billsCents -> bills, otherCents -> other,
 * balanceCents -> balance, amountCents -> amount). Each name appears only as untrusted: { name }.
 * Order is kept. asOf, unavailable, dates, days, varies, every, direction, category and assumptions
 * are copied. forecast is null when cashForecast's is null. Changes none of its inputs.
 */
export function forecastReport(data: DataSet): ForecastReport {
  throw new Error("not implemented");
}
// FACTORY:END forecast-report

```

## Context

Already imported in the target: cashForecast and types Cadence, CashForecast, Direction from ./forecast.ts; formatCents from ./money.ts. CashForecast is defined in packages/shared/src/forecast.ts (lines 10-60).

```ts
/** The cash forecast as the agent sees it: money as text, names only inside `untrusted`. */
export type ForecastReport = {
  asOf: string | null;
  unavailable: CashForecast["unavailable"];
  recurring: {
    direction: Direction;
    category: Category | null;
    every: Cadence;
    amount: string;
    varies: boolean;
    lastDate: string;
    nextDate: string;
    untrusted: { name: string };
  }[];
  forecast: null | {
    start: string;
    points: { days: number; date: string; in: string; bills: string; other: string; balance: string }[];
    lowest: { date: string; balance: string };
    upcoming: { date: string; direction: Direction; amount: string; untrusted: { name: string } }[];
    assumptions: string[];
  };
};

```

## Tests

packages/shared/src/forecast-report.test.ts

## Constraints

Use only existing imports. No new top-level functions.
