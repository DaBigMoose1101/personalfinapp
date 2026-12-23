// The POST routes: the agent's two changes and merchant lookup, and the dashboard's four changes.
import {
  labelTransactionsInput,
  lookupMerchantInput,
  proposalIdInput,
  proposeRuleInput,
  removeRuleInput,
  setLabelInput,
} from "@finapp/shared/agent-inputs";
import { approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
import { lookupMerchant, type MerchantSearch } from "./lookup.ts";
import { readOverview } from "./overview.ts";

export type ChangeReply = { status: 200 | 400 | 404; body: string };

/** The only paths that accept POST (and only POST). */
export const CHANGE_PATHS: ReadonlySet<string> = new Set([
  "/api/agent/label-transactions",
  "/api/agent/propose-rule",
  "/api/agent/lookup-merchant",
  "/api/label",
  "/api/rules/approve",
  "/api/rules/reject",
  "/api/rules/remove",
]);

// FACTORY:BEGIN apply-change
/**
 * Answers one POST. `path` is one of CHANGE_PATHS (anything else: 404 "Not found") and `text` is
 * the request body. In order:
 * - JSON.parse(text) fails: 400 "Invalid input";
 * - the path's schema safeParse fails: 400 "Invalid input: <path of the first issue joined with
 *   '.'>", or "Invalid input" if that path is empty. Never include a value, a key the schema does
 *   not name, or the zod message;
 * - call the path's function:
 *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)
 *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)
 *     /api/agent/lookup-merchant     lookupMerchantInput     lookupMerchant(dir, data.merchant, search)
 *     /api/label                     setLabelInput           setUserLabel(dir, data)
 *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)
 *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)
 *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)
 * - a ChangeError: its status, and its message as the body;
 * - success: 200. For the three agent paths the body is JSON.stringify of the function's result;
 *   for the other four it is JSON.stringify of await readOverview(dir).
 * Any other error (DataFileError and file system errors) is not caught.
 */
export async function applyChange(
  dir: string,
  path: string,
  text: string,
  search?: MerchantSearch,
): Promise<ChangeReply> {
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
    if (path === "/api/agent/lookup-merchant") {
      const result = lookupMerchantInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      const reply = await lookupMerchant(dir, result.data.merchant, search);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/label") {
      const result = setLabelInput.safeParse(data);
      if (!result.success) return invalid(result.error);
      await setUserLabel(dir, result.data);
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
  } catch (err) {
    if (err instanceof ChangeError) {
      return { status: err.status, body: err.message };
    }
    throw err;
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-change
