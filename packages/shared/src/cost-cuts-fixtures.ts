// Hand-made data for the cost cut tests: the example of spec 014, AC2.
import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";
import type { DataSet } from "./reports.ts";

export const CHECKING = [account("chk", "checking", 100000)];

/** Full months January to March 2026: something before them and `asOf` 2026-04-10. */
export const EDGES: Spec[] = [
  { date: "2025-12-15", cents: -1000, merchant: "Grocer", category: "groceries" },
  { date: "2026-04-10", cents: -1000, merchant: "Grocer", category: "groceries" },
];

export const EXAMPLE = (subscriptionName = "Streamhaven"): DataSet => dataSet([
  ...EDGES,
  { date: "2026-01-12", cents: -30000, merchant: "Bistro", category: "dining" },
  { date: "2026-02-17", cents: -20000, merchant: "Bistro", category: "dining" },
  { date: "2026-03-22", cents: -25000, merchant: "Bistro", category: "dining" },
  ...series(["2026-01-03", "2026-02-03", "2026-03-03", "2026-04-03"], -1500, { merchant: subscriptionName, category: "subscriptions" }),
  { date: "2026-02-09", cents: -3500, merchant: "Bank", category: "fees" },
  { date: "2026-03-09", cents: -6000, merchant: "Mystery" },
], CHECKING);
