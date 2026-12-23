# implement change-api

target: packages/server/src/change-api.ts
markers: apply-change

## Turn 1 (tool_calls)

### Thinking

Let me understand the task. I need to update the `applyChange` function in `packages/server/src/change-api.ts` to handle three additional paths:

1. `/api/agent/save-chart` - uses `saveChartInput` schema, calls `saveChart(dir, data)`, replies with the function's result
2. `/api/agent/remove-chart` - uses `chartIdInput` schema, calls `removeChart(dir, data.chartId)`, replies with `{"removed":true}`
3. `/api/charts/remove` - uses `chartIdInput` schema, calls `removeChart(dir, data.chartId)`, replies with the new overview

The existing code already handles the other paths. I need to add these three new paths following the same pattern.

Let me first read the target file to see the current state and imports.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's four changes and the dashboard's six.
    2  import {
    3    addCategoryInput,
    4    chartIdInput,
    5    labelTransactionsInput,
    6    proposalIdInput,
    7    proposeRuleInput,
    8    removeRuleInput,
    9    saveChartInput,
   10    setLabelInput,
   11  } from "@finapp/shared/agent-inputs";
   12  import { removeChart, saveChart } from "./charts.ts";
   13  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   14  import { readOverview } from "./overview.ts";
   15  
   16  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   17  
   18  /** The only paths that accept POST (and only POST). */
   19  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   20    "/api/agent/label-transactions",
   21    "/api/agent/propose-rule",
   22    "/api/agent/save-chart",
   23    "/api/agent/remove-chart",
   24    "/api/label",
   25    "/api/categories/add",
   26    "/api/rules/approve",
   27    "/api/rules/reject",
   28    "/api/rules/remove",
   29    "/api/charts/remove",
   30  ]);
   31  
   32  // FACTORY:BEGIN apply-change
   33  /**
   34   * Makes one change. `path` is one of CHANGE_PATHS (anything else: 404 "Not found") and `text` is
   35   * the request body. In order:
   36   * - JSON.parse(text) fails: 400 "Invalid input";
   37   * - the path's schema safeParse fails: 400 "Invalid input: <path of the first issue joined with
   38   *   '.'>", or "Invalid input" if that path is empty. Never include a value, a key the schema does
   39   *   not name, or the zod message;
   40   * - call the path's function:
   41   *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)
   42   *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)
   43   *     /api/label                     setLabelInput           setUserLabel(dir, data)
   44   *     /api/categories/add            addCategoryInput        addCategory(dir, data.name)
   45   *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)
   46   *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)
   47   *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)
   48   * - a ChangeError: its status, and its message as the body;
   49   * - success: 200. For the two agent paths the body is JSON.stringify of the function's result;
   50   *   for the other five it is JSON.stringify of await readOverview(dir).
   51   * Any other error (DataFileError and file system errors) is not caught.
   52   * Three more paths, handled the same way:
   53   *     /api/agent/save-chart          saveChartInput          saveChart(dir, data): reply its result
   54   *     /api/agent/remove-chart        chartIdInput            removeChart(dir, data.chartId): reply
   55   *                                                            {"removed":true}
   56   *     /api/charts/remove             chartIdInput            removeChart(dir, data.chartId): reply
   57   *                                                            the new overview
   58   */
   59  export async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {
   60    throw new Error("not implemented");
   61  }
   62  // FACTORY:END apply-change
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the file structure. The function body needs to be implemented with the "current code to keep" plus the three new paths. Let me write the complete function.

The three new paths to add are:
1. `/api/agent/save-chart` - schema: `saveChartInput`, function: `saveChart(dir, data)`, reply: JSON.stringify of result
2. `/api/agent/remove-chart` - schema: `chartIdInput`, function: `removeChart(dir, data.chartId)`, reply: `{"removed":true}`
3. `/api/charts/remove` - schema: `chartIdInput`, function: `removeChart(dir, data.chartId)`, reply: JSON.stringify of await readOverview(dir)

I need to add these to the existing if-else chain. Let me construct the complete function body.

### Tool write_function

