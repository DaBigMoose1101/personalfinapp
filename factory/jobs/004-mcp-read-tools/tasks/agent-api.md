target: packages/server/src/agent-api.ts
markers: parse-query, read-agent-report

## Functions
```ts
/**
 * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
 * if any key appears more than once. The value of a key in NUMBER_KEYS becomes a number only if
 * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
 * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
 */
function parseQuery(query: string): Record<string, unknown> | null {
  throw new Error("not implemented");
}

/**
 * Answers one agent request. `name` is "accounts", "transactions", "cash-flow" or "money-flow"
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
Imports, AgentReply and NUMBER_KEYS are at the top of the file. Schemas: packages/shared/src/agent-inputs.ts (zod; use schema.safeParse(obj), issue path is result.error.issues[0]?.path). Report functions (packages/shared/src/reports.ts): accountsReport(data); transactionsReport(data, input) (may throw ReportInputError); cashFlowReport(data, input); moneyFlowReport(data, input). readDataSet(dir): Promise<DataSet>.
Each schema's output type matches its report's input, so dispatch with a switch (or branches) on `name`, so the types line up.

## Tests
packages/server/src/agent-api.test.ts (describe readAgentReport)

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.
No casts.
