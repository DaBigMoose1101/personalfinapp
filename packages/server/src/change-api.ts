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
 *     /api/agent/save-chart          saveChartInput          saveChart(dir, data)
 *     /api/agent/remove-chart        chartIdInput            removeChart(dir, data.chartId)
 *     /api/charts/remove             chartIdInput            removeChart(dir, data.chartId)
 * - a ChangeError: its status, and its message as the body;
 * - success: 200. For the agent's paths the body is JSON.stringify of the function's result
 *   ({"removed":true} for remove-chart); for the dashboard's paths it is JSON.stringify of await
 *   readOverview(dir).
 * Any other error (DataFileError and file system errors) is not caught.
 */
export async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {
  if (!CHANGE_PATHS.has(path)) {
    return { status: 404, body: "Not found" };
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => {
    const issue = error?.issues[0];
    const pathStr = issue?.path ? issue.path.join(".") : "";
    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
  };

  try {
    if (path === "/api/agent/label-transactions") {
      const result = labelTransactionsInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      const reply = await labelTransactions(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/agent/propose-rule") {
      const result = proposeRuleInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      const reply = await proposeRule(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/label") {
      const result = setLabelInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await setUserLabel(dir, result.data);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/categories/add") {
      const result = addCategoryInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await addCategory(dir, result.data.name);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/approve") {
      const result = proposalIdInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await approveRule(dir, result.data.id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/reject") {
      const result = proposalIdInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await rejectRule(dir, result.data.id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/remove") {
      const result = removeRuleInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await removeRule(dir, result.data.merchant);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/agent/save-chart") {
      const result = saveChartInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      const reply = await saveChart(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/agent/remove-chart") {
      const result = chartIdInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await removeChart(dir, result.data.chartId);
      return { status: 200, body: JSON.stringify({ removed: true }) };
    }
    if (path === "/api/charts/remove") {
      const result = chartIdInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await removeChart(dir, result.data.chartId);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
  } catch (err) {
    if (err instanceof ChangeError) {
      return { status: err.status, body: err.message };
    }
    throw err;
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-change
