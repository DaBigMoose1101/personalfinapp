// The POST routes: the agent's eight changes and the dashboard's twenty-four.
import {
  addCategoryInput,
  addMetricInput,
  metricIdInput,
  proposeMetricInput,
  approveBudgetInput,
  approveGoalInput,
  chartIdInput,
  approveReceiptInput,
  attachReceiptInput,
  receiptIdInput,
  submitReceiptInput,
  exportInput,
  labelTransactionsInput,
  proposalIdInput,
  proposeBudgetInput,
  proposeGoalInput,
  proposeRuleInput,
  removeBudgetInput,
  removeGoalInput,
  removeImportInput,
  removeRuleInput,
  saveChartInput,
  saveImportInput,
  setDebtTermsInput,
  setExtraPaymentInput,
  setLabelInput,
} from "@finapp/shared/agent-inputs";
import { removeChart, saveChart } from "./charts.ts";
import { setDebtTerms, setExtraPayment } from "./debts.ts";
import type { Email } from "./email.ts";
import { saveExport } from "./exports.ts";
import { EmailError } from "./mail-source.ts";
import { approveReceipt, attachReceipt, rejectReceipt, submitReceipt, unmatchReceipt } from "./receipts.ts";
import { removeImport, saveImport } from "./imports.ts";
import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
import { readOverview } from "./overview.ts";
import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";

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
  "/api/charts/save",
  "/api/charts/remove",
  "/api/agent/propose-budget",
  "/api/agent/propose-goal",
  "/api/budgets/approve",
  "/api/goals/approve",
  "/api/plans/reject",
  "/api/budgets/remove",
  "/api/goals/remove",
  "/api/debts/extra",
  "/api/debts/terms",
  "/api/agent/propose-metric",
  "/api/agent/export-data",
  "/api/metrics/add",
  "/api/metrics/approve",
  "/api/metrics/reject",
  "/api/metrics/remove",
  "/api/import/save",
  "/api/import/remove",
  "/api/agent/submit-receipt",
  "/api/receipts/approve",
  "/api/receipts/reject",
  "/api/receipts/unmatch",
  "/api/receipts/attach",
]);

/**
 * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
 * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
 *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
 *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
 *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
 *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
 *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
 *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
 *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
 * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
 * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
 * caught here; applyChange handles them.
 */
