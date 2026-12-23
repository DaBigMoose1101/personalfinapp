target: packages/server/src/change-api.ts
markers: apply-change

## Functions
```ts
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
 *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)
 *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)
 *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)
 * - a ChangeError: its status, and its message as the body;
 * - success: 200. For the two agent paths the body is JSON.stringify of the function's result;
 *   for the other four it is JSON.stringify of await readOverview(dir).
 * Any other error (DataFileError and file system errors) is not caught.
 */
export async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {
  throw new Error("not implemented");
}
// ```

## Context
Schemas: packages/shared/src/agent-inputs.ts (use safeParse). The functions and ChangeError (status, message): packages/server/src/labeling.ts. readOverview: packages/server/src/overview.ts. packages/server/src/agent-api.ts shows the style for "Invalid input: <path>".

## Tests
packages/server/src/changes-http.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

