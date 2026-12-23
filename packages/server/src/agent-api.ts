// The reports behind /api/agent/<name>. Read-only.
import { accountsInput, cashFlowInput, categoriesInput, listChartsInput, moneyFlowInput, transactionsInput } from "@finapp/shared/agent-inputs";
import {
  accountsReport,
  cashFlowReport,
  categoriesReport,
  moneyFlowReport,
  ReportInputError,
  transactionsReport,
} from "@finapp/shared/reports";
import { readDataSet, readLabelSources, sortCharts } from "./overview.ts";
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
function parseQuery(query: string): Record<string, unknown> | null {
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

// FACTORY:BEGIN charts-report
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
  throw new Error("not implemented");
}
// FACTORY:END charts-report

// FACTORY:BEGIN read-agent-report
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
 */
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  throw new Error("not implemented");
}
// FACTORY:END read-agent-report
