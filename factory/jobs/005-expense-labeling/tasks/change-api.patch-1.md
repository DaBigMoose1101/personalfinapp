target: packages/server/src/change-api.ts
markers: apply-change

## Functions (current code)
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
  if (!CHANGE_PATHS.has(path)) {
    return { status: 404, body: "Not found" };
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  let safeResult: { success: boolean; data?: unknown; error?: { issues: { path: string[] }[] } };

  if (path === "/api/agent/label-transactions") {
    safeResult = labelTransactionsInput.safeParse(data);
  } else if (path === "/api/agent/propose-rule") {
    safeResult = proposeRuleInput.safeParse(data);
  } else if (path === "/api/label") {
    safeResult = setLabelInput.safeParse(data);
  } else if (path === "/api/rules/approve") {
    safeResult = proposalIdInput.safeParse(data);
  } else if (path === "/api/rules/reject") {
    safeResult = proposalIdInput.safeParse(data);
  } else if (path === "/api/rules/remove") {
    safeResult = removeRuleInput.safeParse(data);
  } else {
    return { status: 404, body: "Not found" };
  }

  if (!safeResult.success) {
    const issue = safeResult.error?.issues[0];
    const pathStr = issue?.path ? issue.path.join(".") : "";
    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
  }

  const parsed = safeResult.data;

  try {
    if (path === "/api/agent/label-transactions") {
      const reply = await labelTransactions(dir, parsed);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/agent/propose-rule") {
      const reply = await proposeRule(dir, parsed);
      return { status: 200, body: JSON.stringify(reply) };
    }
    if (path === "/api/label") {
      await setUserLabel(dir, parsed);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/approve") {
      await approveRule(dir, (parsed as { id: string }).id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/reject") {
      await rejectRule(dir, (parsed as { id: string }).id);
      const overview = await readOverview(dir);
      return { status: 200, body: JSON.stringify(overview) };
    }
    if (path === "/api/rules/remove") {
      await removeRule(dir, (parsed as { merchant: string }).merchant);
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
```

## Failure
tsc: every `safeResult = xInput.safeParse(data)` is not assignable to the hand-written type of safeResult (issue paths are PropertyKey[]), and parsed is unknown.
## Fixes
1. Remove safeResult and the casts. Declare inside the function a local helper `const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => ...` that builds the 400 reply.
2. For each path, in its own `if` block: `const result = <schema>.safeParse(data); if (!result.success) return invalid(result.error);` then call the function with result.data (fully typed, no casts). Keep the try/catch for ChangeError around these blocks.
3. A path in CHANGE_PATHS that matches none returns 404 "Not found".

## Context
Schemas: packages/shared/src/agent-inputs.ts.

## Tests
packages/server/src/changes-http.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
