// The POST routes: the agent's four changes and the dashboard's six.
import {
  addCategoryInput,
  chartIdInput,
  labelTransactionsInput,
  proposalIdInput,
  proposeRuleInput,
  removeRuleInput,
  saveChartInput,
  setLabelInput,
} from "@finapp/shared/agent-inputs";
import { removeChart, saveChart } from "./charts.ts";
import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
import { readOverview } from "./overview.ts";

export type ChangeReply = { status: 200 | 400 | 404; body: string };

/** The only paths that accept POST (and only POST). */
export const CHANGE_PATHS: ReadonlySet<string> = new Set([
  "/api/agent/label-transactions",
  "/api/agent/propose-rule",
  "/api/agent/save-chart",
  "/api/agent/remove-chart",
  "/api/label",
  "/api/categories/add",
  "/api/rules/approve",
  "/api/rules/reject",
  "/api/rules/remove",
  "/api/charts/remove",
]);

// FACTORY:BEGIN apply-change
/**
 * Makes one change. `path` is one of CHANGE_PATHS (anything else: 404 "Not found") and `text` is
 * the request body. In order:
 * - JSON.parse(text) fails: 400 "Invalid input";
 * - the path's schema safeParse fails: 400 "Invalid input: <path of the first issue joined with
 *   '.'>", or "Invalid input" if that path is empty. Never include a value, a key the schema does
 *   not name, or the zod message;
 * - call the path's function:
 *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)
 *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)
 *     /api/label                     setLabelInput           setUserLabel(dir, data)
 *     /api/categories/add            addCategoryInput        addCategory(dir, data.name)
 *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)
 *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)
 *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)
 * - a ChangeError: its status, and its message as the body;
 * - success: 200. For the two agent paths the body is JSON.stringify of the function's result;
 *   for the other five it is JSON.stringify of await readOverview(dir).
 * Any other error (DataFileError and file system errors) is not caught.
 * Three more paths, handled the same way:
 *     /api/agent/save-chart          saveChartInput          saveChart(dir, data): reply its result
 *     /api/agent/remove-chart        chartIdInput            removeChart(dir, data.chartId): reply
 *                                                            {"removed":true}
 *     /api/charts/remove             chartIdInput            removeChart(dir, data.chartId): reply
 *                                                            the new overview
 */
export async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {
  throw new Error("not implemented");
}
// FACTORY:END apply-change