```
{"marker":"apply-change","code":"// FACTORY:BEGIN apply-change\n/**\n * Makes one change. `path` is one of CHANGE_PATHS (anything else: 404 \"Not found\") and `text` is\n * the request body. In order:\n * - JSON.parse(text) fails: 400 \"Invalid input\";\n * - the path's schema safeParse fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never include a value, a key the schema does\n *   not name, or the zod message;\n * - call the path's function:\n *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)\n *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)\n *     /api/label                     setLabelInput           setUserLabel(dir, data)\n *     /api/categories/add            addCategoryInput        addCategory(dir, data.name)\n *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)\n *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)\n *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)\n * - a ChangeError: its status, and its message as the body;\n * - success: 200. For the two agent paths the body is JSON.stringify of the function's result;\n *   for the other five it is JSON.stringify of await readOverview(dir).\n * Any other error (DataFileError and file system errors) is not caught.\n * Three more paths, handled the same way:\n *     /api/agent/save-chart          saveChartInput          saveChart(dir, data): reply its result\n *     /api/agent/remove-chart        chartIdInput            removeChart(dir, data.chartId): reply\n *                                                            {\"removed\":true}\n *     /api/charts/remove             chartIdInput            removeChart(dir, data.chartId): reply\n *                                                            the new overview\n */\nexport async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {\n  if (!CHANGE_PATHS.has(path)) {\n    return { status: 404, body: \"Not found\" };\n  }\n\n  let data: unknown;\n  try {\n    data = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => {\n    const issue = error?.issues[0];\n    const pathStr = issue?.path ? issue.path.join(\".\") : \"\";\n    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n  };\n\n  try {\n    if (path === \"/api/agent/label-transactions\") {\n      const result = labelTransactionsInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await labelTransactions(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/propose-rule\") {\n      const result = proposeRuleInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await proposeRule(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/label\") {\n      const result = setLabelInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await setUserLabel(dir, result.data);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/categories/add\") {\n      const result = addCategoryInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await addCategory(dir, result.data.name);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/approve\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await a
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
{"marker":"apply-change","code":"/**\n * Makes one change. `path` is one of CHANGE_PATHS (anything else: 404 \"Not found\") and `text` is\n * the request body. In order:\n * - JSON.parse(text) fails: 400 \"Invalid input\";\n * - the path's schema safeParse fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never include a value, a key the schema does\n *   not name, or the zod message;\n * - call the path's function:\n *     /api/agent/label-transactions  labelTransactionsInput  labelTransactions(dir, data)\n *     /api/agent/propose-rule        proposeRuleInput        proposeRule(dir, data)\n *     /api/label                     setLabelInput           setUserLabel(dir, data)\n *     /api/categories/add            addCategoryInput        addCategory(dir, data.name)\n *     /api/rules/approve             proposalIdInput         approveRule(dir, data.id)\n *     /api/rules/reject              proposalIdInput         rejectRule(dir, data.id)\n *     /api/rules/remove              removeRuleInput         removeRule(dir, data.merchant)\n * - a ChangeError: its status, and its message as the body;\n * - success: 200. For the two agent paths the body is JSON.stringify of the function's result;\n *   for the other five it is JSON.stringify of await readOverview(dir).\n * Any other error (DataFileError and file system errors) is not caught.\n * Three more paths, handled the same way:\n *     /api/agent/save-chart          saveChartInput          saveChart(dir, data): reply its result\n *     /api/agent/remove-chart        chartIdInput            removeChart(dir, data.chartId): reply\n *                                                            {\"removed\":true}\n *     /api/charts/remove             chartIdInput            removeChart(dir, data.chartId): reply\n *                                                            the new overview\n */\nexport async function applyChange(dir: string, path: string, text: string): Promise<ChangeReply> {\n  if (!CHANGE_PATHS.has(path)) {\n    return { status: 404, body: \"Not found\" };\n  }\n\n  let data: unknown;\n  try {\n    data = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChangeReply => {\n    const issue = error?.issues[0];\n    const pathStr = issue?.path ? issue.path.join(\".\") : \"\";\n    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : \"Invalid input\" };\n  };\n\n  try {\n    if (path === \"/api/agent/label-transactions\") {\n      const result = labelTransactionsInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await labelTransactions(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/agent/propose-rule\") {\n      const result = proposeRuleInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      const reply = await proposeRule(dir, result.data);\n      return { status: 200, body: JSON.stringify(reply) };\n    }\n    if (path === \"/api/label\") {\n      const result = setLabelInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await setUserLabel(dir, result.data);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/categories/add\") {\n      const result = addCategoryInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await addCategory(dir, result.data.name);\n      const overview = await readOverview(dir);\n      return { status: 200, body: JSON.stringify(overview) };\n    }\n    if (path === \"/api/rules/approve\") {\n      const result = proposalIdInput.safeParse(data);\n      if (!result.success) return invalid(result.error);\n      await approveRule(dir, result.data.id)
```

→

```
OK: wrote 120 lines between the apply-change markers; all functions written
```

## Stopped: every marker written
