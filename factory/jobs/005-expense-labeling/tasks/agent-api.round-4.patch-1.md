target: packages/server/src/agent-api.ts
markers: read-agent-report

## Functions (current code)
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
  // Check name first - unknown names return 404 before parsing
  if (name !== "categories" && name !== "accounts" && name !== "transactions" && name !== "cash-flow" && name !== "money-flow") {
    return { status: 404, body: "Not found" };
  }

  const parsed = parseQuery(query);
  if (parsed === null) {
    return { status: 400, body: "Invalid input" };
  }

  // Validate input schema
  let result: { success: boolean; data?: Record<string, unknown>; error?: { issues: { path: string[] }[] } };
  if (name === "categories") {
    result = categoriesInput.safeParse(parsed);
  } else if (name === "accounts") {
    result = accountsInput.safeParse(parsed);
  } else if (name === "transactions") {
    result = transactionsInput.safeParse(parsed);
  } else if (name === "cash-flow") {
    result = cashFlowInput.safeParse(parsed);
  } else {
    result = moneyFlowInput.safeParse(parsed);
  }

  if (!result.success) {
    const path = result.error.issues[0]?.path;
    const pathStr = path ? path.join(".") : "";
    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
  }

  const input = result.data as Record<string, unknown>;

  // Read data and call report
  if (name === "categories") {
    const sources = await readLabelSources(dir);
    const categoriesData = await readDataFile(dir, CATEGORIES_FILE);
    try {
      return { status: 200, body: JSON.stringify(categoriesReport(sources, categoriesData, input)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  const data = await readDataSet(dir);

  if (name === "accounts") {
    return { status: 200, body: JSON.stringify(accountsReport(data)) };
  }

  if (name === "transactions") {
    try {
      return { status: 200, body: JSON.stringify(transactionsReport(data, input)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "cash-flow") {
    try {
      return { status: 200, body: JSON.stringify(cashFlowReport(data, input)) };
    } catch (err) {
      if (err instanceof ReportInputError) {
        return { status: 400, body: err.message };
      }
      throw err;
    }
  }

  if (name === "money-flow") {
    try {
      return { status: 200, body: JSON.stringify(moneyFlowReport(data, input)) };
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

## Failure
tsc: the hand-written type of `result` does not fit any safeParse result (TS2322 on each branch), then `input` is Record<string, unknown> and cannot be passed to transactionsReport, cashFlowReport or moneyFlowReport.

## Fixes
1. Remove the shared `result` and `input` variables and every cast.
2. Declare inside the function: `const invalid = (error: { issues: { path: PropertyKey[] }[] }): AgentReply => { const path = error.issues[0]?.path.join(".") ?? ""; return { status: 400, body: path ? `Invalid input: ${path}` : "Invalid input" }; };`
3. One `if (name === ...)` block per report: `const result = <schema>.safeParse(parsed); if (!result.success) return invalid(result.error);` then read the data and call the report with result.data (fully typed). The final else (money-flow) is the same without the if.

## Context
Imports are already in the file.

## Tests
packages/server/src/agent-api.test.ts, changes-http.test.ts

## Constraints
Use only the imports already in the file; keep the signature and doc comment exactly.
