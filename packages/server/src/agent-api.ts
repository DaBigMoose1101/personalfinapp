// The reports behind /api/agent/<name>. Read-only.
import { accountsInput, cashFlowInput, moneyFlowInput, transactionsInput } from "@finapp/shared/agent-inputs";
import {
  accountsReport,
  cashFlowReport,
  moneyFlowReport,
  ReportInputError,
  transactionsReport,
} from "@finapp/shared/reports";
import { readDataSet } from "./overview.ts";

export type AgentReply = { status: 200 | 400 | 404; body: string };

/** Query keys whose values are numbers. */
const NUMBER_KEYS = new Set(["limit", "offset", "months"]);

// FACTORY:BEGIN parse-query
/**
 * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
 * if any key appears more than once. The value of a key in NUMBER_KEYS becomes a number only if
 * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
 * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
 */
function parseQuery(query: string): Record<string, unknown> | null {
  throw new Error("not implemented");
}
// FACTORY:END parse-query

// FACTORY:BEGIN read-agent-report
/**
 * Answers one agent request. `name` is "accounts", "transactions", "cash-flow" or "money-flow"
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
 */
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  throw new Error("not implemented");
}
// FACTORY:END read-agent-report