async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/agent/propose-budget") {
    const result = proposeBudgetInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    const reply = await proposeBudget(dir, result.data);
    return { status: 200, body: JSON.stringify(reply) };
  }
  if (path === "/api/agent/propose-goal") {
    const result = proposeGoalInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    const reply = await proposeGoal(dir, result.data);
    return { status: 200, body: JSON.stringify(reply) };
  }
  if (path === "/api/budgets/approve") {
    const result = approveBudgetInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await approveBudget(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/goals/approve") {
    const result = approveGoalInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await approveGoal(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/plans/reject") {
    const result = proposalIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await rejectPlan(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/budgets/remove") {
    const result = removeBudgetInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await removeBudget(dir, result.data.category);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/goals/remove") {
    const result = removeGoalInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await removeGoal(dir, result.data.name);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}

/**
 * The two debt payoff routes. `data` is the parsed JSON body. Resolves to null for any other
 * path. Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/debts/extra  setExtraPaymentInput  setExtraPayment(dir, result.data)
 *     /api/debts/terms  setDebtTermsInput     setDebtTerms(dir, result.data)
 * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyDebtChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/debts/extra") {
    const result = setExtraPaymentInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await setExtraPayment(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/debts/terms") {
    const result = setDebtTermsInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await setDebtTerms(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}

/**
 * The five metric routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/agent/propose-metric  proposeMetricInput  proposeMetric(dir, result.data)
 *     /api/metrics/add           addMetricInput      addMetric(dir, result.data)
 *     /api/metrics/approve       proposalIdInput     approveMetric(dir, result.data.id)
 *     /api/metrics/reject        proposalIdInput     rejectMetric(dir, result.data.id)
 *     /api/metrics/remove        metricIdInput       removeMetric(dir, result.data.id)
 * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the
 * others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not caught
 * here; applyChange handles them.
 */
async function applyMetricChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/agent/propose-metric") {
    const result = proposeMetricInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    const reply = await proposeMetric(dir, result.data);
    return { status: 200, body: JSON.stringify(reply) };
  }
  if (path === "/api/metrics/add") {
    const result = addMetricInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await addMetric(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/metrics/approve") {
    const result = proposalIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await approveMetric(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/metrics/reject") {
    const result = proposalIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await rejectMetric(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/metrics/remove") {
    const result = metricIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await removeMetric(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}

/**
 * The export route. `data` is the parsed JSON body. Resolves to null for any path other than
 * "/api/agent/export-data". Else: exportInput.safeParse(data) fails: invalidReply(error). Then
 * { status: 200, body: JSON.stringify(await saveExport(dir, input)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyExportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/agent/export-data") {
    const result = exportInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    return { status: 200, body: JSON.stringify(await saveExport(dir, result.data)) };
  }
  return null;
}

/**
 * The two import routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/import/save    saveImportInput    saveImport(dir, result.data)
 *     /api/import/remove  removeImportInput  removeImport(dir, result.data.importId)
 * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyImportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/import/save") {
    const result = saveImportInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await saveImport(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/import/remove") {
    const result = removeImportInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await removeImport(dir, result.data.importId);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}

/**
 * The five receipt routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * "/api/agent/submit-receipt" with `email` undefined is { status: 404, body: "Not found" }.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/agent/submit-receipt  submitReceiptInput   submitReceipt(dir, email, result.data)
 *     /api/receipts/approve      approveReceiptInput  approveReceipt(dir, result.data)
 *     /api/receipts/reject       receiptIdInput       rejectReceipt(dir, result.data.id)
 *     /api/receipts/unmatch      receiptIdInput       unmatchReceipt(dir, result.data.id)
 *     /api/receipts/attach       attachReceiptInput   attachReceipt(dir, result.data)
 * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the
 * others JSON.stringify of await readOverview(dir). An EmailError (from mail-source.ts) becomes
 * { status: 400, body: its message }. Other errors (ChangeError included) are not caught here;
 * applyChange handles them.
 */
async function applyReceiptChange(dir: string, path: string, data: unknown, email: Email | undefined): Promise<ChangeReply | null> {
  if (path === "/api/agent/submit-receipt") {
    if (email === undefined) return { status: 404, body: "Not found" };
    const result = submitReceiptInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    try {
      const reply = await submitReceipt(dir, email, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    } catch (err) {
      if (err instanceof EmailError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }
  if (path === "/api/receipts/approve") {
    const result = approveReceiptInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await approveReceipt(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/receipts/reject") {
    const result = receiptIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await rejectReceipt(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/receipts/unmatch") {
    const result = receiptIdInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await unmatchReceipt(dir, result.data.id);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/receipts/attach") {
    const result = attachReceiptInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await attachReceipt(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}

// FACTORY:BEGIN apply-chart-save
/**
 * The dashboard's POST /api/charts/save. `data` is the parsed JSON body. saveChartInput
 * safeParse fails: return invalidReply(result.error). Else saveChart(dir, result.data), and
 * reply { status: 200, body: JSON.stringify(await readOverview(dir)) } (the overview, not
 * saveChart's result). Errors (ChangeError included) are not caught here; applyChange handles
 * them.
 */
async function applyChartSave(dir: string, data: unknown): Promise<ChangeReply> {
  const result = saveChartInput.safeParse(data);
  if (!result.success) return invalidReply(result.error);
  await saveChart(dir, result.data);
  const overview = await readOverview(dir);
  return { status: 200, body: JSON.stringify(overview) };
}
// FACTORY:END apply-chart-save

/** 400 "Invalid input: <path of the first issue joined with '.'>", never a value or zod's message. */
function invalidReply(error: { issues: { path: PropertyKey[] }[] }): ChangeReply {
  const path = error.issues[0]?.path.join(".") ?? "";
  return { status: 400, body: path ? `Invalid input: ${path}` : "Invalid input" };
}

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
 * The budget and goal paths are handled by applyPlanChange, tried first, then the debt paths by
 * applyDebtChange, then the metric paths by applyMetricChange, then the export path by
 * applyExportChange, then the import paths by applyImportChange, then the receipt paths by
 * applyReceiptChange (which gets `email`; without it the agent's receipt route is 404).
 * - a ChangeError: its status, and its message as the body;
 * - success: 200. For the agent's paths the body is JSON.stringify of the function's result
 *   ({"removed":true} for remove-chart); for the dashboard's paths it is JSON.stringify of await
 *   readOverview(dir).
 * Any other error (DataFileError and file system errors) is not caught.
 */
export async function applyChange(dir: string, path: string, text: string, email?: Email): Promise<ChangeReply> {
  if (!CHANGE_PATHS.has(path)) {
    return { status: 404, body: "Not found" };
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  try {
    const plan = await applyPlanChange(dir, path, data);
    if (plan !== null) return plan;

    const debt = await applyDebtChange(dir, path, data);
    if (debt !== null) return debt;

    const metric = await applyMetricChange(dir, path, data);
    if (metric !== null) return metric;

    const exported = await applyExportChange(dir, path, data);
    if (exported !== null) return exported;

    const imported = await applyImportChange(dir, path, data);
    if (imported !== null) return imported;

    const receipt = await applyReceiptChange(dir, path, data, email);
    if (receipt !== null) return receipt;

    if (path === "/api/agent/label-transactions") {
      const result = labelTransactionsInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      const reply = await labelTransactions(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/agent/propose-rule") {
      const result = proposeRuleInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      const reply = await proposeRule(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/label") {
      const result = setLabelInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await setUserLabel(dir, result.data);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/categories/add") {
      const result = addCategoryInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await addCategory(dir, result.data.name);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/approve") {
      const result = proposalIdInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await approveRule(dir, result.data.id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/reject") {
      const result = proposalIdInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await rejectRule(dir, result.data.id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/remove") {
      const result = removeRuleInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await removeRule(dir, result.data.merchant);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/agent/save-chart") {
      const result = saveChartInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      const reply = await saveChart(dir, result.data);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/agent/remove-chart") {
      const result = chartIdInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
      await removeChart(dir, result.data.chartId);
      return { status: 200, body: JSON.stringify({ removed: true }) };
    }
    if (path === "/api/charts/save") return await applyChartSave(dir, data);
    if (path === "/api/charts/remove") {
      const result = chartIdInput.safeParse(data);
      if (!result.success) return invalidReply(result.error);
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
