target: packages/server/src/agent-api.ts
markers: read-agent-report

## Functions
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
 */
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  throw new Error("not implemented");
}
```

## Context
categoriesInput: packages/shared/src/agent-inputs.ts; categoriesReport(sources, yours, input): packages/shared/src/reports.ts; readLabelSources: overview.ts; CATEGORIES_FILE, readDataFile: storage.ts.
Previous body of export async function readAgentReport (change only what the doc comment now adds):
```ts
export async function readAgentReport(dir: string, name: string, query: string): Promise<AgentReply> {
  // Check name first - unknown names return 404 before parsing
  if (name !== "accounts" && name !== "transactions" && name !== "cash-flow" && name !== "money-flow") {
    return { status: 404, body: "Not found" };
  }

  const parsed = parseQuery(query);
  if (parsed === null) {
    return { status: 400, body: "Invalid input" };
  }

  if (name === "accounts") {
    const result = accountsInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(accountsReport(data)) };
  }

  if (name === "transactions") {
    const result = transactionsInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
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
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(cashFlowReport(data, result.data)) };
  }

  if (name === "money-flow") {
    const result = moneyFlowInput.safeParse(parsed);
    if (!result.success) {
      const path = result.error.issues[0]?.path;
      const pathStr = path ? path.join(".") : "";
      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
    }
    const data = await readDataSet(dir);
    return { status: 200, body: JSON.stringify(moneyFlowReport(data, result.data)) };
  }

  return { status: 404, body: "Not found" };
}

```


## Tests
packages/server/src/changes-http.test.ts, agent-api.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

