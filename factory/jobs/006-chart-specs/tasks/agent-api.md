target: packages/server/src/agent-api.ts
markers: charts-report, read-agent-report

## Functions

### charts-report

```ts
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
```

### read-agent-report

```ts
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
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

```ts
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  if (name !== "categories" && name !== "accounts" && name !== "transactions" && name !== "cash-flow" && name !== "money-flow") {
    return { status: 404, body: "Not found" };
  }

  const parsed = parseQuery(query);
  if (parsed === null) {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): AgentReply => {
    const path = error.issues[0]?.path.join(".") ?? "";
    return { status: 400, body: path ? `Invalid input: ${path}` : "Invalid input" };
  };

  if (name === "categories") {
    const result = categoriesInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const sources = await readLabelSources(dir);
    const categoriesData = await readDataFile(dir, CATEGORIES_FILE);
    try {
      return { status: 200, body: JSON.stringify(categoriesReport(sources, categoriesData, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "accounts") {
    const result = accountsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(accountsReport(data)) };
  }

  if (name === "transactions") {
    const result = transactionsInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(transactionsReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "cash-flow") {
    const result = cashFlowInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "money-flow") {
    const result = moneyFlowInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    const data = await readDataSet(dir);
    try {
      return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  return { status: 404, body: "Not found" };
}
```

## Context

`listCharts(dir)` gives { id, spec }[]; `sortCharts(list)` (overview.ts) sorts by title then id; `listChartsInput` is a strict empty zod object. All are imported. A spec has title, type, show, groupBy, months, category?, merchant?. In readAgentReport, "charts" must also pass the name check at the top.

## Tests

packages/server/src/charts-http.test.ts ("lists for the agent...", "lists without reading transactions..."); packages/server/src/agent-api.test.ts and agent-http.test.ts must still pass.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

