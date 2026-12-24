target: packages/web/src/ForecastSection.tsx
markers: signed-amount, forecast-details, recurring-table, forecast-section

## Functions

```ts
// FACTORY:BEGIN signed-amount
/**
 * An amount as shown in the lists: formatCents(amountCents) for "in", and with a minus sign for
 * "out" (12000 gives "-$120.00"). amountCents is positive.
 */
function signedAmount(direction: Direction, amountCents: number): string {
  throw new Error("not implemented");
}
// FACTORY:END signed-amount

// FACTORY:BEGIN forecast-details
/**
 * The inside of the forecast section when there is a forecast, as a fragment, in this order:
 * - <p className="note">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>
 * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)
 * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>
 * - <div className="table-scroll" tabIndex={0}> with <table aria-label="Cash forecast">: a <thead>
 *   row of <th scope="col">: By, Money in, Bills, Other spending, Cash left (all but By have
 *   className="amount"); a <tbody> with one <tr key={days}> per point: <th scope="row">
 *   formatDay(date)</th>, then four <td className="amount">: formatCents of inCents, billsCents,
 *   otherCents, balanceCents
 * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)
 * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,
 *   <p>Nothing recurring is expected.</p>, else a <div className="table-scroll" tabIndex={0}> with
 *   <table aria-label="Expected in the next 30 days">: <th scope="col"> Date, Name, Amount (Amount
 *   has className="amount"); one <tr> per upcoming item, in order (key: its index):
 *   <th scope="row">formatDay(date)</th>, <td>{name}</td>,
 *   <td className="amount">signedAmount(direction, amountCents)</td>
 * Names are bank text: only ever React text. No inline styles.
 */
function ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END forecast-details

// FACTORY:BEGIN recurring-table
/**
 * <section aria-labelledby="recurring-heading">
 *   <h2 id="recurring-heading">Recurring income and bills</h2>
 *   <div className="table-scroll" tabIndex={0}> with <table aria-label="Recurring income and bills">:
 *   a <thead> row of <th scope="col">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount
 *   has className="amount"); a <tbody> with one <tr> per item, in order (key: direction and name):
 *   <th scope="row">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,
 *   <td className="amount">signedAmount(...), preceded by "about " in the same string when `varies`
 *   ("about $120.00", "about -$120.00")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>
 * Names are bank text: only ever React text. No inline styles.
 */
function RecurringTable({ recurring }: { recurring: Recurring[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END recurring-table

// FACTORY:BEGIN forecast-section
/**
 * A fragment of:
 * 1. <section aria-labelledby="forecast-heading"> with <h2 id="forecast-heading">Cash forecast</h2>
 *    and then: if forecast.forecast and forecast.asOf are not null,
 *    <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />; else
 *    <p>{UNAVAILABLE[forecast.unavailable ?? "short-history"]}</p>.
 * 2. only if forecast.recurring is not empty: <RecurringTable recurring={forecast.recurring} />
 */
export function ForecastSection({ forecast }: { forecast: CashForecast }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END forecast-section

```

## Context

Top of the target file:

```tsx
// The recurring income and bills, and the cash forecast built on them.
import type { Cadence, CashForecast, Direction, Forecast, Recurring } from "@finapp/shared/forecast";
import { formatCents } from "@finapp/shared/money";
import type { ReactElement } from "react";
import { categoryLabel, formatDay } from "./format.ts";

const REPEATS: Record<Cadence, string> = {
  week: "Every week",
  "two-weeks": "Every 2 weeks",
  "half-month": "Twice a month",
  month: "Every month",
};

const UNAVAILABLE = {
  "no-cash-account": "Add a checking or savings account to see a forecast.",
  "short-history": "A forecast needs at least 30 days of transactions.",
};

```

Also: formatDay("2026-12-22") is "Dec 22, 2026"; categoryLabel(category | null) gives words; formatCents(-5) is "-$0.05".
Types (packages/shared/src/forecast.ts):

```ts
export type Cadence = "week" | "two-weeks" | "half-month" | "month";
export type Direction = "in" | "out";
export type Recurring = {
  /** Bank text, cleaned. */
  name: string;
  direction: Direction;
  category: Category | null;
  every: Cadence;
  /** Always positive; the usual amount. */
  amountCents: number;
  /** The amounts used are not all equal. */
  varies: boolean;
  lastDate: string;
  /** Always after asOf. */
  nextDate: string;
};
/** Totals from the start through `date`. */
export type ForecastPoint = {
  days: number;
  date: string;
  inCents: number;
  billsCents: number;
  otherCents: number;
  balanceCents: number;
};
export type ExpectedItem = { date: string; name: string; direction: Direction; amountCents: number };
export type Forecast = {
  startCents: number;
  /** Days 30, 60, 90. */
  points: ForecastPoint[];
  lowest: { date: string; balanceCents: number };
  /** The first 30 days. */
  upcoming: ExpectedItem[];
  assumptions: string[];
};
export type CashForecast = {
  asOf: string | null;
  recurring: Recurring[];
  unavailable: "no-cash-account" | "short-history" | null;
  /** Null exactly when `unavailable` is set. */
  forecast: Forecast | null;
};

```
Table style to follow: packages/web/src/CashFlowSection.tsx.

## Tests

packages/web/src/forecast.test.tsx

## Constraints

Use only existing imports. No new top-level components or constants. No inline styles, no dangerouslySetInnerHTML.
