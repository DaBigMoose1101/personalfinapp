# implement change-api.round-2

target: packages/server/src/change-api.ts
markers: apply-change

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/server/src/change-api.ts`
2. Marker: `apply-change`
3. I need to implement the `applyChange` function

The key changes from the previous body:
- The function now accepts an optional `search?: MerchantSearch` parameter
- The `/api/agent/lookup-merchant` path needs to be handled with `lookupMerchantInput` schema and `lookupMerchant(dir, data.merchant, search)` function
- The function signature changed to include `search?: MerchantSearch`

Let me read the target file first to see the current imports and structure.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's two changes and merchant lookup, and the dashboard's four changes.
    2  import {
    3    labelTransactionsInput,
    4    lookupMerchantInput,
    5    proposalIdInput,
    6    proposeRuleInput,
    7    removeRuleInput,
    8    setLabelInput,
    9  } from "@finapp/shared/agent-inputs";
   10  import { approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   11  import { lookupMerchant, type MerchantSearch } from "./lookup.ts";
   12  import { readOverview } from "./overview.ts";
   13  
   14  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   15  
   16  /** The only paths that accept POST (and only POST). */
   17  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   18    "/api/agent/label-transactions",
   19    "/api/agent/propose-rule",
   20    "/api/agent/lookup-merchant",
   21    "/api/label",
   22    "/api/rules/approve",
   23    "/api/rules/reject",
   24    "/api/rules/remove",
   25  ]);
   26  
   27  // FACTORY:BEGIN apply-change
   28  /**
   29   * Answers one POST. `path` is one of CHANGE_PATHS (anything else: 404 "Not found") and `text` is
   30   * the request body. In order:
   31   * - JSON.parse(text) fails: 400 "Invalid input";
   32   * - the path's schema safeParse fails: 400 "Invalid input: <path of the first issue joined with
   33   *   '.'>", or "Invalid input" if that path is empty. Never include a value, a key the schema does
   34   *   not name, or the zod message;
   35   * - call the path's function:
   36   *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)
   37   *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)
   38   *     /api/agent/lookup-merchant     lookupMerchantInput     lookupMerchant(dir, data.merchant, search)
   39   *     /api/label                     setLabelInput           setUserLabel(dir, data)
   40   *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)
   41   *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)
   42   *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)
   43   * - a ChangeError: its status, and its message as the body;
   44   * - success: 200. For the three agent paths the body is JSON.stringify of the function's result;
   45   *   for the other four it is JSON.stringify of await readOverview(dir).
   46   * Any other error (DataFileError and file system errors) is not caught.
   47   */
   48  export async function applyChange(
   49    dir: string,
   50    path: string,
   51    text: string,
   52    search?: MerchantSearch,
   53  ): Promise<ChangeReply> {
   54    throw new Error("not implemented");
   55  }
   56  // FACTORY:END apply-change
```

## Turn 2 (tool_calls)

### Thinking

Now I need to implement the `applyChange` function. Looking at the doc comment and the previous body, I need to:

1. Check if path is in CHANGE_PATHS, return 404 if not
2. JSON.parse the text, return 400 "Invalid input" on failure
3. Validate with the appropriate schema for the path
4. Call the appropriate function
5. Handle ChangeError

The key difference from the previous body is:
- Added `search?: MerchantSearch` parameter
- Added handling for `/api/agent/lookup-merchant` path which uses `lookupMerchantInput` and calls `lookupMerchant(dir, data.merchant, search)`

Let me write the complete function:

### Tool write_function

```
{"marker":"apply-change","code":"// FACTORY:BEGIN apply-change\n/**\n * Answers one POST. `path` is one of CHANGE_PATHS (anything else: 404 \"Not found\") and `text` is\n * the request body. In order:\n * - JSON.parse(text) fails: 400 \"Invalid input\";\n * - the path's schema safeParse fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never include a value, a key the schema does\n *   not name, or the zod message;\n * - call the path's function:\n *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)\n *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)\n *     /api/agent/lookup-merchant     lookupMerchantInput     lookupMerchant(dir, data.merchant, search)\n *     /api/label                     setLabelInput           setUserLabel(dir, data)\n *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)\n *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)\n *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)\n * - a ChangeError: its status, and its message as the body;\n * - success: 200. For the three agent paths the body is JSON.stringify of the function's result;\n *   for the other four it is JSON.stringify of await readOverview(dir).\n * Any other error (DataFileError and file system errors) is not caught.\n */\nexport async function applyChange(\n  dir: string,\n  path: string,\n  text: string,\n  search?: MerchantSearch,\n): Promise<ChangeReply> {\n  if (!CHANGE_PATHS.has(path)) {\n    return { status: 404, body: \"Not found\" };\n  }\n\n  let data: unknown;\n  try {\n    data = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => {\n    const issue = error?.issues[0];\n    const pathStr = issue?.path ? issue.path.join(\".\") : \"\";\n    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n  };\n\n  try {\n    if (path === \"/api/agent/label-transactions\") {\n      const result = labelTransactionsInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await labelTransactions(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/propose-rule\") {\n      const result = proposeRuleInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await proposeRule(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/lookup-merchant\") {\n      const result = lookupMerchantInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await lookupMerchant(dir, result.data.merchant, search);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/label\") {\n      const result = setLabelInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await setUserLabel(dir, result.data);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/approve\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await approveRule(dir, result.data.id);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/reject\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await rejectRule(dir, result.data.id);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without those lines.

### Tool write_function

```
{"marker":"apply-change","code":"/**\n * Answers one POST. `path` is one of CHANGE_PATHS (anything else: 404 \"Not found\") and `text` is\n * the request body. In order:\n * - JSON.parse(text) fails: 400 \"Invalid input\";\n * - the path's schema safeParse fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never include a value, a key the schema does\n *   not name, or the zod message;\n * - call the path's function:\n *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)\n *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)\n *     /api/agent/lookup-merchant     lookupMerchantInput     lookupMerchant(dir, data.merchant, search)\n *     /api/label                     setLabelInput           setUserLabel(dir, data)\n *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)\n *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)\n *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)\n * - a ChangeError: its status, and its message as the body;\n * - success: 200. For the three agent paths the body is JSON.stringify of the function's result;\n *   for the other four it is JSON.stringify of await readOverview(dir).\n * Any other error (DataFileError and file system errors) is not caught.\n */\nexport async function applyChange(\n  dir: string,\n  path: string,\n  text: string,\n  search?: MerchantSearch,\n): Promise<ChangeReply> {\n  if (!CHANGE_PATHS.has(path)) {\n    return { status: 404, body: \"Not found\" };\n  }\n\n  let data: unknown;\n  try {\n    data = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => {\n    const issue = error?.issues[0];\n    const pathStr = issue?.path ? issue.path.join(\".\") : \"\";\n    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n  };\n\n  try {\n    if (path === \"/api/agent/label-transactions\") {\n      const result = labelTransactionsInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await labelTransactions(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/propose-rule\") {\n      const result = proposeRuleInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await proposeRule(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/lookup-merchant\") {\n      const result = lookupMerchantInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await lookupMerchant(dir, result.data.merchant, search);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/label\") {\n      const result = setLabelInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await setUserLabel(dir, result.data);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/approve\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await approveRule(dir, result.data.id);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/reject\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await rejectRule(dir, result.data.id);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/ap
```

→

```
OK: wrote 99 lines between the apply-change markers; all functions written
```

## Stopped: every marker written
