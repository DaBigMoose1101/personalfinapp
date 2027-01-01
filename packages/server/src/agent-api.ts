// The reports behind /api/agent/<name>. Read-only.
import { accountsInput, cashFlowInput, categoriesInput, costCutsInput, debtPayoffInput, forecastInput, listChartsInput, metricsInput, moneyFlowInput, plansInput, spendingLimitInput, transactionsInput } from "@finapp/shared/agent-inputs";
import {
  accountsReport,
  cashFlowReport,
  categoriesReport,
  forecastReport,
  moneyFlowReport,
  ReportInputError,
  spendingLimitReport,
  weeklyBudgetReport,
  costCutsReport,
  debtPayoffReport,
  transactionsReport,
} from "@finapp/shared/reports";
import { metricsReport } from "./metrics.ts";
import { withinBankDates } from "@finapp/shared/receipts";
import { readDataSet, readDebtPayoff, readLabelSources, sortCharts } from "./overview.ts";
import { plansReport } from "./plans.ts";
import { localDate } from "./sample.ts";
import { CATEGORIES_FILE, listCharts, readDataFile } from "./storage.ts";

export type AgentReply = { status: 200 | 400 | 404; body: string };

/** Query keys whose values are numbers. */
const NUMBER_KEYS = new Set(["limit", "offset", "months"]);

/**
 * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
 * if any key appears more than once, or if any key is "__proto__". The value of a key in NUMBER_KEYS becomes a number only if
 * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
 * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
 */
export function parseQuery(query: string): Record<string, unknown> | null {
  const params = new URLSearchParams(query);
  const entries: [string, string][] = [];

  for (const [key, value] of params.entries()) {
    entries.push([key, value]);
  }

  // Check for duplicate keys and "__proto__"
  const keyCount = new Map<string, number>();
  for (const [key] of entries) {
    if (key === "__proto__") return null;
    keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
  }
  for (const count of keyCount.values()) {
    if (count > 1) return null;
  }

  // Build pairs with number conversion
  const pairs: [string, unknown][] = [];
  for (const [key, value] of entries) {
    if (NUMBER_KEYS.has(key)) {
      if (/^\d{1,7}$/.test(value)) {
        pairs.push([key, Number(value)]);
      } else {
        pairs.push([key, value]);
      }
    } else {
      pairs.push([key, value]);
    }
  }

  return Object.fromEntries(pairs);
}

/**
 * The saved charts for the agent: listCharts(dir) in sortCharts order, each as { id, type,
 * show, groupBy, months, category, untrusted: { title, merchant } }, with category and
 * merchant null when the spec has none. Exactly these keys.
 */
export async function chartsReport(dir: string): Promise<{
  charts: {
    id: string;
    type: string;
    show: string[];
    groupBy: string;
    months: number;
    category: string | null;
    untrusted: { title: string; merchant: string | null };
  }[];
}> {
  const charts = await listCharts(dir);
  const sorted = sortCharts(charts);
  return {
    charts: sorted.map((c) => ({
      id: c.id,
      type: c.spec.type,
      show: c.spec.show,
      groupBy: c.spec.groupBy,
      months: c.spec.months,
      category: c.spec.category ?? null,
      untrusted: { title: c.spec.title, merchant: c.spec.merchant ?? null },
    })),
  };
}

/**
 * Answers one agent request. `name` is "categories", "accounts", "transactions", "cash-flow" or
 * "money-flow". "categories" uses categoriesInput and categoriesReport(await
 * readLabelSources(dir), await readDataFile(dir, CATEGORIES_FILE), input). The others are
 * (schemas accountsInput, transactionsInput, cashFlowInput, moneyFlowInput; reports
 * accountsReport, transactionsReport, cashFlowReport, moneyFlowReport). `query` is the request
 * text after the first "?", or "". Cases, in order:
 * - any other name (including "constructor"): 404 "Not found";
 * - parseQuery(query) is null: 400 "Invalid input";
 * - the schema's safeParse fails: 400 "Invalid input: <path of the first issue joined with '.'>",
 *   or "Invalid input" if that path is empty. Never include a value, an unknown key or the zod
 *   message;
 * - only now read the data with readDataSet(dir);
 * - the report throws ReportInputError: 400 with that error's message;
 * - success: 200, JSON.stringify of the report.
 * Storage errors (DataFileError and others) are not caught; they pass through.
 * Also `name` "charts": the schema is listChartsInput (checked like the others), and success is
 * 200 with JSON.stringify(await chartsReport(dir)). It reads no transactions.
 * Also `name` "metrics": metricsInput, 200 with JSON.stringify(await metricsReport(dir)).
 * Also `name` "plans": plansInput, 200 with JSON.stringify(await plansReport(dir)).
 * Also `name` "forecast": forecastInput, 200 with JSON.stringify(forecastReport(await readDataSet(dir))).
 * Also `name` "spending-limit": spendingLimitInput, 200 with JSON.stringify of spendingLimitReport's
 * keys plus week: weeklyBudgetReport(data, today), both from one read of the data. `today` is the
 * computer's local date.
 * Also `name` "cost-cuts": costCutsInput, 200 with JSON.stringify(costCutsReport(await readDataSet(dir))).
 * Also `name` "debt-payoff": debtPayoffInput, 200 with JSON.stringify(debtPayoffReport(await
 * readDebtPayoff(dir, await readDataSet(dir)))).
 */
export async function readAgentReport(
  dir: string,
  name: string,
  query: string,
  today: string = localDate(new Date()),
): Promise<AgentReply> {
  if (name !== "categories" && name !== "accounts" && name !== "transactions" && name !== "cash-flow" && name !== "money-flow" && name !== "charts" && name !== "plans" && name !== "forecast" && name !== "spending-limit" && name !== "debt-payoff" && name !== "cost-cuts" && name !== "metrics") {
    return { status: 404, body: "Not found" };
  }

  const parsed = parseQuery(query);
  if (parsed === null) {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): AgentReply => {
    const path = error.issues[0]?.path.join(".") ?? "";
    return { status: 400, body: path ? `Invalid input: ${path}` : "Invalid input" };
  };

  if (name === "categories") {
    const result = categoriesInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const sources = await readLabelSources(dir);
    const categoriesData = await readDataFile(dir, CATEGORIES_FILE);
    try {
      return { status: 200, body: JSON.stringify(categoriesReport(sources, categoriesData, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "accounts") {
    const result = accountsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(accountsReport(data)) };
  }

  if (name === "transactions") {
    const result = transactionsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(transactionsReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "cash-flow") {
    const result = cashFlowInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "money-flow") {
    const result = moneyFlowInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "forecast") {
    const result = forecastInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(forecastReport(withinBankDates(await readDataSet(dir)))) };
  }

  if (name === "spending-limit") {
    const result = spendingLimitInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = withinBankDates(await readDataSet(dir));
    return { status: 200, body: JSON.stringify({ ...spendingLimitReport(data), week: weeklyBudgetReport(data, today) }) };
  }

  if (name === "cost-cuts") {
    const result = costCutsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(costCutsReport(withinBankDates(await readDataSet(dir)))) };
  }

  if (name === "debt-payoff") {
    const result = debtPayoffInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(debtPayoffReport(await readDebtPayoff(dir, data))) };
  }

  if (name === "metrics") {
    const result = metricsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(await metricsReport(dir)) };
  }

  if (name === "plans") {
    const result = plansInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(await plansReport(dir)) };
  }

  if (name === "charts") {
    const result = listChartsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(await chartsReport(dir)) };
  }

  return { status: 404, body: "Not found" };
}
